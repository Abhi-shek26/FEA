const express = require('express');
const Job = require('../models/Job');
const reconciliationService = require('../services/reconciliationService');

const router = express.Router();

/**
 * POST /api/jobs/reconcile
 * Trigger reconciliation job
 */
router.post('/reconcile', async (req, res) => {
  try {
    const { batchId } = req.body || {};

    const job = await reconciliationService.runReconciliation(batchId);

    res.json({
      jobId: job.jobId,
      status: job.status,
      message: 'Reconciliation job completed',
      results: {
        recordsProcessed: job.recordsProcessed,
        discrepanciesFound: job.discrepanciesFound,
        matched: job.matchedCount,
        pending: job.pendingCount
      }
    });
  } catch (error) {
    console.error('Reconciliation error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/jobs
 * Get reconciliation job history
 */
router.get('/', async (req, res) => {
  try {
    const { page = 1, limit = 10 } = req.query;
    const skip = (page - 1) * limit;

    const jobs = await Job.find()
      .limit(parseInt(limit))
      .skip(skip)
      .sort({ createdAt: -1 })
      .exec();

    const total = await Job.countDocuments();

    res.json({
      jobs,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

/**
 * GET /api/jobs/:jobId
 * Get job details
 */
router.get('/:jobId', async (req, res) => {
  try {
    const job = await Job.findOne({ jobId: req.params.jobId });
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }
    res.json(job);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

module.exports = router;
