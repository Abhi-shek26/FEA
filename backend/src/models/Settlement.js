const mongoose = require('mongoose');

const settlementSchema = new mongoose.Schema({
  awbNumber: {
    type: String,
    required: true,
    index: true
  },
  batchId: {
    type: String,
    required: true,
    index: true
  },
  settledCodAmount: {
    type: Number,
    required: true
  },
  chargedWeight: {
    type: Number,
    required: true
  },
  forwardCharge: {
    type: Number,
    required: true,
    default: 0
  },
  rtoCharge: {
    type: Number,
    required: true,
    default: 0
  },
  codHandlingFee: {
    type: Number,
    required: true,
    default: 0
  },
  settlementDate: {
    type: Date,
    required: true
  },
  status: {
    type: String,
    enum: ['MATCHED', 'DISCREPANCY', 'PENDING_REVIEW'],
    default: 'PENDING_REVIEW',
    index: true
  },
  discrepancies: [{
    type: String,
    enum: ['COD_SHORT_REMITTANCE', 'WEIGHT_DISPUTE', 'PHANTOM_RTO_CHARGE', 'OVERDUE_REMITTANCE', 'DUPLICATE_SETTLEMENT', 'ORDER_NOT_FOUND']
  }],
  discrepancyDetails: mongoose.Schema.Types.Mixed,
  processedAt: {
    type: Date,
    default: null
  },
  notificationSent: {
    type: Boolean,
    default: false
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('Settlement', settlementSchema);
