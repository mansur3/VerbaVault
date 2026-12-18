export type PlanId = 'trial' | 'starter' | 'professional' | 'enterprise';
export type BillingCycle = 'monthly' | 'annual';
export type TenantStatus = 'active' | 'trialing' | 'past_due' | 'canceled' | 'suspended';

export interface PlanConfig {
  id: PlanId;
  name: string;
  audience: string;
  monthlyPriceUsd: number;
  annualPriceUsd: number;
  maxWaNumbers: number;
  maxMonthlyMessages: number;
  maxMonthlyTokens: number;
  maxKbSources: number;
  maxWorkflows: number;
  maxTeamMembers: number;
  features: string[];
}

export interface TenantDoc {
  id: string;
  ownerId: string;
  name: string;
  slug?: string;
  planId: PlanId;
  billingCycle: BillingCycle;
  status: TenantStatus;
  retentionDays: number;
  dekEncrypted?: string;
  dekKeyVersion: number;
  aiEnabled: boolean;
  monthlyMsgCount: number;
  monthlyTokenCount: number;
  waAccountsCount: number;
  kbSourcesCount: number;
  onboardingComplete: boolean;
  createdAt?: any;
  updatedAt?: any;
}

export interface WhatsAppAccountDoc {
  id: string;
  tenantId: string;
  displayPhoneNumber: string;
  verifiedName: string;
  wabaId: string;
  phoneNumberId: string;
  mode: 'cloud_api' | 'coexistence';
  status: 'connected' | 'pending_verification' | 'token_expiring' | 'disconnected';
  qualityRating: 'GREEN' | 'YELLOW' | 'RED' | 'UNKNOWN';
  accessTokenEnc?: string;
  webhookSubscribed: boolean;
  tokenExpiresAt?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface AiConfigDoc {
  tenantId: string;
  assistantName: string;
  businessIdentity: string;
  tone: 'formal' | 'professional' | 'friendly' | 'casual';
  responseLength: 'concise' | 'balanced' | 'detailed';
  preferredLanguage: string;
  provider: 'gemini' | 'openai_compatible';
  modelId: string;
  autoReplyEnabled: boolean;
  humanHandoverEnabled: boolean;
  responseDelayMs: number;
  workingHoursEnabled: boolean;
  workingHoursTimezone: string;
  workingHoursStart: number;
  workingHoursEnd: number;
  restrictedTopics: string[];
  customInstructions: string;
  welcomeMessage: string;
  awayMessage: string;
  fallbackResponse: string;
  updatedAt?: any;
}

export interface FaqEntryDoc {
  id: string;
  tenantId: string;
  question: string;
  answer: string;
  enabled: boolean;
}

export interface ContactDoc {
  id: string;
  tenantId: string;
  displayName: string;
  phoneMasked: string;
  blindIndex: string;
  optInStatus: 'opted_in' | 'pending' | 'opted_out';
  tags: string[];
  lastSeenAt: string;
  totalMessages: number;
}

export interface ConversationDoc {
  id: string;
  tenantId: string;
  contactId?: string;
  contactName: string;
  contactPhoneMasked?: string;
  waAccountId?: string;
  status: 'open' | 'pending' | 'resolved';
  aiMode: 'active' | 'paused';
  assignedTo?: string;
  labels: string[];
  intent?: string;
  urgency: 'low' | 'normal' | 'high';
  lastMessagePreview?: string;
  unreadCount: number;
  serviceWindowOpen: boolean;
  freeEntryPoint: boolean;
  summary?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface MessageDoc {
  id: string;
  tenantId: string;
  sender: 'customer' | 'ai' | 'human' | 'human_echo' | 'system';
  direction: 'inbound' | 'outbound';
  body: string;
  bodyEnc?: string;
  encrypted?: boolean;
  deliveryStatus: 'received' | 'queued' | 'sent' | 'delivered' | 'read' | 'failed';
  modelUsed?: string;
  tokensUsed?: number;
  createdAt?: any;
}

export interface InternalNoteDoc {
  id: string;
  tenantId: string;
  authorName: string;
  body: string;
  createdAtIso: string;
}

export interface KnowledgeSourceDoc {
  id: string;
  tenantId: string;
  title: string;
  sourceType: 'pdf' | 'docx' | 'txt' | 'csv' | 'image' | 'url' | 'faq';
  status: 'ready' | 'indexing' | 'error';
  chunkCount: number;
  sizeBytes: number;
  originUrl?: string;
  updatedAtIso: string;
}

export interface KnowledgeChunkDoc {
  id: string;
  tenantId: string;
  sourceId: string;
  sourceTitle: string;
  text: string;
  embedding?: number[];
}

export interface AutomationRuleDoc {
  id: string;
  tenantId: string;
  name: string;
  enabled: boolean;
  priority: number;
  triggerType: 'keyword' | 'intent' | 'outside_hours' | 'document_received' | 'new_message' | 'urgency';
  triggerValue: string;
  actionType: 'ai_reply' | 'send_template' | 'send_away' | 'handover_human' | 'apply_label' | 'trigger_webhook';
  actionPayload: string;
  executionCount: number;
}

export interface AutomationExecutionDoc {
  id: string;
  tenantId: string;
  ruleId: string;
  ruleName: string;
  status: 'success' | 'skipped' | 'failed';
  durationMs: number;
  detail: string;
  createdAtIso: string;
}

export interface IntegrationDoc {
  id: string;
  tenantId: string;
  name: string;
  category: 'google_workspace' | 'crm' | 'workflow' | 'webhook' | 'rest_api';
  status: 'connected' | 'available' | 'error';
  endpointMasked?: string;
  description: string;
}

export interface InvoiceDoc {
  id: string;
  tenantId: string;
  period: string;
  planId: PlanId;
  amountUsd: number;
  status: 'paid' | 'open' | 'past_due';
  issuedAtIso: string;
}

export interface UsageLedgerDoc {
  id: string;
  tenantId: string;
  metric: 'ai_tokens' | 'wa_service' | 'wa_marketing' | 'wa_utility' | 'kb_embed';
  quantity: number;
  estimatedCostUsd: number;
  modelId?: string;
  createdAtIso: string;
}

export interface WebhookEventDoc {
  id: string;
  tenantId: string;
  eventType: 'wa.inbound' | 'wa.status' | 'wa.smb_echo' | 'stripe.invoice';
  signatureValid: boolean;
  status: 'processed' | 'retrying' | 'dlq';
  attempts: number;
  latencyMs: number;
  errorCode?: string;
  createdAtIso: string;
}

export interface SupportGrantDoc {
  id: string;
  tenantId: string;
  adminUid: string;
  adminEmail?: string;
  conversationId?: string;
  ticketRef: string;
  reason: string;
  durationMinutes: number;
  status: 'pending' | 'approved' | 'rejected' | 'revoked' | 'expired';
  createdAt?: any;
  updatedAt?: any;
}

export interface AuditLogDoc {
  id: string;
  tenantId: string;
  actorUid: string;
  actorRole: string;
  action: string;
  resource: string;
  detail?: string;
  createdAt?: any;
}

export interface AnnouncementDoc {
  id: string;
  title: string;
  body: string;
  severity: 'info' | 'warning' | 'maintenance';
  createdAtIso: string;
}

export interface SupportTicketDoc {
  id: string;
  ownerId: string;
  tenantId: string;
  subject: string;
  description: string;
  status: 'open' | 'in_progress' | 'resolved';
  priority: 'normal' | 'high' | 'urgent';
  createdAtIso: string;
}

export interface AbuseSignalDoc {
  id: string;
  tenantId: string;
  signalType: 'rate_spike' | 'template_rejection' | 'signature_failures' | 'prompt_probe';
  severity: 'low' | 'medium' | 'high';
  summary: string;
  status: 'open' | 'investigating' | 'resolved';
  detectedAtIso: string;
}

export type DashboardModule =
  | 'overview'
  | 'connections'
  | 'ai-config'
  | 'conversations'
  | 'contacts'
  | 'knowledge-base'
  | 'automations'
  | 'analytics'
  | 'billing'
  | 'integrations'
  | 'security'
  | 'settings';
