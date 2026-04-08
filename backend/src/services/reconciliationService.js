const Settlement = require('../models/Settlement');
const Order = require('../models/Order');
const Job = require('../models/Job');
const { notificationQueue } = require('../config/queue');
const { v4: uuidv4 } = require('uuid');

const TOLERANCE_PERCENT = 0.02; // 2%
const TOLERANCE_AMOUNT = 10; // ₹10
const WEIGHT_TOLERANCE = 1.10; // 10% over declared
const OVERDUE_DAYS = 14;

class ReconciliationService {

  /**
   * Detect all discrepancies for a settlement record
   */
  async detectDiscrepancies(settlement, order) {
    const discrepancies = [];
    const discrepancyDetails = {};

    // Rule 1: COD Short-remittance
    if (order.codAmount > 0) {
      const tolerance = Math.min(order.codAmount * TOLERANCE_PERCENT, TOLERANCE_AMOUNT);
      if (settlement.settledCodAmount < order.codAmount - tolerance) {
        discrepancies.push('COD_SHORT_REMITTANCE');
        discrepancyDetails.codShortRemittance = {
          expected: order.codAmount,
          actual: settlement.settledCodAmount,
          variance: order.codAmount - settlement.settledCodAmount
        };
      }
    }

    // Rule 2: Weight Dispute
    if (settlement.chargedWeight > order.declaredWeight * WEIGHT_TOLERANCE) {
      discrepancies.push('WEIGHT_DISPUTE');
      discrepancyDetails.weightDispute = {
        declaredWeight: order.declaredWeight,
        chargedWeight: settlement.chargedWeight,
        variance: settlement.chargedWeight - order.declaredWeight
      };
    }

    // Rule 3: Phantom RTO Charge
    if (settlement.rtoCharge > 0 && order.orderStatus === 'DELIVERED') {
      discrepancies.push('PHANTOM_RTO_CHARGE');
      discrepancyDetails.phantomRtoCharge = {
        rtoCharge: settlement.rtoCharge,
        orderStatus: order.orderStatus
      };
    }

    // Rule 4: Overdue Remittance (settlement older than 14 days)
    if (settlement.settlementDate) {
      const daysOverdue = Math.floor((Date.now() - new Date(settlement.settlementDate)) / (1000 * 60 * 60 * 24));
      if (daysOverdue > OVERDUE_DAYS) {
        discrepancies.push('OVERDUE_REMITTANCE');
        discrepancyDetails.overdueRemittance = {
          settlementDate: settlement.settlementDate,
          daysOverdue: daysOverdue,
          tolerance: OVERDUE_DAYS
        };
      }
    }

    // Rule 5: Duplicate Settlement (will be checked in reconciliation job)
    // This is checked separately at the batch processing level

    return {
      discrepancies,
      discrepancyDetails
    };
  }

  /**
   * Check for duplicate settlements
   */
  async checkDuplicateSettlements(batchId) {
    const duplicates = new Map();
    const settlements = await Settlement.find({ batchId });

    const awbCounts = new Map();
    for (const settlement of settlements) {
      if (awbCounts.has(settlement.awbNumber)) {
        awbCounts.get(settlement.awbNumber).push(settlement._id);
      } else {
        awbCounts.set(settlement.awbNumber, [settlement._id]);
      }
    }

    // Mark duplicates
    for (const [awb, ids] of awbCounts) {
      if (ids.length > 1) {
        duplicates.set(awb, ids);
        for (const id of ids) {
          await Settlement.findByIdAndUpdate(id, {
            $addToSet: { discrepancies: 'DUPLICATE_SETTLEMENT' }
          });
        }
      }
    }

    return duplicates;
  }

