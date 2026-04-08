##  How Notifications Work

### **Step 1: Reconciliation Detects Discrepancies**

When you trigger reconciliation (manually or scheduled at 2 AM IST):

```
Backend reconciliation job runs
    ↓
Compares 60 settlements vs 60 orders
    ↓
Detects discrepancies using 5 rules
    ↓
Found: COD short-remittance, weight issue, phantom RTO, etc.
```

Example detection:
```javascript
// In reconciliationService.js
if (settlement.settledCodAmount < order.codAmount - tolerance) {
  discrepancies.push('COD_SHORT_REMITTANCE');
  // Mark as DISCREPANCY
}
```

---

### **Step 2: Publish Events to Queue**

For each discrepancy found, the system **publishes an event to a message queue**:

```javascript
// reconciliationService.js - Line ~125
for (const discrepancy of settlement.discrepancies) {
  await notificationQueue.add({
    settlementId: settlement._id,
    awbNumber: 'AWB001',
    merchantId: 'MERCHANT-1',
    courierPartner: 'shiprocket',
    discrepancyType: 'COD_SHORT_REMITTANCE',
    expectedValue: 5000,
    actualValue: 4500,
    suggestedAction: 'Contact courier to recover amount'
  });
}
```

**What is the Queue?**
- Uses **Bull** library + **Redis**
- Stores messages persistently
- Decouples reconciliation from notifications
- Allows retries if delivery fails

