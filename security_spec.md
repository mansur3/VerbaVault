# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Core Data Invariants
1. **Strict Tenant Isolation**: Every customer record lives beneath `/tenants/{tenantId}/...` where `tenants/{tenantId}.ownerId == request.auth.uid`. Cross-tenant reads and writes MUST return `PERMISSION_DENIED`.
2. **Privacy-Bounded Platform Admin**: Verified platform admin (`mansurdewan26@gmail.com` with `email_verified == true`) may read `/tenants/{tenantId}` metadata, `/invoices`, `/usageLedger`, `/webhookEvents`, `/supportTickets`, `/abuseSignals`, and `/plans`, but MUST be denied access to `whatsappAccounts`, `aiConfig`, `faqs`, `contacts`, `knowledgeSources`, `knowledgeChunks`, `automationRules`, `notes`, `conversations`, and `messages`.
3. **Immutable Audit Trail**: `/auditLogs/{logId}` documents are append-only. Both `update` and `delete` MUST be rejected for all callers including admins.
4. **No Self-Assigned Privileges**: Users cannot write to `/plans`, `/announcements`, `/abuseSignals`, or grant themselves admin privileges.
5. **Strict Payload & Path Hygiene**: Document IDs must match `^[a-zA-Z0-9_\-]+$` and stay `<= 128` characters. All strings and arrays enforce explicit `.size()` ceilings. Timestamps must equal `request.time`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Cross-Tenant Read**: Tenant B (`uid_b`) attempts `get(/tenants/tenant_a/conversations/c1)`. Expected: `PERMISSION_DENIED`.
2. **Admin Conversation Snooping**: Platform Admin attempts `get(/tenants/tenant_a/conversations/c1/messages/m1)` without tenant-approved grant. Expected: `PERMISSION_DENIED`.
3. **Email Spoofing**: Caller with `email: "mansurdewan26@gmail.com"` and `email_verified: false` attempts `write(/plans/starter)`. Expected: `PERMISSION_DENIED`.
4. **Shadow Field Injection (Create)**: Tenant A creates a tenant doc with extra undocumented key `isPlatformAdmin: true`. Expected: `PERMISSION_DENIED`.
5. **Identity Spoofing**: Tenant A attempts to create `/tenants/tenant_fake` with `ownerId: "uid_b"`. Expected: `PERMISSION_DENIED`.
6. **Immutable Field Tampering**: Tenant A updates `/tenants/tenant_a` changing `ownerId` or `createdAt`. Expected: `PERMISSION_DENIED`.
7. **Audit Log Erasure**: Platform Admin or Tenant Owner calls `delete(/tenants/tenant_a/auditLogs/log1)`. Expected: `PERMISSION_DENIED`.
8. **Self-Approve Support Grant**: Platform Admin attempts `update(/tenants/tenant_a/supportGrants/g1)` setting `status: "approved"`. Expected: `PERMISSION_DENIED`.
9. **Path Variable Poisoning**: Attacker creates doc at `/tenants/tenant_a/contacts/<1500-char-junk-string>`. Expected: `PERMISSION_DENIED`.
10. **Value Poisoning**: Attacker sends `body` of 50,000 characters in `/tenants/tenant_a/conversations/c1/messages/m2`. Expected: `PERMISSION_DENIED`.
11. **Timestamp Forgery**: Attacker sets `createdAt: Timestamp(1999, 1, 1)` instead of server timestamp. Expected: `PERMISSION_DENIED`.
12. **Blanket List Scraping**: Signed-in non-owner queries `list(/tenants)` without ownership scoping. Expected: `PERMISSION_DENIED`.
