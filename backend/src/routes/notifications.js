const express = require('express');
const Notification = require('../models/Notification');

const router = express.Router();

/**
 * GET /api/notifications/stats/summary
 * Get notification summary stats
 * MUST be before /:id route to avoid route collision
 */
router.get('/stats/summary', async (req, res) => {
  try {
    const total = await Notification.countDocuments();
    const sent = await Notification.countDocuments({ status: 'SENT' });
    const failed = await Notification.countDocuments({ status: { $in: ['FAILED', 'DEAD_LETTER'] } });
    const retrying = await Notification.countDocuments({ status: 'RETRYING' });
    const pending = await Notification.countDocuments({ status: 'PENDING' });

    res.json({
      total,
      sent,
      failed,
      retrying,
      pending
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

/**
 * GET /api/notifications
 * Get notification logs with filtering
 */
router.get('/', async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const query = {};

    if (status) query.status = status;

    const skip = (page - 1) * limit;
    const notifications = await Notification.find(query)
      .limit(parseInt(limit))
      .skip(skip)
      .sort({ createdAt: -1 })
      .exec();

    const total = await Notification.countDocuments(query);

    // Summary stats
    const stats = await Notification.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      }
    ]);

    const statsMap = {};
    stats.forEach(s => {
      statsMap[s._id] = s.count;
    });

    res.json({
      notifications,
      stats: statsMap,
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
 * GET /api/notifications/:id
 * Get notification detail
 * Must be AFTER specific routes like /stats/summary
 */
router.get('/:id', async (req, res) => {
  try {
    const notification = await Notification.findById(req.params.id);
    if (!notification) {
      return res.status(404).json({ error: 'Notification not found' });
    }
    res.json(notification);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

module.exports = router;
