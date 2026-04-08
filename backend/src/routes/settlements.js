const express = require('express');
const multer = require('multer');
const csv = require('csv-parser');
const { Readable } = require('stream');
const Settlement = require('../models/Settlement');
const Order = require('../models/Order');
const { v4: uuidv4 } = require('uuid');
const { uploadLimiter } = require('../middleware/rateLimiter');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

/**
 * POST /api/settlements/upload
 * Upload settlement batch from CSV or JSON
 */
router.post('/upload', uploadLimiter, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file provided' });
    }

    const batchId = uuidv4();
    const settlements = [];
    const fileContent = req.file.buffer.toString('utf-8');
    const contentType = req.file.mimetype;

    if (contentType === 'application/json' || req.file.originalname.endsWith('.json')) {
      // Parse JSON
      const data = JSON.parse(fileContent);
      settlements.push(...(Array.isArray(data) ? data : data.settlements || [data]));
    } else if (contentType === 'text/csv' || req.file.originalname.endsWith('.csv')) {
      // Parse CSV
      await new Promise((resolve, reject) => {
        Readable.from([fileContent])
          .pipe(csv())
          .on('data', (row) => {
            settlements.push({
              awbNumber: row.awbNumber || row.AWB,
              settledCodAmount: parseFloat(row.settledCodAmount || row.settled_cod_amount || 0),
              chargedWeight: parseFloat(row.chargedWeight || row.charged_weight || 0),
              forwardCharge: parseFloat(row.forwardCharge || row.forward_charge || 0),
              rtoCharge: parseFloat(row.rtoCharge || row.rto_charge || 0),
              codHandlingFee: parseFloat(row.codHandlingFee || row.cod_handling_fee || 0),
              settlementDate: row.settlementDate || row.settlement_date || new Date(),
              batchId
            });
          })
          .on('end', resolve)
          .on('error', reject);
      });
    } else {
      return res.status(400).json({ error: 'Unsupported file format. Use CSV or JSON.' });
    }

    if (settlements.length === 0) {
      return res.status(400).json({ error: 'No valid settlement records found in file' });
    }

    if (settlements.length > 1000) {
      return res.status(400).json({ error: 'Maximum 1000 records per upload' });
    }

    // Check for existing batch (idempotency)
    const existingBatch = await Settlement.findOne({ batchId });
    if (existingBatch) {
      return res.status(409).json({ error: 'Batch already processed' });
    }

    // Save settlements
    const createdSettlements = await Settlement.insertMany(settlements);

    res.status(201).json({
      batchId,
      recordsInserted: createdSettlements.length,
      message: 'Settlements uploaded successfully. Run reconciliation to process.'
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(400).json({ error: error.message });
  }
});

/**
 * GET /api/settlements
 * Get settlements with optional status filter
 */
router.get('/', async (req, res) => {
  try {
    const { status, batchId, page = 1, limit = 20 } = req.query;
    const query = {};

    if (status) query.status = status;
    if (batchId) query.batchId = batchId;

    const skip = (page - 1) * limit;
    const settlements = await Settlement.find(query)
      .limit(parseInt(limit))
      .skip(skip)
      .sort({ createdAt: -1 })
      .exec();

    const total = await Settlement.countDocuments(query);

    res.json({
      settlements,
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
 * GET /api/settlements/:id
 * Get settlement detail
 */
router.get('/:id', async (req, res) => {
  try {
    const settlement = await Settlement.findById(req.params.id);
    if (!settlement) {
      return res.status(404).json({ error: 'Settlement not found' });
    }

    const order = await Order.findOne({ awbNumber: settlement.awbNumber });
    res.json({ settlement, order });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

module.exports = router;
