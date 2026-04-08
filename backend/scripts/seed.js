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

  orders.forEach((order, index) => {
    // Select random discrepancy scenarios for demo
    const discrepancyType = Math.floor(Math.random() * 10);

    let settlement = {
      awbNumber: order.awbNumber,
      batchId,
      settledCodAmount: order.codAmount,
      chargedWeight: order.declaredWeight,
      forwardCharge: Math.floor(Math.random() * 100) + 20,
      rtoCharge: order.orderStatus === 'RTO' ? Math.floor(Math.random() * 150) + 50 : 0,
      codHandlingFee: order.codAmount > 0 ? order.codAmount * 0.02 : 0,
      settlementDate: new Date(),
      status: 'PENDING_REVIEW'
    };

    // Introduce intentional discrepancies
    if (discrepancyType === 0 && order.codAmount > 0) {
      // COD short remittance
      settlement.settledCodAmount = order.codAmount * 0.95;
      console.log(`[DISCREPANCY] AWB ${order.awbNumber}: COD short remittance`);
    } else if (discrepancyType === 1) {
      // Weight dispute - charge 15% more
      settlement.chargedWeight = order.declaredWeight * 1.15;
      console.log(`[DISCREPANCY] AWB ${order.awbNumber}: Weight dispute`);
    } else if (discrepancyType === 2 && order.orderStatus === 'DELIVERED') {
      // Phantom RTO charge on delivered order
      settlement.rtoCharge = 150;
      console.log(`[DISCREPANCY] AWB ${order.awbNumber}: Phantom RTO charge`);
    } else if (discrepancyType === 3 && index < 5) {
      // Simulate an old order (overdue remittance)
      settlement.settlementDate = null;
      console.log(`[DISCREPANCY] AWB ${order.awbNumber}: Overdue remittance`);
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
