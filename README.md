## 🎯 Overview

CleverBooks Settlement System ingests courier settlement data, automatically reconciles it against actual orders, detects discrepancies (COD shortfalls, weight disputes, phantom charges, etc.), and sends notifications to merchants via an external API. The system uses a clean architecture with message queuing for scalability and reliability.

## Loom Video Link: [LOOM](https://www.loom.com/share/30aa826c17b84c42a8a333c38020dcee)

## 🏗️ Architecture

### Technology Stack
- **Backend**: Node.js + Express
- **Frontend**: React + Vite
- **Database**: MongoDB (settlements, orders, jobs, notifications)
- **Queue**: Bull + Redis (for async notification processing)
- **Scheduling**: node-cron (IST timezone-aware reconciliation)
- **Notifications**: External webhook (webhook.site or custom API)

### Key Components

```
┌─────────────────────────────────────────────────────────────┐
│                     React Frontend                          │
│  - Upload Interface  - Dashboard  - Settlement Viewer       │
└────────────────┬────────────────────────────────────────────┘
                 │
┌────────────────▼────────────────────────────────────────────┐
│              Express Backend (API Server)                   │
│  /api/settlements/upload  - Ingest CSV/JSON                 │
│  /api/settlements         - List & filter records           │
│  /api/jobs/reconcile      - Trigger reconciliation          │
│  /api/notifications       - Delivery logs                   │
└────────────────┬────────────────────────────────────────────┘
                 │
    ┌────────────┴────────────┐
    │                         │
┌───▼──────────┐     ┌───────▼────────┐
│   MongoDB    │     │ Redis + Bull   │
│              │     │  Queue System  │
│ - Orders     │     │                │
│ - Settlements│     │ Discrepancy    │
│ - Jobs       │     │ Events         │
│ - Notifications     └───────┬────────┘
└──────────────┘              │
                    ┌─────────▼──────────┐
                    │Notification Worker│
                    │ (Async Processor) │
                    └─────────┬─────────┘
                              │
                    ┌─────────▼──────────┐
                    │ External Webhook   │
                    │ (webhook.site)     │
                    └────────────────────┘
```

## 📋 Discrepancy Detection Rules

The system implements all 5 required rules:

1. **COD Short-remittance**: `settledCodAmount < codAmount - tolerance`
   - Tolerance: Min(2% of COD amount, ₹10)

2. **Weight Dispute**: `chargedWeight > declaredWeight × 1.10`
   - Flag if courier charged >10% more than declared

3. **Phantom RTO Charge**: `rtoCharge > 0 AND orderStatus = DELIVERED`
   - RTO (Return to Origin) charge applied to delivered orders

4. **Overdue Remittance**: `deliveryDate > 14 days ago AND no settlementDate`
   - Settlement delayed beyond agreed cycle (14 days)

5. **Duplicate Settlement**: `awbNumber appears in multiple batches`
   - Same shipment settled multiple times

## 🚀 Quick Start

### Option 1: Docker Compose (Recommended)

```bash
# Clone/navigate to project
cd FEA

# Set webhook URL (optional). By default, backend uses local /api/mock-webhook
export WEBHOOK_URL="https://webhook.site/your-unique-token"

# Start all services
docker-compose up -d

# Seed database with test data
docker exec courier-backend npm run seed

# (Optional) Seed only without reconciliation
docker exec courier-backend npm run seed:only

# Access UI
open http://localhost:3000
```

### Option 2: Local Development

**Prerequisites**: Node.js 18+, MongoDB, Redis

```bash
# Backend
cd backend
cp .env.example .env
npm install
npm run seed
npm start

# Frontend (new terminal)
cd frontend
npm install
npm run dev

# Access UI at http://localhost:3000
```

## 📊 Usage Workflow

### 1. Upload Settlement Data

**Endpoint**: `POST /api/settlements/upload`

Upload CSV or JSON file with settlement records (max 1000 rows):

