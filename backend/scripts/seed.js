require('dotenv').config();
const mongoose = require('mongoose');
const Order = require('../src/models/Order');
const Settlement = require('../src/models/Settlement');
const { v4: uuidv4 } = require('uuid');

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/courier-settlement');
    console.log('Connected to MongoDB for seeding');
  } catch (error) {
    console.error('MongoDB connection error:', error);
    process.exit(1);
  }
};

const couriers = ['shiprocket', 'delhivery', 'bluedart', 'dtdc', 'kwikship'];
const statuses = ['DELIVERED', 'RTO', 'IN_TRANSIT', 'LOST'];

const generateOrders = (count = 60) => {
  const orders = [];
  for (let i = 0; i < count; i++) {
    const isDelivered = Math.random() > 0.3;
    const hasCOD = Math.random() > 0.4;

    orders.push({
      awbNumber: `AWB${Date.now()}-${i}`,
      merchantId: `MERCHANT-${Math.floor(i / 12) + 1}`,
      courierPartner: couriers[Math.floor(Math.random() * couriers.length)],
      orderStatus: isDelivered ? 'DELIVERED' : statuses[Math.floor(Math.random() * (statuses.length - 1))],
      codAmount: hasCOD ? Math.floor(Math.random() * 5000) + 500 : 0,
      declaredWeight: Math.floor(Math.random() * 10) + 0.5,
      orderDate: new Date(Date.now() - Math.random() * 45 * 24 * 60 * 60 * 1000), // Last 45 days
      deliveryDate: isDelivered ? new Date(Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000) : null
    });
  }
  return orders;
};

const generateSettlementsWithDiscrepancies = (orders) => {
  const batchId = uuidv4();
  const settlements = [];
  const usedAwbs = new Set();

  orders.forEach((order, index) => {
    let settlement = {
      awbNumber: order.awbNumber,
      batchId,
      settledCodAmount: order.codAmount,
      chargedWeight: order.declaredWeight,
      forwardCharge: Math.floor(Math.random() * 100) + 20,
      rtoCharge: order.orderStatus === 'RTO' ? Math.floor(Math.random() * 150) + 50 : 0,
      codHandlingFee: order.codAmount > 0 ? order.codAmount * 0.02 : 0,
      settlementDate: new Date(),
      status: 'PENDING_REVIEW',
      discrepancies: []
    };

    // Distribute discrepancies intentionally (60 orders = ~30% discrepancy rate)
    const discrepancyChance = Math.random();

    // 1. COD SHORT-REMITTANCE (~12 cases, index 0-11)
    if (index >= 0 && index < 12 && order.codAmount > 0) {
      const shortAmount = order.codAmount * (0.90 + Math.random() * 0.08); // 90-98% settled
      const variance = order.codAmount - shortAmount;
      settlement.settledCodAmount = shortAmount;
      settlement.discrepancies.push('COD_SHORT_REMITTANCE');
      settlement.discrepancyDetails = {
        codShortRemittance: {
          expected: order.codAmount,
          actual: shortAmount,
          variance: variance
        }
      };
      console.log(`[DISCREPANCY] AWB ${order.awbNumber}: COD short remittance (₹${variance.toFixed(2)} short)`);
    }
    // 2. WEIGHT DISPUTE (~12 cases, index 12-23)
    else if (index >= 12 && index < 24) {
      const extraWeight = order.declaredWeight * (1.10 + Math.random() * 0.20); // 10-30% extra
      const weightVariance = extraWeight - order.declaredWeight;
      settlement.chargedWeight = extraWeight;
      settlement.discrepancies.push('WEIGHT_DISPUTE');
      settlement.discrepancyDetails = {
        weightDispute: {
          declared: order.declaredWeight,
          charged: extraWeight,
          variance: weightVariance,
          costImpact: weightVariance * 50 // ₹50 per kg
        }
      };
      console.log(`[DISCREPANCY] AWB ${order.awbNumber}: Weight dispute (declared: ${order.declaredWeight}kg, charged: ${extraWeight.toFixed(2)}kg, cost: ₹${(weightVariance * 50).toFixed(2)})`);
    }
    // 3. PHANTOM RTO CHARGE (~8 cases, index 24-31)
    else if (index >= 24 && index < 32 && order.orderStatus === 'DELIVERED') {
      const rtoAmount = Math.floor(Math.random() * 200) + 100; // Fake RTO charge on delivered
      settlement.rtoCharge = rtoAmount;
      settlement.discrepancies.push('PHANTOM_RTO_CHARGE');
      settlement.discrepancyDetails = {
        phantomRtoCharge: {
          orderStatus: order.orderStatus,
          rtoCharge: rtoAmount,
          issue: 'RTO charged on DELIVERED order'
        }
      };
      console.log(`[DISCREPANCY] AWB ${order.awbNumber}: Phantom RTO charge (₹${rtoAmount} charged on DELIVERED order)`);
    }
    // 4. OVERDUE REMITTANCE (~8 cases, index 32-39)
    else if (index >= 32 && index < 40) {
      const daysOverdue = Math.floor(Math.random() * 15) + 20; // 20-35 days old
      settlement.settlementDate = new Date(Date.now() - daysOverdue * 24 * 60 * 60 * 1000);
      settlement.discrepancies.push('OVERDUE_REMITTANCE');
      settlement.discrepancyDetails = {
        overdueRemittance: {
          settlementDate: settlement.settlementDate,
          daysOverdue: daysOverdue,
          costImpact: daysOverdue * 100 // ₹100 per day
        }
      };
      console.log(`[DISCREPANCY] AWB ${order.awbNumber}: Overdue remittance (${daysOverdue} days old, cost impact: ₹${daysOverdue * 100})`);
    }
    // 5. DUPLICATE SETTLEMENT (~2 cases, index 40-41)
    else if (index >= 40 && index < 42) {
      const duplicateAwb = orders[index - 1].awbNumber;
      settlement.awbNumber = duplicateAwb; // Use previous AWB
      settlement.discrepancies.push('DUPLICATE_SETTLEMENT');
      settlement.discrepancyDetails = {
        duplicateSettlement: {
          awbNumber: duplicateAwb,
          issue: 'Duplicate AWB in batch'
        }
      };
      console.log(`[DISCREPANCY] AWB ${duplicateAwb}: Duplicate settlement (appears twice in batch)`);
    }
    // 6. CLEAN SETTLEMENTS (rest, index 42-59)
    else {
      settlement.status = 'MATCHED';
      settlement.discrepancies = [];
      settlement.discrepancyDetails = {};
      console.log(`[CLEAN] AWB ${order.awbNumber}: No discrepancy`);
    }

    // Set discrepancy status based on whether discrepancies exist
    if (settlement.discrepancies.length > 0) {
      settlement.status = 'DISCREPANCY';
    }

    settlements.push(settlement);
  });

  return settlements;
};

