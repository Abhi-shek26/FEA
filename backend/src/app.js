const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
require('dotenv').config();
const connectDB = require('./config/database');
const notificationWorker = require('./workers/notificationWorker');
const reconciliationService = require('./services/reconciliationService');

const settlementsRouter = require('./routes/settlements');
const jobsRouter = require('./routes/jobs');
const notificationsRouter = require('./routes/notifications');

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/api/settlements', settlementsRouter);
app.use('/api/jobs', jobsRouter);
app.use('/api/notifications', notificationsRouter);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'healthy', timestamp: new Date() });
});

// Local mock webhook for development/testing without external rate limits.
app.post('/api/mock-webhook', (req, res) => {
  res.json({
    id: `mock-${Date.now()}`,
    received: true
  });
});

// Initialize database and services
const initializeApp = async () => {
  try {
    // Connect to MongoDB
    await connectDB();

    // Start notification worker
    await notificationWorker.start();

    // Schedule reconciliation job (default: 2:00 AM IST)
    // IST is UTC+5:30
    const reconciliationCron = process.env.RECONCILIATION_CRON || '0 2 * * *';
    console.log(`Scheduling reconciliation job at: ${reconciliationCron} (IST)`);

    cron.schedule(reconciliationCron, async () => {
      console.log('Running scheduled reconciliation job...');
      try {
        await reconciliationService.runReconciliation();
        console.log('Scheduled reconciliation completed');
      } catch (error) {
        console.error('Scheduled reconciliation failed:', error);
      }
    }, {
      timezone: 'Asia/Kolkata'
    });

    console.log('App initialized successfully');
  } catch (error) {
    console.error('Failed to initialize app:', error);
    process.exit(1);
  }
};

// Initialize on startup
initializeApp();

module.exports = app;