```csv
awbNumber,settledCodAmount,chargedWeight,forwardCharge,rtoCharge,codHandlingFee,settlementDate
AWB001,4500,1.5,50,0,90,2024-04-08
AWB002,4800,2.5,50,150,96,2024-04-08
```

**Features**:
- Rate limiting: 5 requests per minute per IP
- Idempotency: Same batch re-upload prevented via batchId
- Automatic parsing of CSV/JSON formats

### 2. Trigger Reconciliation

**Endpoint**: `POST /api/jobs/reconcile`

Manually trigger or automatically scheduled (2:00 AM IST):

```bash
curl -X POST http://localhost:5000/api/jobs/reconcile
```

PowerShell (Windows):

```powershell
Invoke-RestMethod -Method Post -Uri http://localhost:5000/api/jobs/reconcile
```

**What happens**:
1. Compares each settlement against order records
2. Detects discrepancies using 5 rules
3. Marks records as MATCHED/DISCREPANCY/PENDING_REVIEW
4. Publishes discrepancy events to Bull queue

### 3. Notifications Sent Automatically

Worker processes queue and sends notifications:

```json
{
  "merchantId": "MERCHANT-1",
  "awbNumber": "AWB001",
  "courierPartner": "shiprocket",
  "discrepancyType": "COD_SHORT_REMITTANCE",
  "expectedValue": 5000,
  "actualValue": 4500,
  "suggestedAction": "Contact courier to recover short-remitted amount",
  "timestamp": "2024-04-08T10:30:00Z"
}
```

### 4. View Dashboard & Logs

**UI Pages**:
- **Dashboard**: Overall stats, last job, quick start guide
- **Upload**: Batch file upload with format examples
- **Settlements**: View all settlements, filter by status, expand for details
- **Jobs**: Reconciliation history and manual trigger button
- **Notifications**: Delivery logs with retry/dead-letter tracking

## 🔧 Design Decisions

### 1. Message Queue (Bull + Redis)
**Why**: Decoupling reconciliation from notification delivery ensures:
- Reconciliation completes without waiting for webhooks
- Failed notifications retry independently with exponential backoff
- Scalable to handle thousands of concurrent notifications

**Alternative considered**: Direct API calls from reconciliation service
- ❌ Would block if webhook slow/down
- ❌ Would lose data on failure

### 2. Scheduled Jobs (node-cron)
**Why**:
- Simple implementation for background jobs
- Timezone-aware scheduling (IST)
- No additional infrastructure beyond Node process

**Production alternative**: Dedicated job queue (Bull, Agenda, etc.)

### 3. MongoDB vs Relational
**Why**:
- Flexible schema for varied discrepancy details
- Easy to store nested/mixed data types
- Rapid iteration during development

### 4. Webhook Notifications
**Why**:
- No credentials management (webhook.site is public)
- Easy testing and debugging
- Real external API integration without auth overhead

**Production upgrade**:
- Email via SendGrid
- SMS via Twilio
- In-app notifications via WebSockets

### 5. Idempotency Implementation
**Why prevent duplicate batch processing**:
- **Batch Upload**: Uploaded batch assigned unique `batchId`
  - Settlement creation fails if batchId already exists
  - Prevents duplicate settlements if same file uploaded twice
- **External API Calls**: Webhook notifications include `X-Idempotency-Key` header
  - Implementation: `backend/src/services/notificationService.js`
  - Key format: `${settlementId}_${discrepancyType}_${timestamp}`
  - Prevents merchant receiving duplicate notifications for same discrepancy
  - External API can use this key to deduplicate on their end
  - Example header: `X-Idempotency-Key: 507f1f77bcf86cd799439011_COD_SHORT_REMITTANCE_1712606400000`

### 6. Exponential Backoff Retry
**Strategy**:
- Attempt 1: immediate
- Attempt 2: 2 seconds
- Attempt 3: 4 seconds
- ...max 5 minutes between retries
- After 5 failures: moved to dead-letter queue

## 📦 Seed Data

Generate 60 test orders + 1 settlement batch with intentional discrepancies:

