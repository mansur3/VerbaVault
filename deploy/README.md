# VerbaVault Production Deployment & Architecture Guide

This directory contains the reference production infrastructure blueprints for running **VerbaVault** outside the AI Studio runtime, pairing with the live Firebase Firestore + Auth application in the repository root.

> **Live Runtime vs. External Scale Blueprint:** The hosted app in this workspace runs on **Firebase Firestore & Firebase Authentication** with strict owner-only rules in `firestore.rules`. When scaling to dedicated relational infrastructure, use `postgres_schema_rls.sql`, `Dockerfile`, and `docker-compose.yml` here.

---

## 1. Security & Privacy Architecture

- **Multi-tenant isolation:**
  - Live runtime: Firestore owner-only subcollection rules (`request.auth.uid == tenantOwnerUid`).
  - Reference Postgres runtime: `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY` bound to `app_current_tenant()`.
- **Envelope encryption (AES-256-GCM):**
  - Each tenant receives a unique Data Encryption Key (DEK) wrapped by the server-side Master Key Encryption Key (`MASTER_KEK_BASE64`, or Cloud KMS / AWS KMS in production).
  - Additional Authenticated Data (AAD) binds every ciphertext to `vv:v1:<tenantId>:<table>:<column>:<rowId>` so ciphertexts cannot be replayed across tenants or columns.
  - Phone numbers use HMAC-SHA256 blind indexes for exact lookup without storing searchable plaintext.
- **Honest Zero-Knowledge Disclosure:**
  - VerbaVault provides strong encryption at rest and zero default platform-admin access to private messages, contacts, documents, or WhatsApp tokens.
  - VerbaVault is **not** end-to-end zero-knowledge against active LLM inference: message text and retrieved knowledge chunks are processed transiently in server memory and sent to the configured AI provider with `store: false` to minimize retention.
- **Break-Glass Support Access:**
  - Platform administrators see only metadata, billing state, quotas, and sanitized webhook health.
  - Viewing restricted diagnostic metadata requires an explicit tenant-approved `supportGrants` record with scope and expiration.
- **Immutable Audit Logs & Crypto-Shredding:**
  - `audit_logs` rejects `UPDATE` and `DELETE` via Firestore rules and the PostgreSQL `trg_audit_logs_immutable` trigger.
  - Tenant offboarding shreds the tenant DEK and cascades deletion of encrypted records.

---

## 2. API Endpoint Reference

| Method | Path | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Liveness and service readiness check |
| `GET` | `/api/webhooks/whatsapp` | Meta verify token | Official Meta webhook subscription handshake |
| `POST` | `/api/webhooks/whatsapp` | HMAC-SHA256 (`X-Hub-Signature-256`) | Raw-body verified inbound Meta WhatsApp webhook receiver |
| `POST` | `/api/whatsapp/verify-signature-test` | Bearer ID token | Interactive HMAC-SHA256 signature verification tester |
| `POST` | `/api/whatsapp/exchange-code` | Bearer ID token | Exchanges Meta Embedded Signup OAuth code for WABA credentials |
| `POST` | `/api/whatsapp/send` | Bearer ID token | Sends outbound message via official Meta Graph API |
| `POST` | `/api/crypto/encrypt` | Bearer ID token | Envelope-encrypts a payload under the caller's tenant AAD |
| `POST` | `/api/ai/respond` | Bearer ID token | Grounded RAG response generation (`store: false`, prompt-injection hardened) |
| `POST` | `/api/ai/embed` | Bearer ID token | Generates isolated vector embeddings for knowledge chunks |
| `POST` | `/api/ai/summarize` | Bearer ID token | Summarizes a single tenant conversation |
| `POST` | `/api/ai/extract-url` | Bearer ID token | SSRF-guarded URL fetch and text extraction (`redirect: 'error'`) |
| `POST` | `/api/billing/checkout` | Bearer ID token | Creates subscription checkout session (Stripe in production) |
| `GET` | `/api/stream` | Bearer ID token | Authenticated Server-Sent Events stream for real-time updates |

---

## 3. Disaster Recovery Plan

- **Backups:** Enable continuous Point-in-Time Recovery (PITR) on PostgreSQL (7–35 day WAL retention) and daily Firestore scheduled exports to a versioned, CMEK-encrypted bucket.
- **Targets:** RPO **≤ 5 minutes** (WAL archiving), RTO **≤ 30 minutes** (automated restore into standby region).
- **KMS Key Resilience:** Maintain dual-region KMS key replicas and quarterly restore drills. Never back up `MASTER_KEK_BASE64` inside the database backup bucket.
- **Crypto-Shredding Recovery Note:** Once a tenant executes account deletion and DEK destruction, encrypted backups belonging to that tenant are intentionally unrecoverable to comply with GDPR erasure.

---

## 4. Production Launch Checklist

- [ ] Complete **Meta Business Verification** and **Tech Provider App Review** for Embedded Signup (`whatsapp_business_management`, `whatsapp_business_messaging`).
- [ ] Verify WhatsApp Coexistence eligibility requirements (WhatsApp Business App `v2.24.17+`, 7+ days active history, echo handling for `smb_message_echo`).
- [ ] Provision production **KMS / Secret Manager** entries for `MASTER_KEK_BASE64`, `META_APP_ID`, `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN`, `GEMINI_API_KEY`, `STRIPE_SECRET_KEY`, and `STRIPE_WEBHOOK_SECRET`.
- [ ] Confirm TLS termination, strict `HSTS`, reverse-proxy rate limiting, and webhook endpoint allowlisting on port 443.
- [ ] Review and test `firestore.rules` against your production project before onboarding external customers.
- [ ] Enable automated dependency scanning, uptime alerting on `/api/health`, and webhook signature-failure anomaly alerts.