  /**
   * Run complete reconciliation for all pending settlements
   */
  async runReconciliation(batchId = null) {
    const jobId = uuidv4();
    const job = new Job({ jobId });
    await job.save();

    try {
      job.status = 'RUNNING';
      job.startTime = new Date();
      await job.save();

      let query = { status: 'PENDING_REVIEW' };
      if (batchId) {
        query.batchId = batchId;
      }

      const settlements = await Settlement.find(query);
      job.recordsProcessed = settlements.length;

      // Check for duplicates
      const uniqueBatches = new Set(settlements.map(s => s.batchId));
      for (const batch of uniqueBatches) {
        await this.checkDuplicateSettlements(batch);
      }

      let discrepancyCount = 0;
      let matchedCount = 0;

      for (const settlement of settlements) {
        const order = await Order.findOne({ awbNumber: settlement.awbNumber });

        if (!order) {
          settlement.status = 'DISCREPANCY';
          settlement.discrepancies = ['ORDER_NOT_FOUND'];
          discrepancyCount++;
        } else {
          const { discrepancies, discrepancyDetails } = await this.detectDiscrepancies(settlement, order);

          if (discrepancies.length === 0) {
            settlement.status = 'MATCHED';
            matchedCount++;
          } else {
            settlement.status = 'DISCREPANCY';
            settlement.discrepancies = [...new Set([...settlement.discrepancies, ...discrepancies])];
            settlement.discrepancyDetails = discrepancyDetails;
            discrepancyCount++;

            // Publish event to queue for each discrepancy
            for (const discrepancy of settlement.discrepancies) {
              if (discrepancy !== 'ORDER_NOT_FOUND') {
                await notificationQueue.add({
                  settlementId: settlement._id,
                  awbNumber: settlement.awbNumber,
                  merchantId: order.merchantId,
                  courierPartner: order.courierPartner,
                  discrepancyType: discrepancy,
                  expectedValue: discrepancyDetails[this.discrepancyKeyMap(discrepancy)]?.expected || null,
                  actualValue: discrepancyDetails[this.discrepancyKeyMap(discrepancy)]?.actual || null,
                  suggestedAction: this.getSuggestedAction(discrepancy, discrepancyDetails)
                });
              }
            }
          }
        }

        settlement.processedAt = new Date();
        await settlement.save();
      }

      job.status = 'COMPLETED';
      job.endTime = new Date();
      job.discrepanciesFound = discrepancyCount;
      job.matchedCount = matchedCount;
      job.pendingCount = settlements.length - discrepancyCount - matchedCount;
      await job.save();

      console.log(`Reconciliation complete: ${discrepancyCount} discrepancies found`);
      return job;
    } catch (error) {
      job.status = 'FAILED';
      job.error = error.message;
      job.endTime = new Date();
      await job.save();
      throw error;
    }
  }

  /**
   * Map discrepancy types to detail keys
   */
  discrepancyKeyMap(discrepancy) {
    const map = {
      'COD_SHORT_REMITTANCE': 'codShortRemittance',
      'WEIGHT_DISPUTE': 'weightDispute',
      'PHANTOM_RTO_CHARGE': 'phantomRtoCharge',
      'OVERDUE_REMITTANCE': 'overdueRemittance'
    };
    return map[discrepancy] || '';
  }

  /**
   * Get suggested action for a discrepancy
   */
  getSuggestedAction(discrepancy, details) {
    const actions = {
      'COD_SHORT_REMITTANCE': 'Contact courier to recover short-remitted amount',
      'WEIGHT_DISPUTE': 'Verify actual weight of package; raise dispute if inaccurate',
      'PHANTOM_RTO_CHARGE': 'Raise dispute - delivery confirmed but RTO charge applied',
      'OVERDUE_REMITTANCE': 'Follow up with courier for delayed settlement',
      'DUPLICATE_SETTLEMENT': 'Resolve duplicate settlement with courier',
      'ORDER_NOT_FOUND': 'Verify AWB against order records'
    };
    return actions[discrepancy] || 'Review and take necessary action';
  }
}

module.exports = new ReconciliationService();