```bash
# Docker
docker exec courier-backend npm run seed

# Seed without running reconciliation
docker exec courier-backend npm run seed:only

# Local
npm run seed
```

By default, `npm run seed` now runs reconciliation automatically so dashboard metrics update immediately.

**Generated discrepancies**:
- 10% COD short-remittance
- 10% weight disputes
- 10% phantom RTO charges
- 5% overdue remittances
- Remaining: matched records

## 🧪 Testing Checklist

- [ ] **Upload**: CSV/JSON with valid data
- [ ] **Rate limit**: Trigger >5 uploads/min (should fail)
- [ ] **Reconciliation**: Manual trigger shows correct discrepancy counts
- [ ] **Notifications**: Check webhook.site for sent payloads
- [ ] **Retry logic**: Stop Redis, trigger notification, resume Redis (should retry)
- [ ] **Dead letter**: After 5 failed retries, notification moves to DEAD_LETTER
- [ ] **Scheduling**: Verify 2 AM IST job runs (check logs)
- [ ] **Duplicate batch**: Re-upload same batchId (should error 409)
- [ ] **Discrepancy accuracy**: Manually verify detected discrepancies match rules

## 📚 API Reference

### Settlements

```
GET  /api/settlements?status=DISCREPANCY&page=1&limit=20
POST /api/settlements/upload (multipart/form-data)
GET  /api/settlements/:id
```

### Jobs

```
POST /api/jobs/reconcile
GET  /api/jobs?page=1&limit=10
GET  /api/jobs/:jobId
```

### Notifications

```
GET /api/notifications?status=SENT&page=1&limit=20
GET /api/notifications/stats/summary
GET /api/notifications/:id
```

## 🔐 Security Considerations

1. **Rate Limiting**: 5 requests/minute on upload endpoint
   - Prevents abuse of file upload functionality
   - Per-IP tracking via `rateLimit` middleware

2. **Idempotency**: Prevents duplicate data entry and processing
   - **Batch Level**: `batchId` check prevents duplicate settlement uploads (409 Conflict if exists)
   - **API Level**: `X-Idempotency-Key` header on webhook calls (format: `{settlementId}_{type}_{timestamp}`)
   - **Queue Level**: Bull queue maintains job IDs to prevent duplicate processing
   - **External System**: Webhook receiver should use idempotency key for deduplication on their end

3. **Input Validation**: CSV/JSON parsing with error handling
   - File size limits (max 1000 rows per batch)
   - Data type validation (amounts must be numbers, dates must be ISO format)
   - CSV header validation

4. **CORS**: Configured to frontend only
   - Frontend URL: `http://localhost:3000` (development)
   - Production: update to your domain

5. **No auth** (by design): Assumes internal CleverBooks network
   - For external exposure: add JWT middleware (see Future Improvements)

## ⚠️ Assumptions

1. **Webhook Availability**: webhook.site always reachable; production uses more reliable endpoint
2. **IST Timezone**: Reconciliation scheduled for 2 AM IST (Asia/Kolkata)
3. **14-day Settlement Cycle**: Assumed settlement within 14 days; configurable
4. **No Real Courier API**: Using mock/hardcoded data; real implementation would call courier APIs
5. **Single Batch Processing**: Assumes settlements arrive in batches, not streaming
6. **Order Pre-existence**: Assumes orders already created in MongoDB before settlement upload
7. **No Authentication**: System assumes internal use; add OAuth/JWT for external access

## 🤔 Few Questions 

1. **Dispute Resolution**: When a discrepancy is found (e.g., ₹500 COD short-remittance), what's the expected merchant action? Do they auto-dispute with the courier or manual review?
   - *Why ask*: Determines if we need a "dispute ticket creation" endpoint and dispute tracking

2. **Notification Urgency**: How quickly must merchants be notified after discrepancy detection? Same day, within 1 hour, real-time?
   - *Why ask*: Justifies the 2 AM IST scheduled job vs. real-time event-driven design

