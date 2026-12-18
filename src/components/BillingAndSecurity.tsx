import { useState } from 'react';
import {
  Check,
  ShieldCheck,
  Download,
  Trash2,
  AlertTriangle,
  KeyRound,
  LogOut,
  Moon,
  Sun,
} from 'lucide-react';
import { DEFAULT_PLANS, formatCurrency, formatNumber } from '../lib/plans';
import { createBillingCheckout } from '../lib/api';
import type { WorkspaceSnapshot } from '../lib/tenantStore';
import type { BillingCycle, PlanConfig, PlanId, SupportGrantDoc } from '../types';

export function BillingView({
  workspace,
  plans,
  isSandbox,
  onChangePlan,
}: {
  workspace: WorkspaceSnapshot;
  plans: PlanConfig[];
  isSandbox: boolean;
  onChangePlan: (planId: PlanId, cycle: BillingCycle) => Promise<void>;
}) {
  const { tenant, invoices, waAccounts, kbSources, automationRules } = workspace;
  const catalog = plans.length > 0 ? plans : DEFAULT_PLANS;
  const activePlan = catalog.find((p) => p.id === tenant.planId) ?? catalog[0];
  const [cycle, setCycle] = useState<BillingCycle>(tenant.billingCycle);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const quotas = [
    { label: 'Monthly Automated Messages', used: tenant.monthlyMsgCount, max: activePlan.maxMonthlyMessages },
    { label: 'Monthly AI Tokens', used: tenant.monthlyTokenCount, max: activePlan.maxMonthlyTokens },
    { label: 'Connected WhatsApp Numbers', used: waAccounts.length, max: activePlan.maxWaNumbers },
    { label: 'Knowledge Base Sources', used: kbSources.length, max: activePlan.maxKbSources },
    { label: 'Active Automation Rules', used: automationRules.length, max: activePlan.maxWorkflows },
  ];

  const handleSelectPlan = async (planId: PlanId) => {
    setBusy(true);
    setNotice(null);
    try {
      if (!isSandbox) {
        const res = await createBillingCheckout({ planId, billingCycle: cycle });
        setNotice(res.message);
      } else {
        setNotice(`Plan updated to ${planId} (${cycle}) in sandbox workspace.`);
      }
      await onChangePlan(planId, cycle);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to switch plan.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">Usage & Billing</h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Active plan: <strong className="text-slate-900 dark:text-white">{activePlan.name}</strong> · Status: {tenant.status} · Billing: {tenant.billingCycle}
          </p>
        </div>
        <div className="inline-flex p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 self-start">
          <button
            type="button"
            onClick={() => setCycle('monthly')}
            className={`px-3 py-1 text-xs font-medium rounded-md ${cycle === 'monthly' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-500'}`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setCycle('annual')}
            className={`px-3 py-1 text-xs font-medium rounded-md ${cycle === 'annual' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-500'}`}
          >
            Annual (20% off)
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-lg border border-teal-200 dark:border-teal-900 bg-teal-50 dark:bg-teal-950/40 px-4 py-2.5 text-xs text-teal-900 dark:text-teal-200">
          {notice}
        </div>
      )}

      {/* Quota Bars */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {quotas.map((q) => {
          const pct = Math.min(100, Math.round((q.used / Math.max(1, q.max)) * 100));
          return (
            <div key={q.label} className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-300">{q.label}</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                  {formatNumber(q.used)} / {formatNumber(q.max)}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full ${pct >= 85 ? 'bg-amber-600' : 'bg-teal-700 dark:bg-teal-500'}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Plan Cards */}
      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
        {catalog.map((plan) => {
          const isCurrent = plan.id === tenant.planId;
          const price = cycle === 'annual' ? plan.annualPriceUsd : plan.monthlyPriceUsd;
          return (
            <div
              key={plan.id}
              className={`rounded-xl border p-5 flex flex-col justify-between bg-white dark:bg-slate-900 ${
                isCurrent ? 'border-teal-700 dark:border-teal-500' : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">{plan.name}</h2>
                <p className="text-xs text-slate-500 mt-0.5">{plan.audience}</p>
                <p className="mt-3 font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(price)}<span className="text-xs font-sans text-slate-500"> / mo</span>
                </p>
                <ul className="mt-3 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {plan.features.slice(0, 4).map((f) => (
                    <li key={f} className="flex items-start gap-1.5">
                      <Check className="h-3.5 w-3.5 text-teal-700 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                disabled={isCurrent || busy}
                onClick={() => handleSelectPlan(plan.id)}
                className={`mt-5 w-full py-2 rounded-lg text-xs font-medium transition-colors ${
                  isCurrent
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-default'
                    : 'bg-teal-700 hover:bg-teal-800 text-white'
                }`}
              >
                {isCurrent ? 'Current Plan' : `Switch to ${plan.name}`}
              </button>
            </div>
          );
        })}
      </div>

      {/* Invoices */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Invoice History</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-left text-slate-500">
                <th className="px-5 py-2.5 font-medium">Invoice ID</th>
                <th className="px-5 py-2.5 font-medium">Period</th>
                <th className="px-5 py-2.5 font-medium">Plan</th>
                <th className="px-5 py-2.5 font-medium">Status</th>
                <th className="px-5 py-2.5 font-medium text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {invoices.map((inv) => (
                <tr key={inv.id} className="h-10">
                  <td className="px-5 font-mono text-slate-600 dark:text-slate-300">{inv.id}</td>
                  <td className="px-5">{inv.period}</td>
                  <td className="px-5 capitalize">{inv.planId}</td>
                  <td className="px-5 capitalize">{inv.status}</td>
                  <td className="px-5 text-right font-mono tabular-nums font-medium">{formatCurrency(inv.amountUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function SecurityView({
  workspace,
  onUpdateRetention,
  onUpdateGrantStatus,
  onExportWorkspace,
  onDeleteWorkspace,
}: {
  workspace: WorkspaceSnapshot;
  onUpdateRetention: (days: number) => Promise<void>;
  onUpdateGrantStatus: (grantId: string, status: SupportGrantDoc['status']) => Promise<void>;
  onExportWorkspace: () => void;
  onDeleteWorkspace: () => Promise<void>;
}) {
  const { tenant, supportGrants, auditLogs } = workspace;
  const [retention, setRetention] = useState(tenant.retentionDays);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
        <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">Security & Privacy</h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Control tenant encryption policy, break-glass support approvals, retention schedules, data exports, and permanent deletion.
        </p>
      </div>

      {/* Zero-Knowledge Honesty & Envelope Encryption */}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <KeyRound className="h-4 w-4 text-teal-700 dark:text-teal-400" />
            <span>Envelope Encryption Context</span>
          </div>
          <div className="font-mono text-xs text-slate-600 dark:text-slate-300 space-y-1">
            <p>Cipher: AES-256-GCM (96-bit random IV, 128-bit auth tag)</p>
            <p>AAD Binding: vv:v1:{tenant.id}:table:column:rowId</p>
            <p>Tenant DEK Version: v{tenant.dekKeyVersion}</p>
            <p>AI Server Retention: store: false</p>
          </div>
        </div>

        <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-950 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Processing Pipeline Disclosure</span>
          </div>
          <p className="text-xs leading-relaxed text-amber-900 dark:text-amber-200">
            Active AI response generation requires decrypting the message context briefly in server memory before sending it to the configured LLM provider. Customer data is never used to train shared models or printed in application logs.
          </p>
        </div>
      </div>

      {/* Break-Glass Support Access Approvals */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-teal-700 dark:text-teal-400" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Break-Glass Support Access Grants
          </h2>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Platform administrators have zero default access to your conversations. Requests appear below and only take effect if you explicitly approve them.
        </p>

        {supportGrants.length === 0 ? (
          <p className="text-xs text-slate-500 py-3">No support access requests on record.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {supportGrants.map((g) => (
              <div key={g.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5 text-xs">
                  <p className="font-medium text-slate-900 dark:text-white">
                    Ticket {g.ticketRef} · {g.adminEmail || 'Platform Ops'} · {g.durationMinutes} min TTL
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">{g.reason}</p>
                  <p className="font-mono text-[11px] text-slate-400 capitalize">Status: {g.status}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {g.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        onClick={() => onUpdateGrantStatus(g.id, 'approved')}
                        className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium"
                      >
                        Approve Grant
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateGrantStatus(g.id, 'rejected')}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
                      >
                        Reject
                      </button>
                    </>
                  )}
                  {g.status === 'approved' && (
                    <button
                      type="button"
                      onClick={() => onUpdateGrantStatus(g.id, 'revoked')}
                      className="px-3 py-1.5 rounded-lg border border-red-300 text-red-700 text-xs font-medium"
                    >
                      Revoke Immediately
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Retention & Export */}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Automated Data Retention</h2>
          <div className="flex items-center gap-3">
            <select
              aria-label="Retention days"
              value={retention}
              onChange={(e) => setRetention(Number(e.target.value))}
              className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            >
              <option value={30}>30 days</option>
              <option value={90}>90 days</option>
              <option value={180}>180 days</option>
              <option value={365}>365 days</option>
              <option value={1095}>3 years</option>
            </select>
            <button
              type="button"
              onClick={() => onUpdateRetention(retention)}
              className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium"
            >
              Update Policy
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">GDPR Workspace Export</h2>
            <p className="mt-1 text-xs text-slate-500">Download all tenant records, KB sources, and audit logs.</p>
          </div>
          <button
            type="button"
            onClick={onExportWorkspace}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium whitespace-nowrap hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export JSON</span>
          </button>
        </div>
      </div>

      {/* Immutable Audit Logs */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Immutable Audit Log (Append-Only)</h2>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto vv-scroll text-xs">
          {auditLogs.map((log) => (
            <div key={log.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="font-mono font-medium text-slate-900 dark:text-white">{log.action}</p>
                <p className="text-slate-500 dark:text-slate-400">{log.detail || log.resource}</p>
              </div>
              <span className="font-mono text-[11px] text-slate-400 shrink-0">{log.actorRole}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Danger Zone: Account Deletion */}
      <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/40 dark:bg-red-950/20 p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-red-900 dark:text-red-300">
          <Trash2 className="h-4 w-4" />
          <span>Permanent Account Deletion & Crypto-Shred</span>
        </div>
        <p className="text-xs text-red-800 dark:text-red-300/90">
          Type <span className="font-mono font-semibold">DELETE</span> to permanently erase workspace metadata, conversations, knowledge base chunks, and envelope key references.
        </p>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={deleteConfirm}
            onChange={(e) => setDeleteConfirm(e.target.value)}
            placeholder="Type DELETE to confirm"
            className="rounded-lg border border-red-300 dark:border-red-800 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono"
          />
          <button
            type="button"
            disabled={deleteConfirm !== 'DELETE' || deleting}
            onClick={async () => {
              setDeleting(true);
              try {
                await onDeleteWorkspace();
              } finally {
                setDeleting(false);
              }
            }}
            className="px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white text-sm font-medium disabled:opacity-40"
          >
            {deleting ? 'Shredding...' : 'Delete Workspace'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function AccountSettingsView({
  workspace,
  userEmail,
  darkMode,
  onToggleDark,
  onRenameWorkspace,
  onSignOut,
}: {
  workspace: WorkspaceSnapshot;
  userEmail: string;
  darkMode: boolean;
  onToggleDark: () => void;
  onRenameWorkspace: (name: string) => Promise<void>;
  onSignOut: () => void;
}) {
  const [name, setName] = useState(workspace.tenant.name);
  const [saved, setSaved] = useState(false);

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
        <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">Account Settings</h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Workspace identity, appearance preferences, and authenticated session controls.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Workspace Name</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={async () => {
                await onRenameWorkspace(name.trim() || workspace.tenant.name);
                setSaved(true);
                setTimeout(() => setSaved(false), 2500);
              }}
              className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium"
            >
              Save
            </button>
          </div>
          {saved && <p className="mt-1.5 text-xs text-teal-700 dark:text-teal-400">Workspace name updated.</p>}
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-white">Verified Email</p>
            <p className="text-xs font-mono text-slate-500">{userEmail}</p>
          </div>
          <span className="text-xs text-teal-700 dark:text-teal-400 font-medium">Verified</span>
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-white">Appearance Theme</p>
            <p className="text-xs text-slate-500">Switch between crisp Light and slate Dark mode.</p>
          </div>
          <button
            type="button"
            onClick={onToggleDark}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            <span>{darkMode ? 'Light Mode' : 'Dark Mode'}</span>
          </button>
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}
