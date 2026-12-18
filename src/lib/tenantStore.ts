import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  orderBy,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { handleFirestoreError, OperationType } from './firestore-errors';
import { makeSafeId } from './plans';
import type {
  TenantDoc,
  WhatsAppAccountDoc,
  AiConfigDoc,
  FaqEntryDoc,
  ContactDoc,
  ConversationDoc,
  MessageDoc,
  InternalNoteDoc,
  KnowledgeSourceDoc,
  KnowledgeChunkDoc,
  AutomationRuleDoc,
  AutomationExecutionDoc,
  IntegrationDoc,
  InvoiceDoc,
  UsageLedgerDoc,
  WebhookEventDoc,
  SupportGrantDoc,
  AuditLogDoc,
  PlanConfig,
  AnnouncementDoc,
  SupportTicketDoc,
  AbuseSignalDoc,
} from '../types';

export interface WorkspaceSnapshot {
  tenant: TenantDoc;
  waAccounts: WhatsAppAccountDoc[];
  aiConfig: AiConfigDoc;
  faqs: FaqEntryDoc[];
  contacts: ContactDoc[];
  conversations: ConversationDoc[];
  messagesByConv: Record<string, MessageDoc[]>;
  notesByConv: Record<string, InternalNoteDoc[]>;
  kbSources: KnowledgeSourceDoc[];
  kbChunks: KnowledgeChunkDoc[];
  automationRules: AutomationRuleDoc[];
  executions: AutomationExecutionDoc[];
  integrations: IntegrationDoc[];
  invoices: InvoiceDoc[];
  usageLedger: UsageLedgerDoc[];
  webhookEvents: WebhookEventDoc[];
  supportGrants: SupportGrantDoc[];
  auditLogs: AuditLogDoc[];
}

