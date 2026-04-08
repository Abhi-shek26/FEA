const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema({
  awbNumber: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  merchantId: {
    type: String,
    required: true,
    index: true
  },
  courierPartner: {
    type: String,
    enum: ['shiprocket', 'delhivery', 'bluedart', 'dtdc', 'kwikship'],
    required: true
  },
  orderStatus: {
    type: String,
    enum: ['DELIVERED', 'RTO', 'IN_TRANSIT', 'LOST'],
    required: true
  },
  codAmount: {
    type: Number,
    required: true,
    default: 0
  },
  declaredWeight: {
    type: Number,
    required: true
  },
  orderDate: {
    type: Date,
    required: true
  },
  deliveryDate: {
    type: Date,
    default: null
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('Order', orderSchema);
