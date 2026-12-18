import crypto from 'node:crypto';

export interface EncryptedPayload {
  v: number; // key version
  alg: 'AES-256-GCM';
  iv: string; // base64 12 bytes
  tag: string; // base64 16 bytes
  ct: string; // base64 ciphertext
}

export interface WrappedDek {
  dekEncrypted: string; // JSON-serialized EncryptedPayload encrypted with Master KEK
  keyVersion: number;
}

const DEFAULT_KEY_VERSION = 1;
const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const DEK_BYTES = 32;

// Ephemeral fallback key when MASTER_KEK_BASE64 is absent in local preview.
// In production, delegate directly to Cloud KMS / AWS KMS / HashiCorp Vault.
let cachedEphemeralKek: Buffer | null = null;

function getMasterKek(): Buffer {
  const envKek = process.env['MASTER_KEK_BASE64']?.trim();
  if (envKek) {
    const buf = Buffer.from(envKek, 'base64');
    if (buf.length !== 32) {
      throw new Error('MASTER_KEK_BASE64 must decode to exactly 32 bytes (256 bits).');
    }
    return buf;
  }
  if (!cachedEphemeralKek) {
    cachedEphemeralKek = crypto.randomBytes(32);
  }
  return cachedEphemeralKek;
}

export function buildAad(tenantId: string, table: string, column: string, rowId: string): Buffer {
  return Buffer.from(`vv:v1:${tenantId}:${table}:${column}:${rowId}`, 'utf8');
}

function aesGcmEncryptRaw(plaintext: Buffer, key: Buffer, aad: Buffer, keyVersion: number): EncryptedPayload {
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  cipher.setAAD(aad);
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    v: keyVersion,
    alg: 'AES-256-GCM',
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ct: encrypted.toString('base64'),
  };
}

function aesGcmDecryptRaw(payload: EncryptedPayload, key: Buffer, aad: Buffer): Buffer {
  if (payload.alg !== 'AES-256-GCM') {
    throw new Error(`Unsupported cipher algorithm: ${payload.alg}`);
  }
  const iv = Buffer.from(payload.iv, 'base64');
  const tag = Buffer.from(payload.tag, 'base64');
  const ct = Buffer.from(payload.ct, 'base64');
  if (iv.length !== IV_BYTES || tag.length !== 16) {
    throw new Error('Malformed ciphertext envelope parameters.');
  }
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAAD(aad);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]);
}

export function generateTenantDek(tenantId: string, kekOverride?: Buffer, keyVersion = DEFAULT_KEY_VERSION): WrappedDek {
  const dek = crypto.randomBytes(DEK_BYTES);
  const kek = kekOverride ?? getMasterKek();
  const aad = buildAad(tenantId, 'tenants', 'dek_encrypted', tenantId);
  const wrapped = aesGcmEncryptRaw(dek, kek, aad, keyVersion);
  // Zeroize raw key buffer
  dek.fill(0);
  return {
    dekEncrypted: JSON.stringify(wrapped),
    keyVersion,
  };
}

export function unwrapTenantDek(tenantId: string, dekEncrypted: string, kekOverride?: Buffer): Buffer {
  const payload = JSON.parse(dekEncrypted) as EncryptedPayload;
  const kek = kekOverride ?? getMasterKek();
  const aad = buildAad(tenantId, 'tenants', 'dek_encrypted', tenantId);
  return aesGcmDecryptRaw(payload, kek, aad);
}

export function rotateTenantDekWrapper(
  tenantId: string,
  dekEncrypted: string,
  oldKek: Buffer,
  newKek: Buffer,
  newKeyVersion: number
): WrappedDek {
  const rawDek = unwrapTenantDek(tenantId, dekEncrypted, oldKek);
  try {
    const aad = buildAad(tenantId, 'tenants', 'dek_encrypted', tenantId);
    const rewrapped = aesGcmEncryptRaw(rawDek, newKek, aad, newKeyVersion);
    return {
      dekEncrypted: JSON.stringify(rewrapped),
      keyVersion: newKeyVersion,
    };
  } finally {
    rawDek.fill(0);
  }
}

export function encryptField(
  plaintext: string,
  tenantId: string,
  dek: Buffer,
  table: string,
  column: string,
  rowId: string,
  keyVersion = DEFAULT_KEY_VERSION
): EncryptedPayload {
  const aad = buildAad(tenantId, table, column, rowId);
  return aesGcmEncryptRaw(Buffer.from(plaintext, 'utf8'), dek, aad, keyVersion);
}

export function decryptField(
  payload: EncryptedPayload,
  tenantId: string,
  dek: Buffer,
  table: string,
  column: string,
  rowId: string
): string {
  const aad = buildAad(tenantId, table, column, rowId);
  return aesGcmDecryptRaw(payload, dek, aad).toString('utf8');
}

/**
 * Deterministic tenant-scoped HMAC-SHA256 blind index for exact lookups (e.g., phone hash)
 * without exposing raw PII in database indexes.
 */
export function computeBlindIndex(value: string, tenantId: string, tenantKey: Buffer): string {
  const normalized = value.replace(/\s+/g, '').toLowerCase();
  const subkey = crypto.createHmac('sha256', tenantKey).update(`blind-index:${tenantId}`).digest();
  return crypto.createHmac('sha256', subkey).update(normalized).digest('hex');
}

/**
 * Constant-time HMAC-SHA256 verifier for Meta WhatsApp webhooks (`X-Hub-Signature-256`).
 */
export function verifyMetaWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  appSecret: string
): boolean {
  if (!signatureHeader || !appSecret || !signatureHeader.startsWith('sha256=')) {
    return false;
  }
  const providedHex = signatureHeader.slice('sha256='.length).trim();
  if (!/^[a-fA-F0-9]{64}$/.test(providedHex)) {
    return false;
  }
  const expectedHex = crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
  const providedBuf = Buffer.from(providedHex, 'hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

export function computeMetaWebhookSignature(rawBody: Buffer, appSecret: string): string {
  return `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
}

export function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

const REDACTED_KEYS = new Set([
  'authorization',
  'token',
  'accesstoken',
  'access_token',
  'apikey',
  'api_key',
  'secret',
  'password',
  'body',
  'message',
  'plaintext',
  'phone',
  'email',
  'prompt',
  'reply',
  'dek',
]);

/**
 * Structured logger scrubber that strips customer messages, PII, and credentials before output.
 */
export function redactLogObject(input: unknown, depth = 0): unknown {
  if (depth > 5 || input === null || input === undefined) {
    return input;
  }
  if (typeof input === 'string') {
    if (input.length > 240) {
      return `${input.slice(0, 48)}...[REDACTED_LEN_${input.length}]`;
    }
    return input;
  }
  if (Array.isArray(input)) {
    return input.map((item) => redactLogObject(item, depth + 1));
  }
  if (typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (REDACTED_KEYS.has(k.toLowerCase())) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactLogObject(v, depth + 1);
      }
    }
    return out;
  }
  return input;
}
