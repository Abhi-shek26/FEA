const Queue = require('bull');

const redisHost = process.env.REDIS_HOST || 'redis';
const redisPort = parseInt(process.env.REDIS_PORT) || 6379;

const redisUrl = `redis://${redisHost}:${redisPort}`;

console.log('Initializing Redis queue with URL:', redisUrl);

const redisConfig = {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
  enableOfflineQueue: false
};

const notificationQueue = new Queue('notifications', redisUrl, redisConfig);

// Event handlers
notificationQueue.on('error', (err) => {
  console.error('Queue error:', err);
});

notificationQueue.on('failed', (job, err) => {
  console.error('Job failed:', job.id, err.message);
});

module.exports = {
  notificationQueue,
  redisConfig
};
