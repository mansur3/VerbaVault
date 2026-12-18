import { useState, type FormEvent } from 'react';
import { Plus, Trash2, Play, ArrowRight } from 'lucide-react';
import { makeSafeId } from '../lib/plans';
import { evaluateAutomationRules } from '../server/rulesEngine';
import type { AutomationExecutionDoc, AutomationRuleDoc } from '../types';

interface AutomationsViewProps {
  tenantId: string;
  rules: AutomationRuleDoc[];
  executions: AutomationExecutionDoc[];
  restrictedTopics: string[];
  onAddRule: (rule: AutomationRuleDoc) => Promise<void>;
  onToggleRule: (ruleId: string, enabled: boolean) => Promise<void>;
  onDeleteRule: (ruleId: string) => Promise<void>;
}

export function AutomationsView({
  tenantId,
  rules,
  executions,
  restrictedTopics,
  onAddRule,
  onToggleRule,
  onDeleteRule,
}: AutomationsViewProps) {
  const [name, setName] = useState('');
  const [triggerType, setTriggerType] = useState<AutomationRuleDoc['triggerType']>('keyword');
  const [triggerValue, setTriggerValue] = useState('');
  const [actionType, setActionType] = useState<AutomationRuleDoc['actionType']>('apply_label');
  const [actionPayload, setActionPayload] = useState('');

  // Simulator
  const [simMsg, setSimMsg] = useState('What is the pricing for enterprise?');
  const [simBusinessHours, setSimBusinessHours] = useState(true);
  const [simResult, setSimResult] = useState<ReturnType<typeof evaluateAutomationRules> | null>(null);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await onAddRule({
      id: makeSafeId('rule'),
      tenantId,
      name: name.trim(),
      enabled: true,
      priority: rules.length + 1,
      triggerType,
      triggerValue: triggerValue.trim(),
      actionType,
      actionPayload: actionPayload.trim(),
      executionCount: 0,
    });
    setName('');
    setTriggerValue('');
    setActionPayload('');
  };

  const runSimulation = () => {
    const out = evaluateAutomationRules(
      rules,
      {
        messageText: simMsg,
        intent: simMsg.toLowerCase().includes('price') ? 'pricing' : 'general',
        urgency: simMsg.toLowerCase().includes('urgent') ? 'high' : 'normal',
        isFirstMessage: false,
        hasDocument: simMsg.toLowerCase().includes('pdf'),
        isWithinBusinessHours: simBusinessHours,
        aiGlobalEnabled: true,
        conversationAiPaused: false,
        restrictedTopics,
      },
      { awayMessage: 'We are currently offline and will reply soon.' }
    );
    setSimResult(out);
  };

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
        <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">Automation Rules</h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Priority-ordered triggers controlling AI replies, away notices, labels, human escalation, and external webhooks.
        </p>
      </div>

      {/* Rule Cards */}
      <div className="space-y-3">
        {[...rules].sort((a, b) => a.priority - b.priority).map((r) => (
          <div
            key={r.id}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-slate-400">#{r.priority}</span>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{r.name}</h2>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <span className="font-mono bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                  IF {r.triggerType}{r.triggerValue ? `: "${r.triggerValue}"` : ''}
                </span>
                <ArrowRight className="h-3 w-3 text-slate-400" />
                <span className="font-mono bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 px-2 py-0.5 rounded">
                  THEN {r.actionType}{r.actionPayload ? `: ${r.actionPayload.slice(0, 48)}` : ''}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <span className="text-xs font-mono text-slate-500 tabular-nums">{r.executionCount} runs</span>
              <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={r.enabled}
                  onChange={(e) => onToggleRule(r.id, e.target.checked)}
                  className="accent-teal-700"
                />
                <span>{r.enabled ? 'On' : 'Off'}</span>
              </label>
              <button
                type="button"
                aria-label={`Delete rule ${r.name}`}
                onClick={() => onDeleteRule(r.id)}
                className="p-1 text-slate-400 hover:text-red-500"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleCreate}
          className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
        >
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Create New Automation Rule</h2>
          <input
            type="text"
            required
            placeholder="Rule name (e.g., VIP Order Alert)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
          />
          <div className="grid sm:grid-cols-2 gap-3">
            <select
              value={triggerType}
              onChange={(e) => setTriggerType(e.target.value as AutomationRuleDoc['triggerType'])}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="keyword">Keyword match</option>
              <option value="intent">Detected intent</option>
              <option value="outside_hours">Outside working hours</option>
              <option value="document_received">Document received</option>
              <option value="urgency">High urgency</option>
              <option value="new_message">Any new message</option>
            </select>
            <input
              type="text"
              placeholder="Trigger value (comma-separated)"
              value={triggerValue}
              onChange={(e) => setTriggerValue(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <select
              value={actionType}
              onChange={(e) => setActionType(e.target.value as AutomationRuleDoc['actionType'])}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="apply_label">Apply Label</option>
              <option value="handover_human">Escalate & Pause AI</option>
              <option value="send_away">Send Away Message</option>
              <option value="trigger_webhook">Trigger n8n / Webhook</option>
              <option value="send_template">Send Approved Template</option>
            </select>
            <input
              type="text"
              placeholder="Action payload / label / URL"
              value={actionPayload}
              onChange={(e) => setActionPayload(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium"
          >
            <Plus className="h-4 w-4" />
            <span>Add Rule</span>
          </button>
        </form>

        <div className="lg:col-span-6 space-y-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Rule Engine Simulator</h2>
            <input
              type="text"
              value={simMsg}
              onChange={(e) => setSimMsg(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={simBusinessHours}
                  onChange={(e) => setSimBusinessHours(e.target.checked)}
                  className="accent-teal-700"
                />
                <span>Inside business hours</span>
              </label>
              <button
                type="button"
                onClick={runSimulation}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Simulate</span>
              </button>
            </div>
            {simResult && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 font-mono text-xs space-y-1">
                <p>overrideMode: {simResult.overrideMode}</p>
                <p>shouldPauseAi: {String(simResult.shouldPauseAi)} · escalate: {String(simResult.shouldEscalateHuman)}</p>
                <p>matchedRules: {simResult.matchedRules.map((m) => m.name).join(', ') || 'none'}</p>
                <p>labels: {simResult.labelsToApply.join(', ') || 'none'}</p>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">Recent Execution History</h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {executions.map((ex) => (
                <div key={ex.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">{ex.ruleName}</p>
                    <p className="text-slate-500 dark:text-slate-400">{ex.detail}</p>
                  </div>
                  <span className="font-mono text-slate-500 tabular-nums shrink-0">
                    {ex.status} · {ex.durationMs}ms
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
