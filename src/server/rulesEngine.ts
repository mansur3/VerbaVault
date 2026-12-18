export interface WorkingHoursConfig {
  timezone: string;
  enabled: boolean;
  startHour: number; // 0-23
  endHour: number; // 1-24
  days: number[]; // 0=Sun..6=Sat
}

export interface AutomationRule {
  id: string;
  name: string;
  enabled: boolean;
  priority: number;
  triggerType: 'keyword' | 'intent' | 'outside_hours' | 'document_received' | 'new_message' | 'urgency';
  triggerValue: string;
  actionType: 'ai_reply' | 'send_template' | 'send_away' | 'handover_human' | 'apply_label' | 'trigger_webhook';
  actionPayload: string;
}

export interface RuleEvaluationContext {
  messageText: string;
  intent: string;
  urgency: 'low' | 'normal' | 'high';
  isFirstMessage: boolean;
  hasDocument: boolean;
  isWithinBusinessHours: boolean;
  aiGlobalEnabled: boolean;
  conversationAiPaused: boolean;
  restrictedTopics: string[];
}

export interface RuleEvaluationResult {
  shouldPauseAi: boolean;
  shouldEscalateHuman: boolean;
  matchedRules: AutomationRule[];
  labelsToApply: string[];
  webhooksToNotify: string[];
  overrideMode: 'none' | 'away_message' | 'welcome_message' | 'human_handover' | 'restricted_refusal' | 'template_reply';
  overridePayload?: string;
}

export function isWithinWorkingHours(config: WorkingHoursConfig, now = new Date()): boolean {
  if (!config.enabled) return true;
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: config.timezone || 'UTC',
      weekday: 'short',
      hour: 'numeric',
      hour12: false,
    });
    const parts = formatter.formatToParts(now);
    const weekdayStr = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
    const hourStr = parts.find((p) => p.type === 'hour')?.value ?? '12';
    const dayMap: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };
    const dayNum = dayMap[weekdayStr] ?? 1;
    const hour = Number(hourStr) === 24 ? 0 : Number(hourStr);
    if (!config.days.includes(dayNum)) return false;
    return hour >= config.startHour && hour < config.endHour;
  } catch {
    return true;
  }
}

export function evaluateAutomationRules(
  rules: AutomationRule[],
  ctx: RuleEvaluationContext,
  options: { welcomeMessage?: string; awayMessage?: string }
): RuleEvaluationResult {
  const result: RuleEvaluationResult = {
    shouldPauseAi: false,
    shouldEscalateHuman: false,
    matchedRules: [],
    labelsToApply: [],
    webhooksToNotify: [],
    overrideMode: 'none',
  };

  const lowerMsg = ctx.messageText.toLowerCase();

  // Check explicit restricted topics first (safety precedence)
  const hitRestricted = ctx.restrictedTopics.find(
    (topic) => topic.trim().length > 1 && lowerMsg.includes(topic.trim().toLowerCase())
  );
  if (hitRestricted) {
    result.shouldPauseAi = true;
    result.shouldEscalateHuman = true;
    result.overrideMode = 'restricted_refusal';
    result.labelsToApply.push('Restricted Review');
    return result;
  }

  // If human already paused AI on this thread or global AI switch is off, do not auto-reply
  if (!ctx.aiGlobalEnabled || ctx.conversationAiPaused) {
    return result;
  }

  // Sort active rules by ascending priority number (1 = highest)
  const sorted = [...rules]
    .filter((r) => r.enabled)
    .sort((a, b) => a.priority - b.priority);

  for (const rule of sorted) {
    const val = rule.triggerValue.trim().toLowerCase();
    let matched = false;

    switch (rule.triggerType) {
      case 'keyword':
        matched = val.split(',').some((kw) => kw.trim().length > 0 && lowerMsg.includes(kw.trim()));
        break;
      case 'intent':
        matched = ctx.intent.toLowerCase() === val;
        break;
      case 'outside_hours':
        matched = !ctx.isWithinBusinessHours;
        break;
      case 'document_received':
        matched = ctx.hasDocument;
        break;
      case 'urgency':
        matched = ctx.urgency === 'high';
        break;
      case 'new_message':
        matched = true;
        break;
    }

    if (!matched) continue;
    result.matchedRules.push(rule);

    if (rule.actionType === 'apply_label' && rule.actionPayload.trim()) {
      result.labelsToApply.push(rule.actionPayload.trim());
    } else if (rule.actionType === 'trigger_webhook' && rule.actionPayload.trim()) {
      result.webhooksToNotify.push(rule.actionPayload.trim());
    } else if (rule.actionType === 'handover_human') {
      result.shouldPauseAi = true;
      result.shouldEscalateHuman = true;
      result.overrideMode = 'human_handover';
      result.overridePayload = rule.actionPayload;
      break;
    } else if (rule.actionType === 'send_away' && result.overrideMode === 'none') {
      result.overrideMode = 'away_message';
      result.overridePayload = rule.actionPayload || options.awayMessage;
    } else if (rule.actionType === 'send_template' && result.overrideMode === 'none') {
      result.overrideMode = 'template_reply';
      result.overridePayload = rule.actionPayload;
    }
  }

  // Fallback away/welcome checks if no rule overrode
  if (result.overrideMode === 'none' && !ctx.isWithinBusinessHours && options.awayMessage) {
    result.overrideMode = 'away_message';
    result.overridePayload = options.awayMessage;
  } else if (result.overrideMode === 'none' && ctx.isFirstMessage && options.welcomeMessage) {
    result.overrideMode = 'welcome_message';
    result.overridePayload = options.welcomeMessage;
  }

  return result;
}
