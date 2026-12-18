import { useState, type FormEvent } from 'react';
import { Lock, ShieldAlert, ArrowLeft, Plus, Activity } from 'lucide-react';
import { DEFAULT_PLANS, formatCurrency, formatNumber, makeSafeId } from '../lib/plans';
import type {
  AbuseSignalDoc,
  AnnouncementDoc,
  PlanConfig,
  SupportGrantDoc,
  SupportTicketDoc,
  TenantDoc,
  WebhookEventDoc,
} from '../types';

interface AdminConsoleProps {
  tenants: TenantDoc[];
  plans: PlanConfig[];
  announcements: AnnouncementDoc[];
  tickets: SupportTicketDoc[];
  abuseSignals: AbuseSignalDoc[];
  webhookEvents: WebhookEventDoc[];
  onBackToWorkspace: () => void;
  onRequestBreakGlass: (tenantId: string, ticketRef: string, reason: string, durationMinutes: number) => Promise<void>;
  onSavePlan: (plan: PlanConfig) => Promise<void>;
  onPublishAnnouncement: (ann: AnnouncementDoc) => Promise<void>;
  onUpdateTicketStatus: (ticketId: string, status: SupportTicketDoc['status']) => Promise<void>;
}

export function AdminConsole({
  tenants,
  plans,
  announcements,
  tickets,
  abuseSignals,
  webhookEvents,
  onBackToWorkspace,
  onRequestBreakGlass,
  onSavePlan,
  onPublishAnnouncement,
  onUpdateTicketStatus,
}: AdminConsoleProps) {
  const [tab, setTab] = useState<'overview' | 'tenants' | 'plans' | 'health' | 'ops'>('overview');
  const [blockedModalTenant, setBlockedModalTenant] = useState<TenantDoc | null>(null);
  const [grantTicket, setGrantTicket] = useState('VV-4910');
  const [grantReason, setGrantReason] = useState('');
  const [grantDuration, setGrantDuration] = useState(60);
  const [grantSent, setGrantSent] = useState<string | null>(null);

  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [planDrafts, setPlanDrafts] = useState<PlanConfig[]>(plans.length > 0 ? plans : DEFAULT_PLANS);

  const activeSubs = tenants.filter((t) => t.status === 'active').length;
  const trialCount = tenants.filter((t) => t.status === 'trialing').length;
  const totalTokens = tenants.reduce((s, t) => s + (t.monthlyTokenCount || 0), 0);
  const totalMsgs = tenants.reduce((s, t) => s + (t.monthlyMsgCount || 0), 0);
  const mrr = tenants.reduce((s, t) => {
    const p = planDrafts.find((x) => x.id === t.planId);
    return s + (t.status === 'active' || t.status === 'trialing' ? p?.monthlyPriceUsd ?? 0 : 0);
  }, 0);

  const handleGrantSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!blockedModalTenant || grantReason.trim().length < 8) return;
    await onRequestBreakGlass(blockedModalTenant.id, grantTicket.trim(), grantReason.trim(), grantDuration);
    setGrantSent(`Pending break-glass grant sent to ${blockedModalTenant.name}. Access remains blocked until the tenant owner approves.`);
    setGrantReason('');
  };

  const handleAnnSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) return;
    await onPublishAnnouncement({
      id: makeSafeId('ann'),
      title: annTitle.trim(),
      body: annBody.trim(),
      severity: 'info',
      createdAtIso: new Date().toISOString(),
    });
    setAnnTitle('');
    setAnnBody('');
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onBackToWorkspace}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Workspace</span>
          </button>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <h1 className="font-display text-base font-semibold">Platform Admin Console</h1>
        </div>
        <div className="inline-flex items-center gap-1.5 text-xs font-mono text-amber-800 dark:text-amber-300">
          <Lock className="h-3.5 w-3.5" />
          <span>Privacy Boundary Enforced</span>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-6 py-8 space-y-6">
        <div className="flex flex-wrap gap-1.5 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 w-fit">
          {([
            ['overview', 'Overview'],
            ['tenants', 'Tenants & Privacy'],
            ['plans', 'Pricing Plans'],
            ['health', 'Webhook Health'],
            ['ops', 'Tickets, Abuse & Notices'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                tab === key
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'Total Tenants', value: formatNumber(tenants.length), sub: `${activeSubs} active · ${trialCount} trialing` },
                { label: 'Estimated MRR', value: formatCurrency(mrr), sub: 'Metadata aggregate only' },
                { label: 'Aggregate Messages', value: formatNumber(totalMsgs), sub: 'Content unreadable by admin' },
                { label: 'Aggregate AI Tokens', value: formatNumber(totalTokens), sub: 'Zero plaintext prompts logged' },
              ].map((m) => (
                <div key={m.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <p className="text-xs text-slate-500">{m.label}</p>
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums">{m.value}</p>
                  <p className="mt-1 text-xs text-slate-500">{m.sub}</p>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-5 flex items-start gap-3">
              <ShieldAlert className="h-5 w-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed text-amber-900 dark:text-amber-200">
                <strong>Strict Privacy Rule Active:</strong> Security rules block administrator reads on tenant conversations, messages, contacts, WhatsApp credentials, internal notes, and knowledge base chunks. Use the audited Break-Glass request workflow under <em>Tenants & Privacy</em> if a customer ticket requires temporary diagnostic access.
              </div>
            </div>
          </div>
        )}

        {tab === 'tenants' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500">
                    <th className="px-4 py-3 font-medium">Tenant</th>
                    <th className="px-4 py-3 font-medium">Plan</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Msgs / mo</th>
                    <th className="px-4 py-3 font-medium text-right">DEK Version</th>
                    <th className="px-4 py-3 font-medium text-right">Conversation Access</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {tenants.map((t) => (
                    <tr key={t.id} className="h-12">
                      <td className="px-4">
                        <p className="font-medium text-slate-900 dark:text-white">{t.name}</p>
                        <p className="font-mono text-[11px] text-slate-400">{t.id}</p>
                      </td>
                      <td className="px-4 capitalize">{t.planId}</td>
                      <td className="px-4 capitalize">{t.status}</td>
                      <td className="px-4 text-right font-mono tabular-nums">{formatNumber(t.monthlyMsgCount)}</td>
                      <td className="px-4 text-right font-mono tabular-nums">v{t.dekKeyVersion}</td>
                      <td className="px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setBlockedModalTenant(t);
                            setGrantSent(null);
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Lock className="h-3 w-3" />
                          <span>Inspect (Restricted)</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'plans' && (
          <div className="grid md:grid-cols-2 gap-4">
            {planDrafts.map((plan, idx) => (
              <div key={plan.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <h2 className="text-sm font-semibold">{plan.name}</h2>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <label>
                    <span className="text-slate-500 block mb-1">Monthly USD</span>
                    <input
                      type="number"
                      value={plan.monthlyPriceUsd}
                      onChange={(e) => {
                        const next = [...planDrafts];
                        next[idx] = { ...plan, monthlyPriceUsd: Number(e.target.value) };
                        setPlanDrafts(next);
                      }}
                      className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono"
                    />
                  </label>
                  <label>
                    <span className="text-slate-500 block mb-1">Max Messages / mo</span>
                    <input
                      type="number"
                      value={plan.maxMonthlyMessages}
                      onChange={(e) => {
                        const next = [...planDrafts];
                        next[idx] = { ...plan, maxMonthlyMessages: Number(e.target.value) };
                        setPlanDrafts(next);
                      }}
                      className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono"
                    />
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => onSavePlan(plan)}
                  className="px-3.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium"
                >
                  Publish Limit Update
                </button>
              </div>
            ))}
          </div>
        )}

        {tab === 'health' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <h2 className="text-sm font-semibold">Recent Sanitized Webhook Events (Zero Message Payloads)</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500">
                    <th className="py-2 font-medium">Event ID</th>
                    <th className="py-2 font-medium">Type</th>
                    <th className="py-2 font-medium">HMAC Sig</th>
                    <th className="py-2 font-medium">Status</th>
                    <th className="py-2 font-medium text-right">Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {webhookEvents.map((ev) => (
                    <tr key={ev.id} className="h-10 font-mono">
                      <td className="py-2">{ev.id}</td>
                      <td className="py-2">{ev.eventType}</td>
                      <td className="py-2">{ev.signatureValid ? 'valid' : 'rejected'}</td>
                      <td className="py-2">{ev.status}</td>
                      <td className="py-2 text-right tabular-nums">{ev.latencyMs}ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'ops' && (
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="space-y-4">
              <form onSubmit={handleAnnSubmit} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <h2 className="text-sm font-semibold">Publish System Announcement</h2>
                <input
                  type="text"
                  required
                  placeholder="Announcement title"
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
                <textarea
                  rows={2}
                  required
                  placeholder="Maintenance window or policy update..."
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
                <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-medium">
                  <Plus className="h-3.5 w-3.5" />
                  <span>Publish Notice</span>
                </button>
              </form>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
                <h2 className="text-sm font-semibold">Active Announcements ({announcements.length})</h2>
                {announcements.map((a) => (
                  <div key={a.id} className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <p className="font-medium">{a.title}</p>
                    <p className="text-slate-500 mt-0.5">{a.body}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
                <h2 className="text-sm font-semibold">Abuse Detection Signals ({abuseSignals.length})</h2>
                {abuseSignals.map((sig) => (
                  <div key={sig.id} className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs flex justify-between gap-2">
                    <div>
                      <p className="font-mono font-medium">{sig.signalType} · {sig.severity}</p>
                      <p className="text-slate-500">{sig.summary}</p>
                    </div>
                    <span className="font-mono text-slate-400">{sig.status}</span>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
                <h2 className="text-sm font-semibold">Support Tickets ({tickets.length})</h2>
                {tickets.map((tk) => (
                  <div key={tk.id} className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs flex items-center justify-between gap-3">
                    <div>
                      <p className="font-medium">{tk.subject}</p>
                      <p className="text-slate-500">{tk.priority} · {tk.status}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onUpdateTicketStatus(tk.id, tk.status === 'resolved' ? 'open' : 'resolved')}
                      className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-[11px]"
                    >
                      {tk.status === 'resolved' ? 'Reopen' : 'Resolve'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Privacy Barrier & Break-Glass Modal */}
      {blockedModalTenant && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-start gap-3">
              <Lock className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Access Denied: Encrypted Tenant Content
                </h2>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  Firestore security rules prohibit administrators from reading conversations, documents, or WhatsApp credentials belonging to <strong>{blockedModalTenant.name}</strong>.
                </p>
              </div>
            </div>

            <form onSubmit={handleGrantSubmit} className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Request Audited Break-Glass Support Grant
              </p>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={grantTicket}
                  onChange={(e) => setGrantTicket(e.target.value)}
                  placeholder="Ticket ref"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-mono"
                />
                <select
                  value={grantDuration}
                  onChange={(e) => setGrantDuration(Number(e.target.value))}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                >
                  <option value={30}>30 minutes</option>
                  <option value={60}>1 hour</option>
                  <option value={120}>2 hours</option>
                  <option value={240}>4 hours</option>
                </select>
              </div>
              <textarea
                rows={2}
                required
                value={grantReason}
                onChange={(e) => setGrantReason(e.target.value)}
                placeholder="State troubleshooting justification (logged immutably)..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              {grantSent && <p className="text-xs text-teal-700 dark:text-teal-400">{grantSent}</p>}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBlockedModalTenant(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-medium"
                >
                  Submit Tenant Approval Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
