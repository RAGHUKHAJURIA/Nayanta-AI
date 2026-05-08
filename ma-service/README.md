# ma-service

## Overview

`ma-service` is the multi-agent backend microservice for **Community Capital Grid** — a platform that automatically matches Indian citizens with government welfare schemes, processes applications end-to-end, and manages grievances. It orchestrates AI-driven eligibility evaluation, document validation, status tracking, and citizen notifications through a BullMQ-powered queue system.

---

## Architecture

| Layer | Responsibility |
|---|---|
| **Schemes DB** | JSON-backed scheme definitions seeded into Firestore (`/schemes`) with eligibility criteria, document checklists, and rubrics |
| **Rule Engine** | Deterministic hard/soft rule evaluation — cohort, age, income ceiling, required registrations, conflict flags |
| **RAG Pipeline** | Qdrant vector store for semantic retrieval of similar approval patterns; Gemini `text-embedding-004` for embedding |
| **BullMQ Queues** | 8 named async queues with Redis backend; job retry, failure logging, and metrics |
| **Integrations** | WhatsApp (Twilio), Voice (Exotel), Documents (DigiLocker mock), Grievances (CPGRAMS mock), Storage (GCS) |
| **State Machine** | 13-state application lifecycle with validated transitions, Firestore history, and WhatsApp notifications on every state change |

---

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js 20 + TypeScript |
| Framework | Express |
| Task Queues | BullMQ + ioredis |
| Vector DB | Qdrant (`@qdrant/js-client-rest`) |
| LLM | Google Gemini 1.5 Flash (`@google/generative-ai`) |
| Database | Firestore (Firebase Admin) |
| PDF Parsing | `pdf-parse` |
| WhatsApp | Twilio SDK |
| Voice | Exotel REST API (axios) |
| Cloud Storage | `@google-cloud/storage` |
| Validation | Zod |
| Testing | Jest + ts-jest |

---

## Queue System

| Queue | Name | Payload Summary |
|---|---|---|
| Profile | `profile` | `{ userId, profileData }` — validate and upsert user profile |
| Eligibility | `eligibility` | `{ userId, applicationId, profile, activeSchemeIds }` — rank eligible schemes |
| Documents | `docs` | `{ userId, applicationId, documentUrl, documentType }` — verify document |
| Drafting | `drafting` | `{ applicationId, schemeId, profile }` — auto-draft application form |
| Status | `status` | `{ applicationId, fromState, toState, userId, reason? }` — state transition |
| CSR | `csr` | `{ applicationId, mandateId }` — match CSR funding to applicant |
| Notifications | `notifications` | `{ userId, to, message, channel: 'whatsapp'\|'sms'\|'call' }` |
| Grievance | `grievance` | `{ applicationId, userId, schemeId, grievanceText, filedAt }` |

---

## State Machine

```
PENDING ──────────────────────────────────────────► REJECTED (terminal)
  │                                                      ▲
  ▼                                                      │
MATCHED ──────────────────────────────────────────► REJECTED
  │                                                      ▲
  ▼                                                      │
DOCS_PENDING ─────────────────────────────────────► REJECTED
  │   ▲ (re-request)                                     ▲
  ▼   │                                                  │
VALIDATING ───────────────────────────────────────► REJECTED
  │                                                      ▲
  ▼                                                      │
DRAFTING ─────────────────────────────────────────► REJECTED
  │                                                      ▲
  ▼                                                      │
REVIEW ◄──────────────────────────────────────────       │
  │   └──► DRAFTING (revision)                          │
  ▼                                                      │
SUBMITTED ────────────────────────────────────────► REJECTED
  │
  ▼
TRACKING ──────────────────────► GRIEVANCE_FILED ──► TRACKING
  │                                                      
  ▼
RECEIVED
  │
  ▼
RENEWAL_DUE
  │
  └──► PENDING (renewal cycle restart)
```

---

## Setup

```bash
# 1. Copy and fill environment variables
cp .env.example .env

# 2. Install dependencies
npm install

# 3. Start the development server
npm run dev
```

The server listens on `http://localhost:3001` by default.

---

## API Routes

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/profile/submit` | Queue profile ingestion job |
| `POST` | `/api/eligibility/check` | Queue eligibility evaluation |
| `POST` | `/api/documents/validate` | Queue document verification |
| `POST` | `/api/notify/whatsapp` | Queue WhatsApp notification |
| `POST` | `/api/grievance/file` | Queue CPGRAMS grievance filing |
| `GET` | `/api/track/:applicationId` | Get current state + full history |
| `GET` | `/api/queues/metrics` | BullMQ metrics for all 8 queues |
| `POST` | `/api/queues/pause` | Pause all queues |
| `POST` | `/api/queues/resume` | Resume all queues |
| `GET` | `/api/health` | Service health (Redis, workers, collections) |

---

## Testing

```bash
npm test
```

Current test count: **~95 tests** across 8 suites.

| Suite | Tests |
|---|---|
| `RuleEngine.test.ts` | 10 — deterministic eligibility cases |
| `ragPipeline.test.ts` | 10 — Chunker + RAGPipeline |
| `QueueManager.test.ts` | 12 — queue lifecycle |
| `integrations.test.ts` | 17 — all 5 external services in demo mode |
| `stateMachine.test.ts` | 21 — all 13 transitions + Firestore |
| `workers.test.ts` | 10 — all 5 BullMQ workers |
| `integration.test.ts` | 20 — Priya + Ramesh end-to-end journeys |
| `ruleEngine.integration.test.ts` | 7 — cross-scheme conflict edge cases |

---

## Demo Mode

All external services fall back to **demo mode** automatically when credentials are absent or use the `your_` placeholder prefix — no real API calls are made:

| Service | Demo trigger |
|---|---|
| WhatsApp (Twilio) | `TWILIO_ACCOUNT_SID` absent or starts with `your_` |
| Voice (Exotel) | `EXOTEL_API_KEY` absent or starts with `your_` |
| Cloud Storage (GCS) | `FIREBASE_PROJECT_ID` absent or starts with `your_` |
| DigiLocker | Always demo (mock metadata returned) |
| CPGRAMS | Always demo (deterministic grievance IDs) |

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `PORT` | No | HTTP server port (default: `3001`) |
| `FIREBASE_PROJECT_ID` | Yes | Firebase/GCP project ID |
| `FIREBASE_CLIENT_EMAIL` | Yes | Firebase service account email |
| `FIREBASE_PRIVATE_KEY` | Yes | Firebase service account private key (`\n`-escaped) |
| `GEMINI_API_KEY` | Yes | Google Gemini API key |
| `QDRANT_URL` | Yes | Qdrant instance URL (e.g. `http://localhost:6333`) |
| `QDRANT_API_KEY` | No | Qdrant API key (required for cloud instances) |
| `REDIS_URL` | Yes | Redis connection URL (e.g. `redis://localhost:6379`) |
| `TWILIO_ACCOUNT_SID` | No | Twilio account SID (demo mode if absent) |
| `TWILIO_AUTH_TOKEN` | No | Twilio auth token |
| `TWILIO_WHATSAPP_FROM` | No | Twilio WhatsApp sender number (e.g. `+14155238886`) |
| `EXOTEL_SID` | No | Exotel account SID (demo mode if absent) |
| `EXOTEL_API_KEY` | No | Exotel API key |
| `EXOTEL_CALLER_ID` | No | Exotel caller ID |
| `GCS_BUCKET_NAME` | No | Google Cloud Storage bucket name |
