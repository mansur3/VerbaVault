import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { ArrowUpRight, ShieldCheck, PauseCircle, PlayCircle } from 'lucide-react';
import { DEFAULT_PLANS, META_CATEGORY_RATES, formatNumber, formatCurrency } from '../lib/plans';
import type { WorkspaceSnapshot } from '../lib/tenantStore';
import type { DashboardModule } from '../types';

const DAILY_TRAFFIC = [
  { day: 'Mon', incoming: 210, aiReplies: 184, humanReplies: 26 },
  { day: 'Tue', incoming: 265, aiReplies: 230, humanReplies: 35 },
  { day: 'Wed', incoming: 248, aiReplies: 218, humanReplies: 30 },
  { day: 'Thu', incoming: 312, aiReplies: 268, humanReplies: 44 },
  { day: 'Fri', incoming: 340, aiReplies: 294, humanReplies: 46 },
  { day: 'Sat', incoming: 236, aiReplies: 212, humanReplies: 24 },
  { day: 'Sun', incoming: 231, aiReplies: 207, humanReplies: 24 },
];

const INTENT_DATA = [
  { intent: 'Pricing', count: 612 },
  { intent: 'Support', count: 488 },
  { intent: 'Orders', count: 374 },
  { intent: 'Booking', count: 216 },
  { intent: 'Handover', count: 152 },
];

interface OverviewProps {
  workspace: WorkspaceSnapshot;
  onNavigate: (mod: DashboardModule) => void;
  onToggleGlobalAi: () => void;
}

export function OverviewView({ workspace, onNavigate, onToggleGlobalAi }: OverviewProps) {
  const { tenant, conversations, waAccounts, kbSources, supportGrants } = workspace;
  const plan = DEFAULT_PLANS.find((p) => p.id === tenant.planId) ?? DEFAULT_PLANS[0];
  const pendingCount = conversations.filter((c) => c.status === 'pending').length;
  const humanHandled = conversations.filter((c) => c.aiMode === 'paused').length;
  const pendingGrants = supportGrants.filter((g) => g.status === 'pending').length;
  const msgQuotaPct = Math.min(100, Math.round((tenant.monthlyMsgCount / Math.max(1, plan.maxMonthlyMessages)) * 100));

  const kpis = [
    { label: 'Incoming Messages', value: formatNumber(tenant.monthlyMsgCount), meta: `${msgQuotaPct}% of plan quota` },
    { label: 'AI Automated Replies', value: formatNumber(Math.round(tenant.monthlyMsgCount * 0.87)), meta: '87% auto-resolution' },
    { label: 'Human-Handled Threads', value: formatNumber(humanHandled), meta: `${pendingCount} pending review` },
    { label: 'AI Token Consumption', value: formatNumber(tenant.monthlyTokenCount), meta: 'gemini-helium · store: false' },
  ];

  return (
    <div className="space-y-6">
      {/* Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            {tenant.name}
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Plan: {plan.name} · {waAccounts.length} WA number(s) · {kbSources.length} KB sources · DEK v{tenant.dekKeyVersion}
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleGlobalAi}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
            tenant.aiEnabled
              ? 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white'
              : 'bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white'
          }`}
        >
          {tenant.aiEnabled ? <PauseCircle className="h-4 w-4" /> : <PlayCircle className="h-4 w-4" />}
          <span>{tenant.aiEnabled ? 'Pause Global AI' : 'Resume Global AI'}</span>
        </button>
      </div>

      {/* Pending Break-Glass Approval Banner */}
      {pendingGrants > 0 && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <ShieldCheck className="h-5 w-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-amber-950 dark:text-amber-200">
                {pendingGrants} pending break-glass support access request
              </p>
              <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
                Platform administrators cannot view any conversation until you explicitly approve a time-limited grant.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('security')}
            className="px-3.5 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-medium whitespace-nowrap self-start sm:self-center"
          >
            Review Request
          </button>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((k) => (
          <div
            key={k.label}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">{k.label}</p>
            <p className="mt-2 font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-white tabular-nums">
              {k.value}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">{k.meta}</p>
          </div>
        ))}
      </div>

      {/* Main Chart + Recent Conversations */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="min-w-0 lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">7-Day Message Throughput</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">AI responses vs. human handovers (1.4s avg response)</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
            >
              <span>Full Analytics</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={DAILY_TRAFFIC}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="day" stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #1e293b',
                    borderRadius: '8px',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                />
                <Area type="monotone" dataKey="aiReplies" name="AI Replies" stroke="#0f766e" fill="#0f766e" fillOpacity={0.18} strokeWidth={2} />
                <Area type="monotone" dataKey="humanReplies" name="Human Replies" stroke="#d97706" fill="#d97706" fillOpacity={0.12} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="min-w-0 lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Priority Conversations</h2>
            <button
              type="button"
              onClick={() => onNavigate('conversations')}
              className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
            >
              Open Inbox
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {conversations.slice(0, 5).map((conv) => (
              <button
                key={conv.id}
                type="button"
                onClick={() => onNavigate('conversations')}
                className="w-full py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 px-2 rounded-lg transition-colors overflow-hidden"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-slate-900 dark:text-white truncate">{conv.contactName}</span>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {conv.aiMode === 'paused' ? 'Human' : 'AI'} · {conv.urgency}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                  {conv.lastMessagePreview || 'No messages yet'}
                </p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AnalyticsView({ workspace }: { workspace: WorkspaceSnapshot }) {
  const { tenant, usageLedger } = workspace;
  const totalEstimatedMetaCost = usageLedger
    .filter((u) => u.metric.startsWith('wa_'))
    .reduce((acc, u) => acc + u.estimatedCostUsd, 0);
  const totalAiCost = usageLedger
    .filter((u) => u.metric === 'ai_tokens')
    .reduce((acc, u) => acc + u.estimatedCostUsd, 0);

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
        <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">Analytics & Unit Economics</h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Aggregate conversation volume, intent distribution, AI token consumption, and Meta category rates.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Automation Success Rate</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">87.4%</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Resolved without escalation</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Avg. First Response Time</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">1.4s</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Includes RAG retrieval</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Estimated Meta Fees</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
            {formatCurrency(totalEstimatedMetaCost)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">After 1,000 free service replies</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">AI Inference Spend</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
            {formatCurrency(totalAiCost)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {formatNumber(tenant.monthlyTokenCount)} tokens
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Detected Intent Distribution</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={INTENT_DATA}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="intent" stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #1e293b',
                    borderRadius: '8px',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" name="Messages" fill="#0f766e" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
            Meta Cloud API Category Rates Reference
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Updated for per-message category billing (October 2026 service message policy).
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-left">
                  <th className="py-2 font-medium">Category</th>
                  <th className="py-2 font-medium text-right">Est. Rate</th>
                  <th className="py-2 pl-4 font-medium">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {META_CATEGORY_RATES.map((r) => (
                  <tr key={r.category} className="h-10">
                    <td className="py-2 font-medium text-slate-900 dark:text-slate-100">{r.category}</td>
                    <td className="py-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {r.rateUsd === 0 ? 'Free' : `$${r.rateUsd.toFixed(4)}`}
                    </td>
                    <td className="py-2 pl-4 text-slate-500 dark:text-slate-400">{r.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
