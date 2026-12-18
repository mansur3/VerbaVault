import { authFetch } from './firebase';
import type { FaqEntryDoc, KnowledgeChunkDoc, AiConfigDoc } from '../types';

export interface AiReplyResponse {
  reply: string;
  intent: string;
  urgency: 'low' | 'normal' | 'high';
  shouldEscalate: boolean;
  escalationReason?: string;
  modelUsed: string;
  provider: string;
  tokensIn: number;
  tokensOut: number;
  estimatedCostUsd: number;
  matchedChunks: Array<{ id: string; sourceTitle: string; score: number; preview: string }>;
  latencyMs: number;
}

export async function generateAiReply(params: {
  tenantId: string;
  messageText: string;
  history: Array<{ sender: string; body: string }>;
  aiConfig: Partial<AiConfigDoc>;
  faqs: FaqEntryDoc[];
  chunks: KnowledgeChunkDoc[];
}): Promise<AiReplyResponse> {
  const res = await authFetch('/api/ai/respond', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'AI generation failed.' }));
    throw new Error(err.error || 'AI generation failed.');
  }
  return res.json();
}

export async function embedTexts(texts: string[]): Promise<{ embeddings: number[][]; model: string }> {
  const res = await authFetch('/api/ai/embed', {
    method: 'POST',
    body: JSON.stringify({ texts }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Embedding generation failed.' }));
    throw new Error(err.error || 'Embedding generation failed.');
  }
  return res.json();
}

export async function summarizeConversation(messages: Array<{ sender: string; body: string }>): Promise<string> {
  const res = await authFetch('/api/ai/summarize', {
    method: 'POST',
    body: JSON.stringify({ messages }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Summarization failed.' }));
    throw new Error(err.error || 'Summarization failed.');
  }
  const data = await res.json();
  return data.summary;
}

export async function extractUrlForKb(url: string): Promise<{ title: string; text: string; url: string }> {
  const res = await authFetch('/api/ai/extract-url', {
    method: 'POST',
    body: JSON.stringify({ url }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'URL extraction failed.' }));
    throw new Error(err.error || 'URL extraction failed.');
  }
  return res.json();
}

export async function encryptFieldOnServer(params: {
  plaintext: string;
  table: string;
  column: string;
  rowId: string;
  dekEncrypted?: string;
}): Promise<{ payload: string; dekEncrypted: string; keyVersion: number }> {
  const res = await authFetch('/api/crypto/encrypt', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Encryption failed.' }));
    throw new Error(err.error || 'Encryption failed.');
  }
  return res.json();
}

export async function verifyWebhookSignatureTest(params: {
  payload: string;
  signatureHeader: string;
  useValidSecret: boolean;
}): Promise<{ valid: boolean; algorithm: string; timingSafe: boolean; sampleSignature?: string }> {
  const res = await authFetch('/api/whatsapp/verify-signature-test', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Signature verification failed.' }));
    throw new Error(err.error || 'Signature verification failed.');
  }
  return res.json();
}

export async function exchangeMetaEmbeddedSignupCode(params: {
  code: string;
  wabaId: string;
  phoneNumberId: string;
  mode: 'cloud_api' | 'coexistence';
}): Promise<{
  connected: boolean;
  configured: boolean;
  message: string;
  encryptedToken?: string;
  displayName?: string;
  expiresAt?: string;
}> {
  const res = await authFetch('/api/whatsapp/exchange-code', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Meta OAuth exchange failed.' }));
    throw new Error(err.error || 'Meta OAuth exchange failed.');
  }
  return res.json();
}

export async function sendWhatsAppMessage(params: {
  phoneNumberId: string;
  to: string;
  text: string;
  category: 'service' | 'utility' | 'marketing' | 'authentication';
}): Promise<{ sent: boolean; configured: boolean; messageId?: string; note: string }> {
  const res = await authFetch('/api/whatsapp/send', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'WhatsApp dispatch failed.' }));
    throw new Error(err.error || 'WhatsApp dispatch failed.');
  }
  return res.json();
}

export async function createBillingCheckout(params: {
  planId: string;
  billingCycle: 'monthly' | 'annual';
}): Promise<{ checkoutUrl?: string; configured: boolean; message: string }> {
  const res = await authFetch('/api/billing/checkout', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Billing checkout failed.' }));
    throw new Error(err.error || 'Billing checkout failed.');
  }
  return res.json();
}