3. **Duplicate AWBs**: If a merchant re-ships the same order (customer says didn't receive), can we have two AWBs for same merchandise?
   - *Why ask*: Affects duplicate settlement detection logic and requires merchant clarification

4. **Webhook Availability SLA**: If webhook.site is down for 2 hours, what's the acceptable response? Keep retrying or permanent failure?
   - *Why ask*: Sets backoff limits and dead-letter timeout (currently hardcoded at 32 seconds max)


## 🚀 Future Improvements (With More Time)

### Short Term
- [ ] **Authentication**: Add JWT middleware for API security
- [ ] **Real Courier APIs**: Integrate actual Shiprocket, Delhivery APIs
- [ ] **Email Notifications**: SendGrid integration as alternative to webhooks
- [ ] **Search & Filter**: Advanced filtering on settlements page (date range, courier, etc.)
- [ ] **Bulk Actions**: Export selected settlements to CSV, bulk status updates

### Medium Term
- [ ] **Analytics Dashboard**: Charts showing discrepancy trends by courier, merchant, type
- [ ] **Re-reconciliation**: Manual re-run for specific batches or date ranges
- [ ] **Audit Trail**: Track who triggered jobs, action history
- [ ] **Webhook Signature Verification**: HMAC signing for security
- [ ] **Auto-recovery Suggestions**: ML-based detection of recovery patterns

### Long Term
- [ ] **Microservices Architecture**: Separate reconciliation & notification services
- [ ] **Event Sourcing**: Full audit trail of all state changes
- [ ] **Multi-currency Support**: Handle settlements in multiple currencies
- [ ] **Machine Learning**: Anomaly detection for unusual settlement patterns
- [ ] **Real-time Streaming**: WebSocket updates for live reconciliation progress
- [ ] **Backup Strategy**: Automated MongoDB backups, disaster recovery

## 🐛 Known Limitations

1. **Single Server**: Horizontal scaling requires load balancer + shared Redis/MongoDB
2. **Timezone Hardcoded**: Only IST scheduling (could make configurable)
3. **No Data Encryption**: Settlement data stored in plain text
4. **No Pagination on Queue**: All events fetched in memory
5. **CSV Size Limit**: 1000 rows per batch (could increase with streaming)

## 📝 Environment Variables

```env
# Backend
NODE_ENV=development|production
PORT=5000
MONGODB_URI=mongodb://mongo:27017/courier-settlement
REDIS_HOST=redis
REDIS_PORT=6379
WEBHOOK_URL=https://webhook.site/unique-id
RECONCILIATION_CRON="0 2 * * *"
CORS_ORIGIN=http://localhost:3000

# Frontend
VITE_API_URL=http://localhost:5000/api
```

## 📦 Project Structure

```
FEA/
├── backend/
│   ├── src/
│   │   ├── models/           # MongoDB schemas
│   │   ├── routes/           # API endpoints
│   │   ├── services/         # Business logic
│   │   ├── workers/          # Async workers
│   │   ├── middleware/       # Express middleware
│   │   ├── config/           # DB, queue config
│   │   └── app.js            # Express app
│   ├── scripts/
│   │   └── seed.js           # Data generator
│   ├── server.js             # Entry point
│   ├── .env                  # Environment config
│   └── Dockerfile
│
├── frontend/
│   ├── src/
│   │   ├── pages/            # React components (pages)
│   │   ├── components/       # Reusable components
│   │   ├── api/              # API client
│   │   ├── App.jsx           # Main app
│   │   └── App.css           # Global styles
│   ├── index.html            # HTML entry
│   ├── vite.config.js        # Vite config
│   └── Dockerfile
│
├── docker-compose.yml        # Multi-container setup
├── .gitignore
└── README.md
```

## 🤝 Contributing / Support

For questions on design decisions, refer to "Design Decisions" section above. Key architectural choices prioritize:

1. **Simplicity**: Use proven patterns, avoid over-engineering
2. **Scalability**: Message queue ensures we can handle growth
3. **Reliability**: Retry logic & dead-letter for failure handling
4. **Maintainability**: Clear separation of concerns

