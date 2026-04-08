const axios = require('axios');
const Notification = require('../models/Notification');

class NotificationService {

  /**
   * Send notification to webhook.site or external API
   */
  async sendNotification(notificationData) {
    const webhookUrl = process.env.WEBHOOK_URL || `http://127.0.0.1:${process.env.PORT || 5000}/api/mock-webhook`;

    const payload = {
      merchantId: notificationData.merchantId,
      awbNumber: notificationData.awbNumber,
      courierPartner: notificationData.courierPartner,
      discrepancyType: notificationData.discrepancyType,
      expectedValue: notificationData.expectedValue,
      actualValue: notificationData.actualValue,
      suggestedAction: notificationData.suggestedAction,
      timestamp: new Date().toISOString()
    };

    try {
      const response = await axios.post(webhookUrl, payload, {
        headers: {
          'Content-Type': 'application/json',
          'X-Idempotency-Key': `${notificationData.settlementId}-${notificationData.discrepancyType}`
        },
        timeout: 5000
      });

      return {
        success: true,
        externalId: response.data.id || response.headers['x-request-id'],
        statusCode: response.status
      };
    } catch (error) {
      const retryAfterHeader = error.response?.headers?.['retry-after'];
      const retryAfterSeconds = Number.parseInt(retryAfterHeader, 10);

      const wrappedError = new Error(`Webhook delivery failed: ${error.message}`);
      wrappedError.statusCode = error.response?.status || null;
      wrappedError.retryAfterMs = Number.isFinite(retryAfterSeconds) ? retryAfterSeconds * 1000 : null;
      throw wrappedError;
    }
  }

  /**
   * Calculate exponential backoff delay
   */
  getBackoffDelay(attempt) {
    return Math.min(1000 * Math.pow(2, attempt), 300000); // Max 5 minutes
  }

  /**
   * Get next retry time
   */
  getNextRetryTime(attempt) {
    return new Date(Date.now() + this.getBackoffDelay(attempt));
  }
}

module.exports = new NotificationService();
