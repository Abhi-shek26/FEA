const rateLimit = require('express-rate-limit');

// Rate limiter: max 5 requests per minute per IP
const uploadLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 5,
  message: 'Too many upload requests. Max 5 requests per minute allowed.',
  standardHeaders: true,
  legacyHeaders: false
});

module.exports = { uploadLimiter };