export function buildDefaultWorkspaceData(tenantId: string, ownerId: string, name: string): WorkspaceSnapshot {
  const nowIso = new Date().toISOString();
  const waId = 'wa_primary_01';
  const conv1 = 'conv_pricing_01';
  const conv2 = 'conv_urgent_02';
  const conv3 = 'conv_order_03';

  return {
    tenant: {
      id: tenantId,
      ownerId,
      name,
      slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'workspace',
      planId: 'professional',
      billingCycle: 'monthly',
      status: 'trialing',
      retentionDays: 180,
      dekKeyVersion: 1,
      aiEnabled: true,
      monthlyMsgCount: 1842,
      monthlyTokenCount: 1420800,
      waAccountsCount: 1,
      kbSourcesCount: 3,
      onboardingComplete: true,
    },
    waAccounts: [
      {
        id: waId,
        tenantId,
        displayPhoneNumber: '+1 (415) 555-0194',
        verifiedName: name,
        wabaId: '109283746519203',
        phoneNumberId: '283746591028374',
        mode: 'coexistence',
        status: 'connected',
        qualityRating: 'GREEN',
        webhookSubscribed: true,
        tokenExpiresAt: new Date(Date.now() + 52 * 86400_000).toISOString(),
      },
    ],
    aiConfig: {
      tenantId,
      assistantName: 'Aria',
      businessIdentity: `${name} customer support & sales assistant`,
      tone: 'professional',
      responseLength: 'concise',
      preferredLanguage: 'English',
      provider: 'gemini',
      modelId: 'gemini-helium',
      autoReplyEnabled: true,
      humanHandoverEnabled: true,
      responseDelayMs: 1200,
      workingHoursEnabled: true,
      workingHoursTimezone: 'America/Los_Angeles',
      workingHoursStart: 9,
      workingHoursEnd: 18,
      restrictedTopics: ['legal advice', 'medical diagnosis', 'card details'],
      customInstructions:
        'Always verify refund eligibility against the Return Policy document. When a customer asks for an invoice copy or custom enterprise pricing, label the conversation and escalate to a human specialist.',
      welcomeMessage: `Welcome to ${name}. I am Aria, your automated assistant. How can I help today?`,
      awayMessage: 'Thanks for reaching out. Our team is currently outside business hours (09:00–18:00 PT) and will respond first thing tomorrow.',
      fallbackResponse:
        'I want to make sure you receive an accurate answer. I have paused automation on this chat and notified our team to follow up shortly.',
    },
    faqs: [
      {
        id: 'faq_01',
        tenantId,
        question: 'What is your refund policy?',
        answer: 'Full refunds are available within 30 calendar days of purchase for unused annual plans and physical goods returned in original packaging.',
        enabled: true,
      },
      {
        id: 'faq_02',
        tenantId,
        question: 'Do you support WhatsApp Business App coexistence?',
        answer: 'Yes. Numbers running WhatsApp Business App v2.24.17+ can stay active on mobile while connecting to our Cloud API via Meta Embedded Signup.',
        enabled: true,
      },
      {
        id: 'faq_03',
        tenantId,
        question: 'What are your support hours?',
        answer: 'Live specialists are available Monday through Friday, 09:00 to 18:00 PT. Automated AI assistance handles inquiries 24/7.',
        enabled: true,
      },
    ],
    contacts: [
      {
        id: 'ct_01',
        tenantId,
        displayName: 'Marcus Lindholm',
        phoneMasked: '+46 70 •••• 812',
        blindIndex: 'bi_9f3a81e2c4b07d11',
        optInStatus: 'opted_in',
        tags: ['Enterprise Lead', 'EU Region'],
        lastSeenAt: nowIso,
        totalMessages: 14,
      },
      {
        id: 'ct_02',
        tenantId,
        displayName: 'Priya Nair',
        phoneMasked: '+91 98 •••• 409',
        blindIndex: 'bi_4c7e20b1a9d35f28',
        optInStatus: 'opted_in',
        tags: ['Priority Support'],
        lastSeenAt: nowIso,
        totalMessages: 9,
      },
      {
        id: 'ct_03',
        tenantId,
        displayName: 'Elena Alvarez',
        phoneMasked: '+34 61 •••• 220',
        blindIndex: 'bi_7a1d55e8f2c09a64',
        optInStatus: 'opted_in',
        tags: ['Returning Buyer'],
        lastSeenAt: nowIso,
        totalMessages: 6,
      },
    ],
    conversations: [
      {
        id: conv1,
        tenantId,
        contactId: 'ct_01',
        contactName: 'Marcus Lindholm',
        contactPhoneMasked: '+46 70 •••• 812',
        waAccountId: waId,
        status: 'open',
        aiMode: 'active',
        assignedTo: 'Unassigned (AI)',
        labels: ['Sales Inquiry', 'Pricing'],
        intent: 'pricing',
        urgency: 'normal',
        lastMessagePreview: 'Does Professional include 5 WhatsApp Business numbers and webhook exports?',
        unreadCount: 1,
        serviceWindowOpen: true,
        freeEntryPoint: false,
        summary: 'Prospective EU buyer verifying Professional tier WhatsApp number limits and webhook integration features.',
      },
      {
        id: conv2,
        tenantId,
        contactId: 'ct_02',
        contactName: 'Priya Nair',
        contactPhoneMasked: '+91 98 •••• 409',
        waAccountId: waId,
        status: 'pending',
        aiMode: 'paused',
        assignedTo: 'Owner',
        labels: ['Human Escalation', 'Urgent'],
        intent: 'human_request',
        urgency: 'high',
        lastMessagePreview: 'Need a human agent to review our custom DPA addendum before launch.',
        unreadCount: 2,
        serviceWindowOpen: true,
        freeEntryPoint: true,
        summary: 'Customer requested human legal/DPA review. AI auto-paused and routed to workspace owner.',
      },
      {
        id: conv3,
        tenantId,
        contactId: 'ct_03',
        contactName: 'Elena Alvarez',
        contactPhoneMasked: '+34 61 •••• 220',
        waAccountId: waId,
        status: 'resolved',
        aiMode: 'active',
        assignedTo: 'Aria (AI)',
        labels: ['Resolved', 'Refund Policy'],
        intent: 'support',
        urgency: 'low',
        lastMessagePreview: 'Perfect, thank you for confirming the 30-day window!',
        unreadCount: 0,
        serviceWindowOpen: true,
        freeEntryPoint: false,
        summary: 'Customer asked about refund eligibility; resolved automatically from Return Policy KB.',
      },
    ],
    messagesByConv: {
      [conv1]: [
        {
          id: 'm_101',
          tenantId,
          sender: 'customer',
          direction: 'inbound',
          body: 'Hi! We are evaluating plans for our Stockholm team. Does Professional include 5 WhatsApp Business numbers and webhook exports?',
          deliveryStatus: 'received',
          encrypted: true,
        },
        {
          id: 'm_102',
          tenantId,
          sender: 'ai',
          direction: 'outbound',
          body: 'Yes! The Professional plan ($149/mo or $119/mo billed annually) includes up to 5 official WhatsApp Business numbers, 15,000 automated replies per month, 100 isolated knowledge base sources, and outbound webhook automations. Would you like a link to compare Enterprise SLA terms?',
          deliveryStatus: 'read',
          encrypted: true,
          modelUsed: 'gemini-helium',
          tokensUsed: 184,
        },
      ],
      [conv2]: [
        {
          id: 'm_201',
          tenantId,
          sender: 'customer',
          direction: 'inbound',
          body: 'Need a human agent to review our custom DPA addendum before launch.',
          deliveryStatus: 'received',
          encrypted: true,
        },
        {
          id: 'm_202',
          tenantId,
          sender: 'system',
          direction: 'outbound',
          body: 'Automation paused automatically: Human escalation rule triggered.',
          deliveryStatus: 'delivered',
          encrypted: true,
        },
      ],
      [conv3]: [
        {
          id: 'm_301',
          tenantId,
          sender: 'customer',
          direction: 'inbound',
          body: 'What is your refund window on annual plans?',
          deliveryStatus: 'received',
          encrypted: true,
        },
        {
          id: 'm_302',
          tenantId,
          sender: 'ai',
          direction: 'outbound',
          body: 'Full refunds are available within 30 calendar days of purchase for unused annual plans. Let me know if you need help initiating one.',
          deliveryStatus: 'read',
          encrypted: true,
          modelUsed: 'gemini-helium',
          tokensUsed: 112,
        },
        {
          id: 'm_303',
          tenantId,
          sender: 'customer',
          direction: 'inbound',
          body: 'Perfect, thank you for confirming the 30-day window!',
          deliveryStatus: 'received',
          encrypted: true,
        },
      ],
    },
    notesByConv: {
      [conv2]: [
        {
          id: 'note_01',
          tenantId,
          authorName: 'Workspace Owner',
          body: 'Requested legal to send standard EU SCC + DPA PDF by 15:00 CET.',
          createdAtIso: nowIso,
        },
      ],
    },
    kbSources: [
      {
        id: 'kb_01',
        tenantId,
        title: 'Product Pricing & Tier Limits 2026',
        sourceType: 'pdf',
        status: 'ready',
        chunkCount: 2,
        sizeBytes: 48200,
        updatedAtIso: nowIso,
      },
      {
        id: 'kb_02',
        tenantId,
        title: 'Return, Refund & SLA Policy',
        sourceType: 'txt',
        status: 'ready',
        chunkCount: 2,
        sizeBytes: 19400,
        updatedAtIso: nowIso,
      },
      {
        id: 'kb_03',
        tenantId,
        title: 'WhatsApp Coexistence Onboarding Guide',
        sourceType: 'url',
        status: 'ready',
        chunkCount: 1,
        sizeBytes: 24800,
        originUrl: 'https://business.whatsapp.com/products/business-platform',
        updatedAtIso: nowIso,
      },
    ],
    kbChunks: [
      {
        id: 'chk_01',
        tenantId,
        sourceId: 'kb_01',
        sourceTitle: 'Product Pricing & Tier Limits 2026',
        text: 'Starter costs $49/month ($39 annual) with 1 WhatsApp number, 2,500 replies, and 15 KB sources. Professional costs $149/month ($119 annual) with up to 5 WhatsApp Business numbers, 15,000 automated replies, 100 KB sources, and outbound webhooks.',
      },
      {
        id: 'chk_02',
        tenantId,
        sourceId: 'kb_01',
        sourceTitle: 'Product Pricing & Tier Limits 2026',
        text: 'Enterprise starts at $499/month ($399 annual) with 25+ WhatsApp numbers, 100,000+ replies, dedicated KMS key rotation, priority onboarding, and audited break-glass support governance.',
      },
      {
        id: 'chk_03',
        tenantId,
        sourceId: 'kb_02',
        sourceTitle: 'Return, Refund & SLA Policy',
        text: 'Customers receive a full 30-day refund window on unused annual plans and physical items returned in original packaging. Standard support hours are Monday to Friday 09:00 to 18:00 PT.',
      },
      {
        id: 'chk_04',
        tenantId,
        sourceId: 'kb_02',
        sourceTitle: 'Return, Refund & SLA Policy',
        text: 'All conversations are encrypted at rest using AES-256-GCM envelope encryption with per-tenant Data Encryption Keys. Platform administrators cannot browse customer message contents without an approved time-limited break-glass grant.',
      },
      {
        id: 'chk_05',
        tenantId,
        sourceId: 'kb_03',
        sourceTitle: 'WhatsApp Coexistence Onboarding Guide',
        text: 'Meta Coexistence requires WhatsApp Business App v2.24.17+ and 7 days of active history. Disappearing messages, view-once media, live location, and new native broadcast lists are disabled on mobile. Group chats stay mobile-only. Throughput caps around 20 messages/second.',
      },
    ],
    automationRules: [
      {
        id: 'rule_01',
        tenantId,
        name: 'Escalate Human Requests',
        enabled: true,
        priority: 1,
        triggerType: 'keyword',
        triggerValue: 'human, agent, manager, dpa, legal',
        actionType: 'handover_human',
        actionPayload: 'Connecting you with a specialist on our team right now.',
        executionCount: 42,
      },
      {
        id: 'rule_02',
        tenantId,
        name: 'Tag Pricing Inquiries',
        enabled: true,
        priority: 2,
        triggerType: 'keyword',
        triggerValue: 'price, pricing, plan, cost, enterprise',
        actionType: 'apply_label',
        actionPayload: 'Sales Inquiry',
        executionCount: 318,
      },
      {
        id: 'rule_03',
        tenantId,
        name: 'After-Hours Away Message',
        enabled: true,
        priority: 3,
        triggerType: 'outside_hours',
        triggerValue: '',
        actionType: 'send_away',
        actionPayload: 'Our team is offline (09:00–18:00 PT). We have logged your message for priority morning follow-up.',
        executionCount: 127,
      },
    ],
    executions: [
      {
        id: 'ex_01',
        tenantId,
        ruleId: 'rule_01',
        ruleName: 'Escalate Human Requests',
        status: 'success',
        durationMs: 14,
        detail: 'Paused AI on conversation conv_urgent_02 and flagged Owner.',
        createdAtIso: nowIso,
      },
      {
        id: 'ex_02',
        tenantId,
        ruleId: 'rule_02',
        ruleName: 'Tag Pricing Inquiries',
        status: 'success',
        durationMs: 8,
        detail: 'Applied label "Sales Inquiry" before AI response.',
        createdAtIso: nowIso,
      },
    ],
    integrations: [
      {
        id: 'int_gmail',
        tenantId,
        name: 'Gmail Escalation Alerts',
        category: 'google_workspace',
        status: 'available',
        description: 'Send email notifications to team leads when AI escalates an urgent thread.',
      },
      {
        id: 'int_cal',
        tenantId,
        name: 'Google Calendar Booking',
        category: 'google_workspace',
        status: 'available',
        description: 'Allow your AI assistant to propose available consultation slots.',
      },
      {
        id: 'int_n8n',
        tenantId,
        name: 'n8n Workflow Connector',
        category: 'workflow',
        status: 'connected',
        endpointMasked: 'https://hooks.••••.internal/wa-events',
        description: 'Stream signed JSON events to self-hosted or cloud n8n automations.',
      },
      {
        id: 'int_crm',
        tenantId,
        name: 'HubSpot / CRM Sync',
        category: 'crm',
        status: 'available',
        description: 'Mirror qualified WhatsApp contacts and labels to your sales pipeline.',
      },
      {
        id: 'int_webhook',
        tenantId,
        name: 'Custom Outbound Webhook',
        category: 'webhook',
        status: 'connected',
        endpointMasked: 'https://api.customer••••.com/webhook',
        description: 'Receive HMAC-signed real-time handover and resolution callbacks.',
      },
      {
        id: 'int_rest',
        tenantId,
        name: 'External REST APIs',
        category: 'rest_api',
        status: 'available',
        description: 'Query live order status or inventory endpoints securely during chats.',
      },
    ],
    invoices: [
      {
        id: 'inv_2026_12',
        tenantId,
        period: 'Dec 2026',
        planId: 'professional',
        amountUsd: 149,
        status: 'open',
        issuedAtIso: '2026-12-01T00:00:00Z',
      },
      {
        id: 'inv_2026_11',
        tenantId,
        period: 'Nov 2026',
        planId: 'professional',
        amountUsd: 149,
        status: 'paid',
        issuedAtIso: '2026-11-01T00:00:00Z',
      },
    ],
    usageLedger: [
      { id: 'ul_01', tenantId, metric: 'wa_service', quantity: 1000, estimatedCostUsd: 0, createdAtIso: nowIso },
      { id: 'ul_02', tenantId, metric: 'wa_service', quantity: 842, estimatedCostUsd: 3.37, createdAtIso: nowIso },
      { id: 'ul_03', tenantId, metric: 'ai_tokens', quantity: 1420800, estimatedCostUsd: 0.42, modelId: 'gemini-helium', createdAtIso: nowIso },
      { id: 'ul_04', tenantId, metric: 'wa_utility', quantity: 190, estimatedCostUsd: 0.76, createdAtIso: nowIso },
    ],
    webhookEvents: [
      { id: 'wh_01', tenantId, eventType: 'wa.inbound', signatureValid: true, status: 'processed', attempts: 1, latencyMs: 112, createdAtIso: nowIso },
      { id: 'wh_02', tenantId, eventType: 'wa.smb_echo', signatureValid: true, status: 'processed', attempts: 1, latencyMs: 84, createdAtIso: nowIso },
      { id: 'wh_03', tenantId, eventType: 'wa.status', signatureValid: true, status: 'processed', attempts: 1, latencyMs: 63, createdAtIso: nowIso },
    ],
    supportGrants: [
      {
        id: 'sg_01',
        tenantId,
        adminUid: 'platform_ops',
        adminEmail: 'ops@verbavault.example',
        conversationId: conv2,
        ticketRef: 'VV-4821',
        reason: 'Customer requested webhook delivery trace for delayed escalation receipt.',
        durationMinutes: 120,
        status: 'pending',
      },
    ],
    auditLogs: [
      {
        id: 'log_01',
        tenantId,
        actorUid: ownerId,
        actorRole: 'owner',
        action: 'crypto.dek.initialized',
        resource: `tenants/${tenantId}`,
        detail: 'Initialized AES-256-GCM envelope key version 1.',
      },
      {
        id: 'log_02',
        tenantId,
        actorUid: ownerId,
        actorRole: 'owner',
        action: 'whatsapp.webhook.verified',
        resource: 'whatsappAccounts/wa_primary_01',
        detail: 'HMAC-SHA256 webhook signature verified cleanly.',
      },
    ],
  };
}

