const axios = require('axios');
const Notification = require('../models/Notification');

class NotificationService {

  /**
   * Send notification to webhook.site or external API
   */
  async sendNotification(notificationData) {
    const webhookUrl = process.env.WEBHOOK_URL || 'https://webhook.site/unique-id';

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
      throw new Error(`Webhook delivery failed: ${error.message}`);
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
