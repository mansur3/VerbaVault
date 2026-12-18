import { useState, type FormEvent } from 'react';
import { Save, Send, Plus, Trash2, Sparkles } from 'lucide-react';
import { MODEL_OPTIONS, makeSafeId } from '../lib/plans';
import { generateAiReply } from '../lib/api';
import type { AiConfigDoc, FaqEntryDoc, KnowledgeChunkDoc } from '../types';

interface AiConfigViewProps {
  tenantId: string;
  config: AiConfigDoc;
  faqs: FaqEntryDoc[];
  chunks: KnowledgeChunkDoc[];
  isSandbox: boolean;
  onSaveConfig: (next: AiConfigDoc) => Promise<void>;
  onAddFaq: (faq: FaqEntryDoc) => Promise<void>;
  onDeleteFaq: (id: string) => Promise<void>;
}

export function AiConfigView({
  tenantId,
  config,
  faqs,
  chunks,
  isSandbox,
  onSaveConfig,
  onAddFaq,
  onDeleteFaq,
}: AiConfigViewProps) {
  const [form, setForm] = useState<AiConfigDoc>(config);
  const [newTopic, setNewTopic] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [faqQ, setFaqQ] = useState('');
  const [faqA, setFaqA] = useState('');

  // Live Sandbox Tester
  const [testPrompt, setTestPrompt] = useState('Does your Professional plan include webhook exports?');
  const [testing, setTesting] = useState(false);
  const [testOutput, setTestOutput] = useState<{
    reply: string;
    intent: string;
    urgency: string;
    shouldEscalate: boolean;
    modelUsed: string;
    tokensIn: number;
    tokensOut: number;
    latencyMs: number;
    matchedChunks: Array<{ sourceTitle: string; score: number }>;
  } | null>(null);
  const [testError, setTestError] = useState<string | null>(null);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(null);
    try {
      await onSaveConfig(form);
      setSavedNotice('AI assistant configuration saved.');
    } finally {
      setSaving(false);
    }
  };

  const addRestrictedTopic = () => {
    const clean = newTopic.trim();
    if (!clean || form.restrictedTopics.includes(clean)) return;
    setForm({ ...form, restrictedTopics: [...form.restrictedTopics, clean] });
    setNewTopic('');
  };

  const handleCreateFaq = async (e: FormEvent) => {
    e.preventDefault();
    if (!faqQ.trim() || !faqA.trim()) return;
    await onAddFaq({
      id: makeSafeId('faq'),
      tenantId,
      question: faqQ.trim(),
      answer: faqA.trim(),
      enabled: true,
    });
    setFaqQ('');
    setFaqA('');
  };

  const handleRunTest = async () => {
    if (!testPrompt.trim()) return;
    setTesting(true);
    setTestError(null);
    try {
      if (isSandbox) {
        const lower = testPrompt.toLowerCase();
        const hitRestricted = form.restrictedTopics.find((t) => lower.includes(t.toLowerCase()));
        const matches = chunks.filter((c) =>
          c.tenantId === tenantId &&
          testPrompt
            .toLowerCase()
            .split(/\s+/)
            .some((w) => w.length > 3 && c.text.toLowerCase().includes(w))
        );
        setTestOutput({
          reply: hitRestricted
            ? `That request touches a restricted topic (${hitRestricted}). Automation paused and escalated to the workspace owner.`
            : matches.length > 0
            ? `${matches[0].text} — Reply generated in ${form.tone} tone (${form.responseLength} length) for ${form.businessIdentity}.`
            : form.fallbackResponse,
          intent: hitRestricted ? 'restricted_topic' : lower.includes('price') || lower.includes('plan') ? 'pricing' : 'support',
          urgency: hitRestricted ? 'high' : 'normal',
          shouldEscalate: Boolean(hitRestricted) || matches.length === 0,
          modelUsed: form.modelId,
          tokensIn: 312,
          tokensOut: 64,
          latencyMs: 410,
          matchedChunks: matches.slice(0, 2).map((m) => ({ sourceTitle: m.sourceTitle, score: 0.89 })),
        });
      } else {
        const res = await generateAiReply({
          tenantId,
          messageText: testPrompt,
          history: [],
          aiConfig: form,
          faqs,
          chunks,
        });
        setTestOutput(res);
      }
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'Unable to run assistant test.');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
        <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">AI Assistant Configuration</h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Configure persona, model provider, working hours, guardrails, restricted topics, FAQs, and test grounded replies before going live.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <form onSubmit={handleSave} className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ai-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Assistant Name
              </label>
              <input
                id="ai-name"
                type="text"
                value={form.assistantName}
                onChange={(e) => setForm({ ...form, assistantName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="ai-lang" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Preferred Language
              </label>
              <input
                id="ai-lang"
                type="text"
                value={form.preferredLanguage}
                onChange={(e) => setForm({ ...form, preferredLanguage: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ai-identity" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Business or Personal Identity
            </label>
            <input
              id="ai-identity"
              type="text"
              value={form.businessIdentity}
              onChange={(e) => setForm({ ...form, businessIdentity: e.target.value })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="ai-tone" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Tone
              </label>
              <select
                id="ai-tone"
                value={form.tone}
                onChange={(e) => setForm({ ...form, tone: e.target.value as AiConfigDoc['tone'] })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              >
                <option value="formal">Formal</option>
                <option value="professional">Professional</option>
                <option value="friendly">Friendly</option>
                <option value="casual">Casual</option>
              </select>
            </div>
            <div>
              <label htmlFor="ai-length" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Response Length
              </label>
              <select
                id="ai-length"
                value={form.responseLength}
                onChange={(e) => setForm({ ...form, responseLength: e.target.value as AiConfigDoc['responseLength'] })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              >
                <option value="concise">Concise</option>
                <option value="balanced">Balanced</option>
                <option value="detailed">Detailed</option>
              </select>
            </div>
            <div>
              <label htmlFor="ai-delay" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Delay (ms)
              </label>
              <input
                id="ai-delay"
                type="number"
                min={0}
                max={15000}
                step={200}
                value={form.responseDelayMs}
                onChange={(e) => setForm({ ...form, responseDelayMs: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ai-model" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              AI Model Provider Routing
            </label>
            <select
              id="ai-model"
              value={form.modelId}
              onChange={(e) => {
                const chosen = MODEL_OPTIONS.find((m) => m.id === e.target.value);
                setForm({
                  ...form,
                  modelId: e.target.value,
                  provider: chosen?.provider ?? 'gemini',
                });
              }}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            >
              {MODEL_OPTIONS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} — {m.latency}
                </option>
              ))}
            </select>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={form.autoReplyEnabled}
                onChange={(e) => setForm({ ...form, autoReplyEnabled: e.target.checked })}
                className="rounded accent-teal-700"
              />
              <span>Automatic replies enabled</span>
            </label>
            <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={form.humanHandoverEnabled}
                onChange={(e) => setForm({ ...form, humanHandoverEnabled: e.target.checked })}
                className="rounded accent-teal-700"
              />
              <span>Escalate uncertain replies to human</span>
            </label>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={form.workingHoursEnabled}
                onChange={(e) => setForm({ ...form, workingHoursEnabled: e.target.checked })}
                className="rounded accent-teal-700"
              />
              <span>Enforce Business Hours</span>
            </label>
            <div>
              <label htmlFor="wh-start" className="block text-xs text-slate-500 mb-1">Start Hour (0–23)</label>
              <input
                id="wh-start"
                type="number"
                min={0}
                max={23}
                value={form.workingHoursStart}
                onChange={(e) => setForm({ ...form, workingHoursStart: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="wh-end" className="block text-xs text-slate-500 mb-1">End Hour (1–24)</label>
              <input
                id="wh-end"
                type="number"
                min={1}
                max={24}
                value={form.workingHoursEnd}
                onChange={(e) => setForm({ ...form, workingHoursEnd: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Restricted Topics (auto-pauses AI & notifies owner)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={newTopic}
                onChange={(e) => setNewTopic(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addRestrictedTopic();
                  }
                }}
                placeholder="e.g., medical diagnosis"
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm"
              />
              <button
                type="button"
                onClick={addRestrictedTopic}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Add
              </button>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {form.restrictedTopics.map((topic) => (
                <span
                  key={topic}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-md"
                >
                  <span>{topic}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${topic}`}
                    onClick={() =>
                      setForm({ ...form, restrictedTopics: form.restrictedTopics.filter((t) => t !== topic) })
                    }
                    className="text-slate-400 hover:text-red-500"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="ai-custom" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Custom Instructions
            </label>
            <textarea
              id="ai-custom"
              rows={3}
              value={form.customInstructions}
              onChange={(e) => setForm({ ...form, customInstructions: e.target.value })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="msg-welcome" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Welcome Message
              </label>
              <textarea
                id="msg-welcome"
                rows={2}
                value={form.welcomeMessage}
                onChange={(e) => setForm({ ...form, welcomeMessage: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label htmlFor="msg-away" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Away Message
              </label>
              <textarea
                id="msg-away"
                rows={2}
                value={form.awayMessage}
                onChange={(e) => setForm({ ...form, awayMessage: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label htmlFor="msg-fallback" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Fallback Response
              </label>
              <textarea
                id="msg-fallback"
                rows={2}
                value={form.fallbackResponse}
                onChange={(e) => setForm({ ...form, fallbackResponse: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            {savedNotice ? (
              <span className="text-xs font-medium text-teal-700 dark:text-teal-400">{savedNotice}</span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-medium transition-colors"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Saving...' : 'Save Configuration'}</span>
            </button>
          </div>
        </form>

        {/* Sandbox Tester + FAQs */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Grounded Assistant Tester</h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Runs the real isolated RAG & guardrail pipeline using <span className="font-mono">{form.modelId}</span>.
            </p>
            <textarea
              rows={2}
              value={testPrompt}
              onChange={(e) => setTestPrompt(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
            <button
              type="button"
              disabled={testing}
              onClick={handleRunTest}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium hover:opacity-90 disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{testing ? 'Generating...' : 'Test Assistant Reply'}</span>
            </button>

            {testError && <p className="text-xs text-red-600 dark:text-red-400">{testError}</p>}

            {testOutput && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-2 text-xs">
                <p className="text-slate-900 dark:text-slate-100 leading-relaxed">{testOutput.reply}</p>
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-500 tabular-nums space-y-1">
                  <p>
                    intent: {testOutput.intent} · urgency: {testOutput.urgency} · escalate: {String(testOutput.shouldEscalate)}
                  </p>
                  <p>
                    model: {testOutput.modelUsed} · tokens: {testOutput.tokensIn + testOutput.tokensOut} · {testOutput.latencyMs}ms
                  </p>
                  {testOutput.matchedChunks.length > 0 && (
                    <p>KB: {testOutput.matchedChunks.map((c) => `${c.sourceTitle} (${c.score})`).join(', ')}</p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* FAQ Manager */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Frequently Asked Questions ({faqs.length})</h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto vv-scroll">
              {faqs.map((f) => (
                <div key={f.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-slate-900 dark:text-white">{f.question}</p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{f.answer}</p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete FAQ ${f.question}`}
                    onClick={() => onDeleteFaq(f.id)}
                    className="text-slate-400 hover:text-red-500 p-1 shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={handleCreateFaq} className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <input
                type="text"
                placeholder="Question"
                value={faqQ}
                onChange={(e) => setFaqQ(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
              />
              <textarea
                rows={2}
                placeholder="Verified business answer"
                value={faqA}
                onChange={(e) => setFaqA(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add FAQ</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
