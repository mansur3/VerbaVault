import type { PlanConfig, PlanId } from '../types';

export const PLATFORM_ADMIN_EMAIL = 'mansurdewan26@gmail.com';

export const HERO_IMAGE = '/src/assets/images/hero_verbavault_architecture_1797626227128.jpg';
export const SECURITY_IMAGE = '/src/assets/images/security_enclave_visual_1797626227445.jpg';
export const OWNER_AVATAR = '/src/assets/images/avatar_owner_portrait_1797626228050.jpg';
export const CUSTOMER_AVATAR = '/src/assets/images/avatar_customer_portrait_1797626228393.jpg';

export const DEFAULT_PLANS: PlanConfig[] = [
  {
    id: 'trial',
    name: 'Free Trial',
    audience: 'For evaluating workflows',
    monthlyPriceUsd: 0,
    annualPriceUsd: 0,
    maxWaNumbers: 1,
    maxMonthlyMessages: 250,
    maxMonthlyTokens: 250000,
    maxKbSources: 3,
    maxWorkflows: 3,
    maxTeamMembers: 1,
    features: [
      '1 official WhatsApp Cloud API number',
      '250 AI-assisted replies / month',
      '3 isolated knowledge base sources',
      'AES-256-GCM field encryption & audit trail',
      'Standard human handover & away rules',
    ],
  },
  {
    id: 'starter',
    name: 'Starter',
    audience: 'For solo founders & local shops',
    monthlyPriceUsd: 49,
    annualPriceUsd: 39,
    maxWaNumbers: 1,
    maxMonthlyMessages: 2500,
    maxMonthlyTokens: 2000000,
    maxKbSources: 15,
    maxWorkflows: 10,
    maxTeamMembers: 3,
    features: [
      '1 official WhatsApp number (Cloud API or Coexistence)',
      '2,500 automated replies / month',
      '15 RAG knowledge sources + URL ingestion',
      'Gemini Helium low-latency engine',
      'CSV/JSON authorized conversation exports',
    ],
  },
  {
    id: 'professional',
    name: 'Professional',
    audience: 'For growing support & sales teams',
    monthlyPriceUsd: 149,
    annualPriceUsd: 119,
    maxWaNumbers: 5,
    maxMonthlyMessages: 15000,
    maxMonthlyTokens: 12000000,
    maxKbSources: 100,
    maxWorkflows: 50,
    maxTeamMembers: 12,
    features: [
      'Up to 5 WhatsApp Business numbers',
      '15,000 automated replies / month',
      '100 isolated RAG documents + vector search',
      'Visual automation engine & outbound webhooks',
      'Full analytics, internal notes & SLA tracking',
    ],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    audience: 'For regulated multi-region orgs',
    monthlyPriceUsd: 499,
    annualPriceUsd: 399,
    maxWaNumbers: 25,
    maxMonthlyMessages: 100000,
    maxMonthlyTokens: 80000000,
    maxKbSources: 500,
    maxWorkflows: 250,
    maxTeamMembers: 100,
    features: [
      '25+ WhatsApp Business numbers & dedicated throughput',
      '100,000+ automated replies with metered scaling',
      'Dedicated tenant KMS key rotation controls',
      'Audited break-glass support governance',
      'Custom REST, CRM & n8n workflow connectors',
    ],
  },
];

// Reference Meta Cloud API per-message category estimates (post-October 2026 policy)
export const META_CATEGORY_RATES = [
  { category: 'Service (First 1,000 / mo)', rateUsd: 0, note: 'Free per business phone number monthly' },
  { category: 'Service (Above 1,000 / mo)', rateUsd: 0.004, note: 'Estimated blended global average' },
  { category: 'Utility Template', rateUsd: 0.004, note: 'Order updates, receipts, alerts (billable in-window)' },
  { category: 'Authentication Template', rateUsd: 0.0045, note: 'OTPs and identity checks' },
  { category: 'Marketing Template', rateUsd: 0.025, note: 'Promotions, launches, opt-in re-engagement' },
  { category: '72-Hr Free Entry Point', rateUsd: 0, note: 'Chats initiated via Click-to-WhatsApp Ads' },
];

export const MODEL_OPTIONS = [
  {
    id: 'gemini-helium',
    label: 'Gemini Helium (Recommended)',
    provider: 'gemini' as const,
    latency: 'Fast · Balanced reasoning',
    tier: 'All plans',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite',
    provider: 'gemini' as const,
    latency: 'Ultra-low latency · Lowest cost',
    tier: 'All plans',
  },
  {
    id: 'openai-compatible-prod',
    label: 'OpenAI-Compatible (External Prod)',
    provider: 'openai_compatible' as const,
    latency: 'Configured via server secret',
    tier: 'Professional & Enterprise',
  },
];

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('en-US').format(n);
}

export function formatCurrency(n: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: n < 1 && n > 0 ? 4 : 0,
  }).format(n);
}

export function maskPhone(raw: string): string {
  const digits = raw.replace(/[^\d+]/g, '');
  if (digits.length < 6) return '••••';
  return `${digits.slice(0, 4)} •••• ${digits.slice(-3)}`;
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}
