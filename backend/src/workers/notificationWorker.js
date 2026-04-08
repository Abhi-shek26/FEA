const { notificationQueue } = require('../config/queue');
const Notification = require('../models/Notification');
const notificationService = require('../services/notificationService');

class NotificationWorker {

  constructor() {
    this.concurrency = parseInt(process.env.NOTIFICATION_WORKER_CONCURRENCY || '2', 10);
  }

  /**
   * Initialize the worker and start processing queue
   */
  async start() {
    console.log('Starting notification worker...');

    notificationQueue.process(this.concurrency, async (job) => {
      return this.processNotification(job);
    });

    // Retry failed notifications periodically
    setInterval(() => this.retryFailedNotifications(), 60000); // Every minute

    console.log('Notification worker started');
  }

  /**
   * Process a single notification job
   */
  async processNotification(job) {
    const {
      settlementId, awbNumber, merchantId, discrepancyType,
      expectedValue, actualValue, suggestedAction, courierPartner
    } = job.data;

    try {
      // Create notification record
      let notification = await Notification.findOne({ settlementId, discrepancyType });

      if (!notification) {
        notification = new Notification({
          settlementId,
          awbNumber,
          merchantId,
          discrepancyType,
          expectedValue,
          actualValue,
          suggestedAction,
          status: 'PENDING'
        });
      }

      // Send notification
      const result = await notificationService.sendNotification({
        settlementId,
        awbNumber,
        merchantId,
        courierPartner,
        discrepancyType,
        expectedValue,
        actualValue,
        suggestedAction
      });

      notification.status = 'SENT';
      notification.sentAt = new Date();
      notification.externalId = result.externalId;
      notification.deliveryAttempts = (notification.deliveryAttempts || 0) + 1;
      await notification.save();

      console.log(`Notification sent for ${awbNumber}: ${discrepancyType}`);
      return { success: true, notificationId: notification._id };

    } catch (error) {
      console.error(`Notification failed for ${awbNumber}:`, error.message);

      let notification = await Notification.findOne({ settlementId, discrepancyType });
      if (!notification) {
        notification = new Notification({
          settlementId,
          awbNumber,
          merchantId,
          discrepancyType,
          expectedValue,
          actualValue,
          suggestedAction,
          status: 'FAILED'
        });
      }

      notification.deliveryAttempts = (notification.deliveryAttempts || 0) + 1;
      notification.error = error.message;

      if (notification.deliveryAttempts >= notification.maxRetries) {
        notification.status = 'DEAD_LETTER';
        console.log(`Notification moved to dead letter: ${awbNumber}`);
      } else {
        notification.status = 'RETRYING';
        if (error.statusCode === 429 && error.retryAfterMs) {
          notification.nextRetryAt = new Date(Date.now() + error.retryAfterMs);
        } else {
          notification.nextRetryAt = notificationService.getNextRetryTime(notification.deliveryAttempts);
        }
      }

      await notification.save();
      throw error; // Re-throw to let Bull handle retries
    }
  }

  /**
   * Retry failed notifications
   */
  async retryFailedNotifications() {
    const retryingNotifications = await Notification.find({
      status: 'RETRYING',
      nextRetryAt: { $lte: new Date() }
    }).limit(20);

    for (const notification of retryingNotifications) {
      try {
        const result = await notificationService.sendNotification({
          settlementId: notification.settlementId,
          awbNumber: notification.awbNumber,
          merchantId: notification.merchantId,
          discrepancyType: notification.discrepancyType,
          expectedValue: notification.expectedValue,
          actualValue: notification.actualValue,
          suggestedAction: notification.suggestedAction
        });

        notification.status = 'SENT';
        notification.sentAt = new Date();
        notification.externalId = result.externalId;
        notification.deliveryAttempts += 1;
        await notification.save();

        console.log(`Retry successful for ${notification.awbNumber}`);
      } catch (error) {
        notification.deliveryAttempts += 1;
        notification.error = error.message;

        if (notification.deliveryAttempts >= notification.maxRetries) {
          notification.status = 'DEAD_LETTER';
          console.log(`Notification moved to dead letter after retries: ${notification.awbNumber}`);
        } else {
          if (error.statusCode === 429 && error.retryAfterMs) {
            notification.nextRetryAt = new Date(Date.now() + error.retryAfterMs);
          } else {
            notification.nextRetryAt = notificationService.getNextRetryTime(notification.deliveryAttempts);
          }
        }
        await notification.save();
      }
    }
  }
}

module.exports = new NotificationWorker();