const seedDatabase = async () => {
  try {
    await connectDB();

    // Clear existing data for fresh seeding
    console.log('Clearing existing data...');
    await Order.deleteMany({});
    await Settlement.deleteMany({});

    // Generate and insert orders
    console.log('Generating 60 mock orders...');
    const orders = generateOrders(60);
    const createdOrders = await Order.insertMany(orders);
    console.log(`✓ Created ${createdOrders.length} orders`);

    // Generate and insert settlements with intentional discrepancies
    console.log('Generating settlement batch with intentional discrepancies...');
    const settlements = generateSettlementsWithDiscrepancies(createdOrders);
    const createdSettlements = await Settlement.insertMany(settlements);
    console.log(`✓ Created ${createdSettlements.length} settlements`);

    // Summary
    console.log('\n========== SEED DATA SUMMARY ==========');
    console.log(`Total Orders: ${createdOrders.length}`);
    console.log(`Total Settlements: ${createdSettlements.length}`);
    console.log(`Batch ID: ${createdSettlements[0].batchId}`);

    const ordersByStatus = await Order.aggregate([
      { $group: { _id: '$orderStatus', count: { $sum: 1 } } }
    ]);
    console.log('\nOrders by Status:');
    ordersByStatus.forEach(item => {
      console.log(`  ${item._id}: ${item.count}`);
    });

    console.log('\n✓ Seed data generated successfully!');
    console.log('\nNext: Run POST /api/settlements/upload with settlements data');
    console.log('       Then POST /api/jobs/reconcile to detect discrepancies');

  } catch (error) {
    console.error('Seeding error:', error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
  }
};

// Run seeding
seedDatabase();