**Why a Queue?**
✅ Reconciliation finishes quickly (doesn't wait for webhooks)
✅ If webhook fails, message stays in queue for retry
✅ Can process multiple notifications in parallel
✅ Scales to thousands of notifications

---

### **Step 3: Notification Worker Processes Queue**

A separate background worker **continuously monitors the queue** and processes pending messages:

```javascript
// notificationWorker.js
notificationQueue.process(10, async (job) => {
  // Process up to 10 jobs in parallel
  return this.processNotification(job);
});
```

**The worker:**
1. Picks a message from the queue
2. Sends it to the webhook URL
3. Updates delivery status in database
4. If failed → schedules retry with exponential backoff

---

### **Step 4: Send to External Webhook**

The worker calls your **external API** (webhook.site in this case):

```javascript
// notificationService.js
const response = await axios.post(webhookUrl, {
  merchantId: 'MERCHANT-1',
  awbNumber: 'AWB001',
  courierPartner: 'shiprocket',
  discrepancyType: 'COD_SHORT_REMITTANCE',
  expectedValue: 5000,
  actualValue: 4500,
  suggestedAction: 'Contact courier to recover amount',
  timestamp: '2024-04-09T10:30:00Z'
}, {
  headers: {
    'X-Idempotency-Key': '...' // Prevents duplicate processing
  }
});
```

**Webhook Request Flow:**
```
Backend Worker
    ↓
POST https://webhook.site/unique-id
    ↓
External Service Receives Notification
    ↓
Response 200 → Success (mark as SENT)
Response 5xx → Failure (mark as RETRYING, schedule retry)
Timeout     → Failure (schedule retry)
```

---

### **Step 5: Update Notification Status**

After sending, the system updates the database:

```javascript
// notificationWorker.js
notification.status = 'SENT';        // or 'FAILED' or 'RETRYING'
notification.sentAt = new Date();
notification.deliveryAttempts += 1;
notification.externalId = response.id;
await notification.save();
```

**Status Options:**
-  **SENT** - Successfully delivered
-  **PENDING** - Waiting to be processed
-  **RETRYING** - Failed, will retry soon
-  **FAILED** - Temporary failure
-  **DEAD_LETTER** - Permanently failed (after 5 retries)

---

##  Complete Data Flow Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                   RECONCILIATION JOB                        │
│  (Runs at 2 AM IST or manual trigger)                       │
└─────────────────┬───────────────────────────────────────────┘
                  │
                  ├─ Compare settlements vs orders
                  ├─ Detect discrepancies (5 rules)
                  └─ For each discrepancy:
                       │
                       ├─ Save to Settlement (status: DISCREPANCY)
                       └─ Publish to Bull Queue
                            │
┌───────────────────────────▼──────────────────────────────────┐
│              BULL QUEUE (Redis-backed)                       │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ Job 1: COD_SHORT_REMITTANCE (AWB001)                    │ │
│  │ Job 2: WEIGHT_DISPUTE (AWB002)                          │ │
│  │ Job 3: PHANTOM_RTO_CHARGE (AWB003)                      │ │
│  │ ...persisted until successfully delivered               │ │
│  └─────────────────────────────────────────────────────────┘ │
└───────────────────────┬──────────────────────────────────────┘
                        │
                        ├─ Process up to 10 jobs in parallel
                        │
┌───────────────────────▼──────────────────────────────────────┐
│            NOTIFICATION WORKER (Background)                  │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ 1. Pick job from queue                                 │ │
│  │ 2. Build notification payload                          │ │
│  │ 3. Send POST to webhook                                │ │
│  │ 4. Check response                                      │ │
│  │ 5. Update database with status                         │ │
│  │ 6. If failed → Schedule retry with backoff             │ │
│  └─────────────────────────────────────────────────────────┘ │
└───────────────────────┬──────────────────────────────────────┘
                        │
                        ├─ Success (200 OK)
                        │       ↓
                        │   Status: SENT ✅
                        │
                        ├─ Failure (5xx, timeout)
                        │       ↓
                        │   1st retry: 2 sec later
                        │   2nd retry: 4 sec later
                        │   3rd retry: 8 sec later
                        │   4th retry: 16 sec later
                        │   5th retry: 32 sec later
                        │   After 5 failures → DEAD_LETTER ☠️
                        │
┌───────────────────────▼──────────────────────────────────────┐
│         EXTERNAL WEBHOOK (webhook.site or custom API)        │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ POST /webhooks/settlements                             │ │
│  │                                                         │ │
│  │ {                                                       │ │
│  │   "merchantId": "MERCHANT-1",                           │ │
│  │   "awbNumber": "AWB001",                                │ │
│  │   "courierPartner": "shiprocket",                       │ │
│  │   "discrepancyType": "COD_SHORT_REMITTANCE",            │ │
│  │   "expectedValue": 5000,                                │ │
│  │   "actualValue": 4500,                                  │ │
│  │   "suggestedAction": "Contact courier...",              │ │
│  │   "timestamp": "2024-04-09T10:30:00Z"                  │ │
│  │ }                                                       │ │
│  └─────────────────────────────────────────────────────────┘ │
└───────────────────────────────────────────────────────────────┘
```

---

##  Retry Logic (Exponential Backoff)

If webhook delivery fails:

```javascript
// notificationService.js
getBackoffDelay(attempt) {
  return Math.min(1000 * Math.pow(2, attempt), 300000);
  //     1000ms * 2^attempt, MAX 5 minutes
}

// Retry schedule:
// Attempt 1: Immediate (fail)
// Attempt 2: 2 seconds
// Attempt 3: 4 seconds
// Attempt 4: 8 seconds
// Attempt 5: 16 seconds
// Attempt 6: 32 seconds
// After 6 attempts: Move to DEAD_LETTER queue
```

---

##  Real Example: Full Workflow

### **Scenario:** Upload 60 settlements, run reconciliation

**Time: 10:00 AM**
```
1. Frontend: Click "Run Reconciliation"
   └─ POST /api/jobs/reconcile
```

**Time: 10:00:05 AM** (5 seconds later)
```
2. Backend Reconciliation:
   - Compares 60 settlements vs 60 orders
   - Detects 36 discrepancies
   - Publishes 36 events to Bull queue
   - Status: COMPLETED

3. Notifications Published to Queue:
   - [PENDING] COD_SHORT_REMITTANCE (AWB001)
   - [PENDING] WEIGHT_DISPUTE (AWB002)
   - [PENDING] PHANTOM_RTO (AWB003)
   - ... (36 total)
```

**Time: 10:00:06 AM** (1 second later)
```
4. Notification Worker Starts Processing:
   - Process 10 jobs in parallel
   - Send POST to webhook for each
   - Update status in DB

5. Webhook.site Receives Notifications:
   - Shows POST requests from backend
   - Each contains discrepancy details
```

**Time: 10:00:10 AM** (all sent)
```
6. Dashboard shows:
   - Notifications page: 36 SENT ✅
   - 0 FAILED
   - 0 RETRYING
```

---

## 🔍 How to Monitor Notifications

### **In Frontend Dashboard:**

1. **Go to "Notifications" page**
   - See summary stats (SENT, FAILED, RETRYING, DEAD_LETTER)
   - View detailed logs of each notification
   - Filter by status

2. **Check webhook.site:**
   - Visit your webhook URL: `https://webhook.site/your-unique-id`
   - See all POST requests received
   - Click any request to see full payload
   - See timestamps, headers, body

### **In Backend Logs:**

```bash
docker logs -f courier-backend
```

You'll see:
```
Initializing Redis queue with URL: redis://redis:6379
Notification worker started
Processing job: COD_SHORT_REMITTANCE (AWB001)
Notification sent for AWB001: COD_SHORT_REMITTANCE
Retry successful for AWB002
Notification moved to dead letter after retries: AWB099
```

---

##  Key Components

### **1. Bull Queue (backend/src/config/queue.js)**
```javascript
const notificationQueue = new Queue('notifications', redisUrl);
// Stores unprocessed notifications in Redis
```

### **2. Notification Worker (backend/src/workers/notificationWorker.js)**
```javascript
notificationQueue.process(10, async (job) => {
  // Process up to 10 in parallel
});
```

### **3. Notification Service (backend/src/services/notificationService.js)**
```javascript
axios.post(webhookUrl, payload);
// Actually sends the HTTP request
```

### **4. Reconciliation Service (backend/src/services/reconciliationService.js)**
```javascript
await notificationQueue.add({...});
// Publishes discrepancy events
```

### **5. Database (Notification collection)**
```
- settlementId
- awbNumber
- merchantId
- discrepancyType
- status (SENT/FAILED/RETRYING/DEAD_LETTER)
- deliveryAttempts
- sentAt
- error (if failed)
```

---

##  Why This Architecture?

✅ **Decoupled:** Reconciliation doesn't depend on webhook success
✅ **Reliable:** Messages stored in Redis, survive restarts
✅ **Scalable:** Process 100+ notifications in parallel
✅ **Fault-tolerant:** Automatic retries with backoff
✅ **Observable:** Track every notification's journey
✅ **Idempotent:** Each notification has unique key (no duplicates)

---

##  Testing the Notification System

### **Step 1: Go to Dashboard**
```
http://localhost:3000
```

### **Step 2: Click "Run Reconciliation Job"**
- Backend compares data
- Publishes to queue

### **Step 3: Check "Notifications" Page**
- Should show SENT status
- View count increasing

### **Step 4: Visit webhook.site**
```
https://webhook.site/YOUR-UNIQUE-ID
```
- See POST requests
- Click to see full payload with discrepancy details

### **Step 5: Check Logs**
```bash
docker logs -f courier-backend
```
- Watch worker processing notifications
- See retry attempts if any fail

---

##  Notification Status Transitions

```
PENDING
    │
    ├─── Webhook 200 OK ──→ SENT ✅
    │
    └─── Webhook Fails ──→ RETRYING
             │
             ├─ Retry 1 (2s): Fails ──→ RETRYING
             ├─ Retry 2 (4s): Fails ──→ RETRYING
             ├─ Retry 3 (8s): Fails ──→ RETRYING
             ├─ Retry 4 (16s): Fails ──→ RETRYING
             ├─ Retry 5 (32s): Fails ──→ RETRYING
             └─ Retry 6 (after max): ──→ DEAD_LETTER ☠️
```

---

##  Summary

1. **Reconciliation** detects problems
2. **Queue** stores notifications reliably
3. **Worker** processes them asynchronously
4. **Webhook** receives notifications
5. **Retry logic** handles failures automatically
6. **Dashboard** shows status of everything

Everything is **decoupled** = resilient, scalable, observable! 🚀

