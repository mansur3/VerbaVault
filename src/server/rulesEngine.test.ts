import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAutomationRules, type AutomationRule } from './rulesEngine';

const sampleRules: AutomationRule[] = [
  {
    id: 'r1',
    name: 'Human Escalation',
    enabled: true,
    priority: 1,
    triggerType: 'keyword',
    triggerValue: 'human, agent, speak to manager',
    actionType: 'handover_human',
    actionPayload: 'Connecting you with a specialist now.',
  },
  {
    id: 'r2',
    name: 'Pricing Tag',
    enabled: true,
    priority: 2,
    triggerType: 'keyword',
    triggerValue: 'price, pricing, cost',
    actionType: 'apply_label',
    actionPayload: 'Sales Inquiry',
  },
  {
    id: 'r3',
    name: 'After Hours Away',
    enabled: true,
    priority: 3,
    triggerType: 'outside_hours',
    triggerValue: '',
    actionType: 'send_away',
    actionPayload: 'We are closed right now and will reply at 9 AM.',
  },
];

test('restricted topic immediately pauses AI and flags human review', () => {
  const out = evaluateAutomationRules(
    sampleRules,
    {
      messageText: 'Can you give me legal advice on my contract?',
      intent: 'general',
      urgency: 'normal',
      isFirstMessage: false,
      hasDocument: false,
      isWithinBusinessHours: true,
      aiGlobalEnabled: true,
      conversationAiPaused: false,
      restrictedTopics: ['legal advice', 'medical diagnosis'],
    },
    {}
  );
  assert.equal(out.shouldPauseAi, true);
  assert.equal(out.overrideMode, 'restricted_refusal');
  assert.ok(out.labelsToApply.includes('Restricted Review'));
});

test('human handover rule pauses AI and supersedes lower priority rules', () => {
  const out = evaluateAutomationRules(
    sampleRules,
    {
      messageText: 'I want to speak to a human about pricing',
      intent: 'human_request',
      urgency: 'normal',
      isFirstMessage: false,
      hasDocument: false,
      isWithinBusinessHours: true,
      aiGlobalEnabled: true,
      conversationAiPaused: false,
      restrictedTopics: [],
    },
    {}
  );
  assert.equal(out.shouldPauseAi, true);
  assert.equal(out.overrideMode, 'human_handover');
});

test('after-hours message sends away response and keeps pricing label', () => {
  const out = evaluateAutomationRules(
    sampleRules,
    {
      messageText: 'What is your pricing?',
      intent: 'pricing',
      urgency: 'low',
      isFirstMessage: false,
      hasDocument: false,
      isWithinBusinessHours: false,
      aiGlobalEnabled: true,
      conversationAiPaused: false,
      restrictedTopics: [],
    },
    {}
  );
  assert.equal(out.overrideMode, 'away_message');
  assert.ok(out.labelsToApply.includes('Sales Inquiry'));
});

test('paused conversation suppresses all automated replies', () => {
  const out = evaluateAutomationRules(
    sampleRules,
    {
      messageText: 'hello human pricing',
      intent: 'pricing',
      urgency: 'high',
      isFirstMessage: true,
      hasDocument: false,
      isWithinBusinessHours: false,
      aiGlobalEnabled: true,
      conversationAiPaused: true,
      restrictedTopics: [],
    },
    { welcomeMessage: 'Hi!' }
  );
  assert.equal(out.overrideMode, 'none');
  assert.equal(out.matchedRules.length, 0);
});