export async function ensureUserWorkspace(uid: string, email: string, displayName: string): Promise<WorkspaceSnapshot> {
  const tenantId = `tn_${uid.slice(0, 20).replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const tenantRef = doc(db, 'tenants', tenantId);
  try {
    const snap = await getDoc(tenantRef);
    if (!snap.exists()) {
      const seed = buildDefaultWorkspaceData(tenantId, uid, displayName ? `${displayName}'s Workspace` : 'My Workspace');
      const batch = writeBatch(db);
      batch.set(doc(db, 'users', uid, 'private', 'profile'), {
        uid,
        email,
        displayName: displayName || email.split('@')[0],
        tenantId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(tenantRef, {
        ...seed.tenant,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'tenants', tenantId, 'aiConfig', 'settings'), {
        ...seed.aiConfig,
        updatedAt: serverTimestamp(),
      });
      for (const wa of seed.waAccounts) {
        batch.set(doc(db, 'tenants', tenantId, 'whatsappAccounts', wa.id), {
          ...wa,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const faq of seed.faqs) {
        batch.set(doc(db, 'tenants', tenantId, 'faqs', faq.id), faq);
      }
      for (const c of seed.contacts) {
        batch.set(doc(db, 'tenants', tenantId, 'contacts', c.id), c);
      }
      for (const conv of seed.conversations) {
        batch.set(doc(db, 'tenants', tenantId, 'conversations', conv.id), {
          ...conv,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        for (const msg of seed.messagesByConv[conv.id] ?? []) {
          batch.set(doc(db, 'tenants', tenantId, 'conversations', conv.id, 'messages', msg.id), {
            ...msg,
            createdAt: serverTimestamp(),
          });
        }
        for (const note of seed.notesByConv[conv.id] ?? []) {
          batch.set(doc(db, 'tenants', tenantId, 'conversations', conv.id, 'notes', note.id), note);
        }
      }
      for (const src of seed.kbSources) {
        batch.set(doc(db, 'tenants', tenantId, 'knowledgeSources', src.id), src);
      }
      for (const chk of seed.kbChunks) {
        batch.set(doc(db, 'tenants', tenantId, 'knowledgeChunks', chk.id), chk);
      }
      for (const rule of seed.automationRules) {
        batch.set(doc(db, 'tenants', tenantId, 'automationRules', rule.id), rule);
      }
      for (const ex of seed.executions) {
        batch.set(doc(db, 'tenants', tenantId, 'automationExecutions', ex.id), ex);
      }
      for (const intg of seed.integrations) {
        batch.set(doc(db, 'tenants', tenantId, 'integrations', intg.id), intg);
      }
      for (const inv of seed.invoices) {
        batch.set(doc(db, 'tenants', tenantId, 'invoices', inv.id), inv);
      }
      for (const ul of seed.usageLedger) {
        batch.set(doc(db, 'tenants', tenantId, 'usageLedger', ul.id), ul);
      }
      for (const wh of seed.webhookEvents) {
        batch.set(doc(db, 'tenants', tenantId, 'webhookEvents', wh.id), wh);
      }
      for (const log of seed.auditLogs) {
        batch.set(doc(db, 'tenants', tenantId, 'auditLogs', log.id), {
          ...log,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
      return seed;
    }

    const tenantData = { ...(snap.data() as TenantDoc), id: snap.id };
    const [
      waSnap,
      aiSnap,
      faqSnap,
      ctSnap,
      convSnap,
      kbSrcSnap,
      kbChkSnap,
      ruleSnap,
      exSnap,
      intSnap,
      invSnap,
      ulSnap,
      whSnap,
      sgSnap,
      logSnap,
    ] = await Promise.all([
      getDocs(query(collection(db, 'tenants', tenantId, 'whatsappAccounts'), where('tenantId', '==', tenantId), limit(20))),
      getDoc(doc(db, 'tenants', tenantId, 'aiConfig', 'settings')),
      getDocs(query(collection(db, 'tenants', tenantId, 'faqs'), where('tenantId', '==', tenantId), limit(40))),
      getDocs(query(collection(db, 'tenants', tenantId, 'contacts'), where('tenantId', '==', tenantId), limit(100))),
      getDocs(query(collection(db, 'tenants', tenantId, 'conversations'), where('tenantId', '==', tenantId), limit(50))),
      getDocs(query(collection(db, 'tenants', tenantId, 'knowledgeSources'), where('tenantId', '==', tenantId), limit(50))),
      getDocs(query(collection(db, 'tenants', tenantId, 'knowledgeChunks'), where('tenantId', '==', tenantId), limit(150))),
      getDocs(query(collection(db, 'tenants', tenantId, 'automationRules'), where('tenantId', '==', tenantId), limit(50))),
      getDocs(query(collection(db, 'tenants', tenantId, 'automationExecutions'), where('tenantId', '==', tenantId), limit(50))),
      getDocs(query(collection(db, 'tenants', tenantId, 'integrations'), where('tenantId', '==', tenantId), limit(30))),
      getDocs(query(collection(db, 'tenants', tenantId, 'invoices'), where('tenantId', '==', tenantId), limit(30))),
      getDocs(query(collection(db, 'tenants', tenantId, 'usageLedger'), where('tenantId', '==', tenantId), limit(100))),
      getDocs(query(collection(db, 'tenants', tenantId, 'webhookEvents'), where('tenantId', '==', tenantId), limit(50))),
      getDocs(query(collection(db, 'tenants', tenantId, 'supportGrants'), where('tenantId', '==', tenantId), limit(30))),
      getDocs(query(collection(db, 'tenants', tenantId, 'auditLogs'), where('tenantId', '==', tenantId), limit(60))),
    ]);

    const conversations = convSnap.docs.map((d) => ({ ...(d.data() as ConversationDoc), id: d.id }));
    const messagesByConv: Record<string, MessageDoc[]> = {};
    const notesByConv: Record<string, InternalNoteDoc[]> = {};

    await Promise.all(
      conversations.map(async (conv) => {
        const [mSnap, nSnap] = await Promise.all([
          getDocs(
            query(
              collection(db, 'tenants', tenantId, 'conversations', conv.id, 'messages'),
              where('tenantId', '==', tenantId),
              orderBy('createdAt', 'asc'),
              limit(80)
            )
          ),
          getDocs(
            query(
              collection(db, 'tenants', tenantId, 'conversations', conv.id, 'notes'),
              where('tenantId', '==', tenantId),
              limit(30)
            )
          ),
        ]);
        messagesByConv[conv.id] = mSnap.docs.map((d) => ({ ...(d.data() as MessageDoc), id: d.id }));
        notesByConv[conv.id] = nSnap.docs.map((d) => ({ ...(d.data() as InternalNoteDoc), id: d.id }));
      })
    );

    const defaults = buildDefaultWorkspaceData(tenantId, uid, tenantData.name);

    return {
      tenant: tenantData,
      waAccounts: waSnap.docs.map((d) => ({ ...(d.data() as WhatsAppAccountDoc), id: d.id })),
      aiConfig: aiSnap.exists() ? (aiSnap.data() as AiConfigDoc) : defaults.aiConfig,
      faqs: faqSnap.docs.map((d) => ({ ...(d.data() as FaqEntryDoc), id: d.id })),
      contacts: ctSnap.docs.map((d) => ({ ...(d.data() as ContactDoc), id: d.id })),
      conversations,
      messagesByConv,
      notesByConv,
      kbSources: kbSrcSnap.docs.map((d) => ({ ...(d.data() as KnowledgeSourceDoc), id: d.id })),
      kbChunks: kbChkSnap.docs.map((d) => ({ ...(d.data() as KnowledgeChunkDoc), id: d.id })),
      automationRules: ruleSnap.docs.map((d) => ({ ...(d.data() as AutomationRuleDoc), id: d.id })),
      executions: exSnap.docs.map((d) => ({ ...(d.data() as AutomationExecutionDoc), id: d.id })),
      integrations: intSnap.docs.map((d) => ({ ...(d.data() as IntegrationDoc), id: d.id })),
      invoices: invSnap.docs.map((d) => ({ ...(d.data() as InvoiceDoc), id: d.id })),
      usageLedger: ulSnap.docs.map((d) => ({ ...(d.data() as UsageLedgerDoc), id: d.id })),
      webhookEvents: whSnap.docs.map((d) => ({ ...(d.data() as WebhookEventDoc), id: d.id })),
      supportGrants: sgSnap.docs.map((d) => ({ ...(d.data() as SupportGrantDoc), id: d.id })),
      auditLogs: logSnap.docs.map((d) => ({ ...(d.data() as AuditLogDoc), id: d.id })),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `tenants/${tenantId}`);
  }
}

export async function appendAuditLog(
  tenantId: string,
  actorUid: string,
  actorRole: string,
  action: string,
  resource: string,
  detail: string
): Promise<AuditLogDoc> {
  const id = makeSafeId('log');
  const docData: AuditLogDoc = {
    id,
    tenantId,
    actorUid,
    actorRole,
    action,
    resource,
    detail: detail.slice(0, 400),
  };
  try {
    await setDoc(doc(db, 'tenants', tenantId, 'auditLogs', id), {
      ...docData,
      createdAt: serverTimestamp(),
    });
    return docData;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `tenants/${tenantId}/auditLogs/${id}`);
  }
}

export async function saveTenantFields(tenantId: string, fields: Partial<TenantDoc>): Promise<void> {
  try {
    await updateDoc(doc(db, 'tenants', tenantId), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tenants/${tenantId}`);
  }
}

export async function saveAiConfigDoc(tenantId: string, config: AiConfigDoc): Promise<void> {
  try {
    await setDoc(doc(db, 'tenants', tenantId, 'aiConfig', 'settings'), {
      ...config,
      tenantId,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tenants/${tenantId}/aiConfig/settings`);
  }
}

export async function saveContactLead(lead: {
  name: string;
  email: string;
  company: string;
  message: string;
}): Promise<void> {
  const id = makeSafeId('lead');
  try {
    await setDoc(doc(db, 'contactLeads', id), {
      ...lead,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `contactLeads/${id}`);
  }
}

export async function fetchAdminSnapshot(): Promise<{
  tenants: TenantDoc[];
  plans: PlanConfig[];
  announcements: AnnouncementDoc[];
  tickets: SupportTicketDoc[];
  abuseSignals: AbuseSignalDoc[];
}> {
  try {
    const [tSnap, pSnap, aSnap, tkSnap, abSnap] = await Promise.all([
      getDocs(query(collection(db, 'tenants'), limit(100))),
      getDocs(query(collection(db, 'plans'), limit(20))),
      getDocs(query(collection(db, 'announcements'), limit(30))),
      getDocs(query(collection(db, 'supportTickets'), limit(50))),
      getDocs(query(collection(db, 'abuseSignals'), limit(50))),
    ]);
    return {
      tenants: tSnap.docs.map((d) => ({ ...(d.data() as TenantDoc), id: d.id })),
      plans: pSnap.docs.map((d) => d.data() as PlanConfig),
      announcements: aSnap.docs.map((d) => ({ ...(d.data() as AnnouncementDoc), id: d.id })),
      tickets: tkSnap.docs.map((d) => ({ ...(d.data() as SupportTicketDoc), id: d.id })),
      abuseSignals: abSnap.docs.map((d) => ({ ...(d.data() as AbuseSignalDoc), id: d.id })),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin/snapshot');
  }
}

export { collection, doc, setDoc, updateDoc, deleteDoc, serverTimestamp };
