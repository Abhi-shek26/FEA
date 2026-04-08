const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  settlementId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Settlement',
    required: true
  },
  awbNumber: {
    type: String,
    required: true,
    index: true
  },
  merchantId: {
    type: String,
    required: true,
    index: true
  },
  discrepancyType: {
    type: String,
    enum: ['COD_SHORT_REMITTANCE', 'WEIGHT_DISPUTE', 'PHANTOM_RTO_CHARGE', 'OVERDUE_REMITTANCE', 'DUPLICATE_SETTLEMENT'],
    required: true
  },
  expectedValue: mongoose.Schema.Types.Mixed,
  actualValue: mongoose.Schema.Types.Mixed,
  suggestedAction: String,
  status: {
    type: String,
    enum: ['PENDING', 'SENT', 'FAILED', 'RETRYING', 'DEAD_LETTER'],
    default: 'PENDING',
    index: true
  },
  deliveryAttempts: {
    type: Number,
    default: 0
  },
  maxRetries: {
    type: Number,
    default: 5
  },
  nextRetryAt: {
    type: Date,
    default: null
  },
  externalId: String,
  error: String,
  createdAt: {
    type: Date,
    default: Date.now
  },
  sentAt: {
    type: Date,
    default: null
  }
});

module.exports = mongoose.model('Notification', notificationSchema);
