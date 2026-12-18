import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  generateTenantDek,
  unwrapTenantDek,
  rotateTenantDekWrapper,
  encryptField,
  decryptField,
  computeBlindIndex,
  verifyMetaWebhookSignature,
  computeMetaWebhookSignature,
  redactLogObject,
} from './crypto';

test('envelope AES-256-GCM round-trip encrypts and decrypts tenant field', () => {
  const kek = crypto.randomBytes(32);
  const tenantId = 'tenant_alpha';
  const wrapped = generateTenantDek(tenantId, kek, 1);
  const dek = unwrapTenantDek(tenantId, wrapped.dekEncrypted, kek);

  const secret = 'EAAG_super_secret_meta_token_12345';
  const enc = encryptField(secret, tenantId, dek, 'whatsapp_accounts', 'access_token_enc', 'wa_01');
  assert.notEqual(enc.ct, Buffer.from(secret).toString('base64'));
  const dec = decryptField(enc, tenantId, dek, 'whatsapp_accounts', 'access_token_enc', 'wa_01');
  assert.equal(dec, secret);
});

test('AAD binding rejects cross-tenant ciphertext replay', () => {
  const kek = crypto.randomBytes(32);
  const wrapped = generateTenantDek('tenant_a', kek, 1);
  const dek = unwrapTenantDek('tenant_a', wrapped.dekEncrypted, kek);
  const enc = encryptField('Confidential quote: $49,000', 'tenant_a', dek, 'messages', 'body_enc', 'msg_9');

  assert.throws(() => {
    decryptField(enc, 'tenant_b', dek, 'messages', 'body_enc', 'msg_9');
  });
  assert.throws(() => {
    decryptField(enc, 'tenant_a', dek, 'messages', 'body_enc', 'msg_DIFFERENT');
  });
});

test('KEK rotation re-wraps DEK seamlessly without changing plaintext access', () => {
  const oldKek = crypto.randomBytes(32);
  const newKek = crypto.randomBytes(32);
  const tenantId = 'tenant_rotate';
  const wrappedV1 = generateTenantDek(tenantId, oldKek, 1);
  const dekV1 = unwrapTenantDek(tenantId, wrappedV1.dekEncrypted, oldKek);
  const enc = encryptField('hello world', tenantId, dekV1, 'messages', 'body_enc', 'm1');

  const wrappedV2 = rotateTenantDekWrapper(tenantId, wrappedV1.dekEncrypted, oldKek, newKek, 2);
  assert.equal(wrappedV2.keyVersion, 2);
  const dekV2 = unwrapTenantDek(tenantId, wrappedV2.dekEncrypted, newKek);
  assert.equal(decryptField(enc, tenantId, dekV2, 'messages', 'body_enc', 'm1'), 'hello world');
  assert.throws(() => unwrapTenantDek(tenantId, wrappedV2.dekEncrypted, oldKek));
});

test('blind index is deterministic per tenant and distinct across tenants', () => {
  const key = crypto.randomBytes(32);
  const a1 = computeBlindIndex('+1 555 010 9999', 'tenant_a', key);
  const a2 = computeBlindIndex('+15550109999', 'tenant_a', key);
  const b1 = computeBlindIndex('+15550109999', 'tenant_b', key);
  assert.equal(a1, a2);
  assert.notEqual(a1, b1);
});

test('Meta webhook HMAC-SHA256 verification accepts authentic and rejects spoofed payloads', () => {
  const secret = 'meta_app_secret_test';
  const payload = Buffer.from(JSON.stringify({ object: 'whatsapp_business_account', entry: [] }));
  const validSig = computeMetaWebhookSignature(payload, secret);

  assert.equal(verifyMetaWebhookSignature(payload, validSig, secret), true);
  assert.equal(verifyMetaWebhookSignature(payload, 'sha256=' + '0'.repeat(64), secret), false);
  assert.equal(verifyMetaWebhookSignature(Buffer.from('{"tampered":true}'), validSig, secret), false);
  assert.equal(verifyMetaWebhookSignature(payload, undefined, secret), false);
});

test('log redactor strips sensitive customer content and credentials', () => {
  const cleaned = redactLogObject({
    event: 'wa.inbound',
    access_token: 'EAAG_SECRET',
    body: 'My bank PIN is 1234',
    nested: { phone: '+15551234567', ok: true },
  }) as Record<string, any>;

  assert.equal(cleaned.event, 'wa.inbound');
  assert.equal(cleaned.access_token, '[REDACTED]');
  assert.equal(cleaned.body, '[REDACTED]');
  assert.equal(cleaned.nested.phone, '[REDACTED]');
  assert.equal(cleaned.nested.ok, true);
});
