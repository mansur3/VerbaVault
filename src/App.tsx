import { Component, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  LayoutDashboard,
  Phone,
  Bot,
  MessageSquare,
  Users,
  BookOpen,
  Workflow,
  BarChart3,
  CreditCard,
  Plug,
  ShieldCheck,
  Settings,
  Menu,
  X,
  Moon,
  Sun,
  Lock,
} from 'lucide-react';
import { auth, db, logOut, signInWithGoogle, testFirestoreConnection } from './lib/firebase';
import {
  appendAuditLog,
  buildDefaultWorkspaceData,
  deleteDoc,
  doc,
  ensureUserWorkspace,
  fetchAdminSnapshot,
  saveAiConfigDoc,
  saveTenantFields,
  serverTimestamp,
  setDoc,
  updateDoc,
  type WorkspaceSnapshot,
} from './lib/tenantStore';
import { DEFAULT_PLANS, PLATFORM_ADMIN_EMAIL, makeSafeId } from './lib/plans';
import { LandingPage } from './components/LandingPage';
import { AuthGateModal } from './components/AuthGateModal';
import { OverviewView, AnalyticsView } from './components/OverviewAndAnalytics';
import { ConnectionsView } from './components/ConnectionsView';
import { AiConfigView } from './components/AiConfigView';
import { ConversationsView } from './components/ConversationsView';
import { KnowledgeBaseView } from './components/KnowledgeBaseView';
import { AutomationsView } from './components/AutomationsView';
import { ContactsView, IntegrationsView } from './components/ContactsAndIntegrations';
import { AccountSettingsView, BillingView, SecurityView } from './components/BillingAndSecurity';
import { AdminConsole } from './components/AdminConsole';
import type {
  AbuseSignalDoc,
  AnnouncementDoc,
  DashboardModule,
  PlanConfig,
  SupportGrantDoc,
  SupportTicketDoc,
  TenantDoc,
} from './types';

class AppErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean; message: string }> {
  state = { hasError: false, message: '' };
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0B1120] p-6">
          <div className="max-w-md rounded-xl border border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h1 className="text-lg font-semibold text-slate-900 dark:text-white">Something went wrong</h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-medium"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const NAV_ITEMS: Array<{ id: DashboardModule; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'conversations', label: 'Conversations', icon: MessageSquare },
  { id: 'connections', label: 'WhatsApp', icon: Phone },
  { id: 'ai-config', label: 'AI Assistant', icon: Bot },
  { id: 'knowledge-base', label: 'Knowledge Base', icon: BookOpen },
  { id: 'automations', label: 'Automations', icon: Workflow },
  { id: 'contacts', label: 'Contacts', icon: Users },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'billing', label: 'Usage & Billing', icon: CreditCard },
  { id: 'integrations', label: 'Integrations', icon: Plug },
  { id: 'security', label: 'Security & Privacy', icon: ShieldCheck },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [darkMode, setDarkMode] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [isSandbox, setIsSandbox] = useState(false);
  const [viewMode, setViewMode] = useState<'landing' | 'workspace' | 'admin'>('landing');
  const [activeModule, setActiveModule] = useState<DashboardModule>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [workspace, setWorkspace] = useState<WorkspaceSnapshot | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [plans, setPlans] = useState<PlanConfig[]>(DEFAULT_PLANS);
  const [adminTenants, setAdminTenants] = useState<TenantDoc[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementDoc[]>([
    {
      id: 'ann_oct26',
      title: 'Meta Service Reply Policy Update',
      body: 'Each WhatsApp Business number receives 1,000 free service replies per calendar month before standard per-message rates apply.',
      severity: 'info',
      createdAtIso: '2026-10-01T00:00:00Z',
    },
  ]);
  const [tickets, setTickets] = useState<SupportTicketDoc[]>([
    {
      id: 'tk_4821',
      ownerId: 'demo_user',
      tenantId: 'tn_sandbox_demo',
      subject: 'Webhook delivery trace for delayed escalation receipt',
      description: 'Need verification of HMAC fast-ack timing during peak EU hours.',
      status: 'open',
      priority: 'high',
      createdAtIso: new Date().toISOString(),
    },
  ]);
  const [abuseSignals] = useState<AbuseSignalDoc[]>([
    {
      id: 'ab_01',
      tenantId: 'tn_external_99',
      signalType: 'signature_failures',
      severity: 'medium',
      summary: '14 invalid X-Hub-Signature-256 attempts blocked automatically (HTTP 401).',
      status: 'investigating',
      detectedAtIso: new Date().toISOString(),
    },
  ]);

  // Sync Tailwind v4 .dark class
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  // Support ?autostart=1 for instant sandbox entry during verification
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      launchSandbox();
    }
    testFirestoreConnection();
  }, []);

  // Firebase Auth readiness gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        setIsSandbox(false);
        setLoadingWorkspace(true);
        try {
          const snap = await ensureUserWorkspace(user.uid, user.email ?? '', user.displayName ?? '');
          setWorkspace(snap);
          setViewMode('workspace');
          setAuthModalOpen(false);
        } catch (err) {
          setAuthError(err instanceof Error ? err.message : 'Unable to load workspace.');
        } finally {
          setLoadingWorkspace(false);
        }
      }
    });
    return () => unsub();
  }, []);

  const launchSandbox = () => {
    const seed = buildDefaultWorkspaceData('tn_sandbox_demo', 'sandbox_owner', 'Northwind Commerce');
    setWorkspace(seed);
    setAdminTenants([
      seed.tenant,
      {
        id: 'tn_solstice_clinic',
        ownerId: 'uid_solstice',
        name: 'Solstice Health Clinic',
        planId: 'enterprise',
        billingCycle: 'annual',
        status: 'active',
        retentionDays: 365,
        dekKeyVersion: 2,
        aiEnabled: true,
        monthlyMsgCount: 18420,
        monthlyTokenCount: 11240000,
        waAccountsCount: 6,
        kbSourcesCount: 42,
        onboardingComplete: true,
      },
    ]);
    setIsSandbox(true);
    setAuthModalOpen(false);
    setViewMode('workspace');
  };

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in was canceled or blocked.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (firebaseUser) {
      await logOut();
    }
    setWorkspace(null);
    setIsSandbox(false);
    setViewMode('landing');
  };

  const openAdminConsole = async () => {
    if (!isSandbox && firebaseUser) {
      try {
        const snap = await fetchAdminSnapshot();
        if (snap.tenants.length > 0) setAdminTenants(snap.tenants);
        if (snap.plans.length > 0) setPlans(snap.plans);
        if (snap.announcements.length > 0) setAnnouncements(snap.announcements);
        if (snap.tickets.length > 0) setTickets(snap.tickets);
      } catch {
        // Fallback to current visible metadata
      }
    }
    setViewMode('admin');
  };

  const canSeeAdmin = isSandbox || (firebaseUser?.emailVerified && firebaseUser.email === PLATFORM_ADMIN_EMAIL);

  const addAudit = async (action: string, resource: string, detail: string) => {
    if (!workspace) return;
    const actorUid = firebaseUser?.uid ?? 'sandbox_owner';
    if (!isSandbox) {
      const saved = await appendAuditLog(workspace.tenant.id, actorUid, 'owner', action, resource, detail);
      setWorkspace((prev) => (prev ? { ...prev, auditLogs: [saved, ...prev.auditLogs] } : prev));
    } else {
      setWorkspace((prev) =>
        prev
          ? {
              ...prev,
              auditLogs: [
                { id: makeSafeId('log'), tenantId: prev.tenant.id, actorUid, actorRole: 'owner', action, resource, detail },
                ...prev.auditLogs,
              ],
            }
          : prev
      );
    }
  };

  if (viewMode === 'landing' || !workspace) {
    return (
      <AppErrorBoundary>
        <LandingPage
          darkMode={darkMode}
          onToggleDark={() => setDarkMode((d) => !d)}
          onOpenAuth={() => setAuthModalOpen(true)}
          onLaunchSandbox={launchSandbox}
        />
        <AuthGateModal
          open={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          onGoogleSignIn={handleGoogleSignIn}
          onEnterPreview={launchSandbox}
          loading={authLoading || loadingWorkspace}
          error={authError}
        />
      </AppErrorBoundary>
    );
  }

  if (viewMode === 'admin') {
    return (
      <AppErrorBoundary>
        <AdminConsole
          tenants={adminTenants.length > 0 ? adminTenants : [workspace.tenant]}
          plans={plans}
          announcements={announcements}
          tickets={tickets}
          abuseSignals={abuseSignals}
          webhookEvents={workspace.webhookEvents}
          onBackToWorkspace={() => setViewMode('workspace')}
          onRequestBreakGlass={async (tenantId, ticketRef, reason, durationMinutes) => {
            const grant: SupportGrantDoc = {
              id: makeSafeId('sg'),
              tenantId,
              adminUid: firebaseUser?.uid ?? 'platform_ops',
              adminEmail: firebaseUser?.email ?? PLATFORM_ADMIN_EMAIL,
              ticketRef,
              reason,
              durationMinutes,
              status: 'pending',
            };
            if (!isSandbox) {
              await setDoc(doc(db, 'tenants', tenantId, 'supportGrants', grant.id), {
                ...grant,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
            if (tenantId === workspace.tenant.id) {
              setWorkspace((prev) =>
                prev ? { ...prev, supportGrants: [grant, ...prev.supportGrants] } : prev
              );
            }
            await addAudit('admin.break_glass.requested', `supportGrants/${grant.id}`, `Ticket ${ticketRef}: ${durationMinutes}m TTL`);
          }}
          onSavePlan={async (plan) => {
            if (!isSandbox) {
              await setDoc(doc(db, 'plans', plan.id), { ...plan, updatedAt: serverTimestamp() });
            }
            setPlans((prev) => prev.map((p) => (p.id === plan.id ? plan : p)));
          }}
          onPublishAnnouncement={async (ann) => {
            if (!isSandbox) {
              await setDoc(doc(db, 'announcements', ann.id), ann);
            }
            setAnnouncements((prev) => [ann, ...prev]);
          }}
          onUpdateTicketStatus={async (ticketId, status) => {
            if (!isSandbox) {
              await updateDoc(doc(db, 'supportTickets', ticketId), { status });
            }
            setTickets((prev) => prev.map((t) => (t.id === ticketId ? { ...t, status } : t)));
          }}
        />
      </AppErrorBoundary>
    );
  }

  const renderModule = () => {
    switch (activeModule) {
      case 'overview':
        return (
          <OverviewView
            workspace={workspace}
            onNavigate={setActiveModule}
            onToggleGlobalAi={async () => {
              const next = !workspace.tenant.aiEnabled;
              if (!isSandbox) await saveTenantFields(workspace.tenant.id, { aiEnabled: next });
              setWorkspace((prev) => (prev ? { ...prev, tenant: { ...prev.tenant, aiEnabled: next } } : prev));
              await addAudit('ai.global_toggle', `tenants/${workspace.tenant.id}`, `Set aiEnabled=${next}`);
            }}
          />
        );
      case 'connections':
        return (
          <ConnectionsView
            tenantId={workspace.tenant.id}
            accounts={workspace.waAccounts}
            isSandbox={isSandbox}
            onAddAccount={async (acc) => {
              if (!isSandbox) {
                await setDoc(doc(db, 'tenants', workspace.tenant.id, 'whatsappAccounts', acc.id), {
                  ...acc,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
              setWorkspace((prev) => (prev ? { ...prev, waAccounts: [...prev.waAccounts, acc] } : prev));
              await addAudit('whatsapp.account.added', `whatsappAccounts/${acc.id}`, `Mode: ${acc.mode}`);
            }}
            onToggleStatus={async (accId, nextStatus) => {
              if (!isSandbox) {
                await updateDoc(doc(db, 'tenants', workspace.tenant.id, 'whatsappAccounts', accId), {
                  status: nextStatus,
                  updatedAt: serverTimestamp(),
                });
              }
              setWorkspace((prev) =>
                prev
                  ? {
                      ...prev,
                      waAccounts: prev.waAccounts.map((a) => (a.id === accId ? { ...a, status: nextStatus } : a)),
                    }
                  : prev
              );
              await addAudit('whatsapp.account.status', `whatsappAccounts/${accId}`, `Status -> ${nextStatus}`);
            }}
          />
        );
      case 'ai-config':
        return (
          <AiConfigView
            tenantId={workspace.tenant.id}
            config={workspace.aiConfig}
            faqs={workspace.faqs}
            chunks={workspace.kbChunks}
            isSandbox={isSandbox}
            onSaveConfig={async (next) => {
              if (!isSandbox) await saveAiConfigDoc(workspace.tenant.id, next);
              setWorkspace((prev) => (prev ? { ...prev, aiConfig: next } : prev));
              await addAudit('ai.config.updated', 'aiConfig/settings', `Model: ${next.modelId}`);
            }}
            onAddFaq={async (faq) => {
              if (!isSandbox) {
                await setDoc(doc(db, 'tenants', workspace.tenant.id, 'faqs', faq.id), faq);
              }
              setWorkspace((prev) => (prev ? { ...prev, faqs: [...prev.faqs, faq] } : prev));
            }}
            onDeleteFaq={async (faqId) => {
              if (!isSandbox) {
                await deleteDoc(doc(db, 'tenants', workspace.tenant.id, 'faqs', faqId));
              }
              setWorkspace((prev) => (prev ? { ...prev, faqs: prev.faqs.filter((f) => f.id !== faqId) } : prev));
            }}
          />
        );
      case 'conversations':
        return (
          <ConversationsView
            tenantId={workspace.tenant.id}
            conversations={workspace.conversations}
            messagesByConv={workspace.messagesByConv}
            notesByConv={workspace.notesByConv}
            aiConfig={workspace.aiConfig}
            faqs={workspace.faqs}
            chunks={workspace.kbChunks}
            isSandbox={isSandbox}
            onUpdateConversation={async (convId, patch) => {
              if (!isSandbox) {
                await updateDoc(doc(db, 'tenants', workspace.tenant.id, 'conversations', convId), {
                  ...patch,
                  updatedAt: serverTimestamp(),
                });
              }
              setWorkspace((prev) =>
                prev
                  ? {
                      ...prev,
                      conversations: prev.conversations.map((c) => (c.id === convId ? { ...c, ...patch } : c)),
                    }
                  : prev
              );
            }}
            onSendMessage={async (convId, msg) => {
              if (!isSandbox) {
                await setDoc(
                  doc(db, 'tenants', workspace.tenant.id, 'conversations', convId, 'messages', msg.id),
                  { ...msg, createdAt: serverTimestamp() }
                );
              }
              setWorkspace((prev) =>
                prev
                  ? {
                      ...prev,
                      messagesByConv: {
                        ...prev.messagesByConv,
                        [convId]: [...(prev.messagesByConv[convId] ?? []), msg],
                      },
                    }
                  : prev
              );
            }}
            onAddNote={async (convId, note) => {
              if (!isSandbox) {
                await setDoc(doc(db, 'tenants', workspace.tenant.id, 'conversations', convId, 'notes', note.id), note);
              }
              setWorkspace((prev) =>
                prev
                  ? {
                      ...prev,
                      notesByConv: {
                        ...prev.notesByConv,
                        [convId]: [...(prev.notesByConv[convId] ?? []), note],
                      },
                    }
                  : prev
              );
            }}
          />
        );
      case 'contacts':
        return (
          <ContactsView
            tenantId={workspace.tenant.id}
            contacts={workspace.contacts}
            onAddContact={async (c) => {
              if (!isSandbox) {
                await setDoc(doc(db, 'tenants', workspace.tenant.id, 'contacts', c.id), c);
              }
              setWorkspace((prev) => (prev ? { ...prev, contacts: [c, ...prev.contacts] } : prev));
            }}
          />
        );
      case 'knowledge-base':
        return (
          <KnowledgeBaseView
            tenantId={workspace.tenant.id}
            sources={workspace.kbSources}
            chunks={workspace.kbChunks}
            isSandbox={isSandbox}
            onAddSourceWithChunks={async (source, chunks) => {
              if (!isSandbox) {
                await setDoc(doc(db, 'tenants', workspace.tenant.id, 'knowledgeSources', source.id), source);
                await Promise.all(
                  chunks.map((chk) => setDoc(doc(db, 'tenants', workspace.tenant.id, 'knowledgeChunks', chk.id), chk))
                );
              }
              setWorkspace((prev) =>
                prev
                  ? {
                      ...prev,
                      kbSources: [source, ...prev.kbSources],
                      kbChunks: [...chunks, ...prev.kbChunks],
                    }
                  : prev
              );
              await addAudit('kb.source.indexed', `knowledgeSources/${source.id}`, `${chunks.length} chunks indexed.`);
            }}
            onDeleteSource={async (sourceId) => {
              if (!isSandbox) {
                await deleteDoc(doc(db, 'tenants', workspace.tenant.id, 'knowledgeSources', sourceId));
              }
              setWorkspace((prev) =>
                prev
                  ? {
                      ...prev,
                      kbSources: prev.kbSources.filter((s) => s.id !== sourceId),
                      kbChunks: prev.kbChunks.filter((c) => c.sourceId !== sourceId),
                    }
                  : prev
              );
            }}
          />
        );
      case 'automations':
        return (
          <AutomationsView
            tenantId={workspace.tenant.id}
            rules={workspace.automationRules}
            executions={workspace.executions}
            restrictedTopics={workspace.aiConfig.restrictedTopics}
            onAddRule={async (rule) => {
              if (!isSandbox) {
                await setDoc(doc(db, 'tenants', workspace.tenant.id, 'automationRules', rule.id), rule);
              }
              setWorkspace((prev) => (prev ? { ...prev, automationRules: [...prev.automationRules, rule] } : prev));
            }}
            onToggleRule={async (ruleId, enabled) => {
              if (!isSandbox) {
                await updateDoc(doc(db, 'tenants', workspace.tenant.id, 'automationRules', ruleId), { enabled });
              }
              setWorkspace((prev) =>
                prev
                  ? {
                      ...prev,
                      automationRules: prev.automationRules.map((r) => (r.id === ruleId ? { ...r, enabled } : r)),
                    }
                  : prev
              );
            }}
            onDeleteRule={async (ruleId) => {
              if (!isSandbox) {
                await deleteDoc(doc(db, 'tenants', workspace.tenant.id, 'automationRules', ruleId));
              }
              setWorkspace((prev) =>
                prev ? { ...prev, automationRules: prev.automationRules.filter((r) => r.id !== ruleId) } : prev
              );
            }}
          />
        );
      case 'analytics':
        return <AnalyticsView workspace={workspace} />;
      case 'billing':
        return (
          <BillingView
            workspace={workspace}
            plans={plans}
            isSandbox={isSandbox}
            onChangePlan={async (planId, cycle) => {
              if (!isSandbox) {
                await saveTenantFields(workspace.tenant.id, { planId, billingCycle: cycle, status: 'active' });
              }
              setWorkspace((prev) =>
                prev ? { ...prev, tenant: { ...prev.tenant, planId, billingCycle: cycle, status: 'active' } } : prev
              );
              await addAudit('billing.plan.changed', `tenants/${workspace.tenant.id}`, `${planId} (${cycle})`);
            }}
          />
        );
      case 'integrations':
        return (
          <IntegrationsView
            integrations={workspace.integrations}
            onToggleIntegration={async (id, endpointMasked, status) => {
              if (!isSandbox) {
                await updateDoc(doc(db, 'tenants', workspace.tenant.id, 'integrations', id), {
                  endpointMasked,
                  status,
                });
              }
              setWorkspace((prev) =>
                prev
                  ? {
                      ...prev,
                      integrations: prev.integrations.map((i) =>
                        i.id === id ? { ...i, endpointMasked, status } : i
                      ),
                    }
                  : prev
              );
            }}
          />
        );
      case 'security':
        return (
          <SecurityView
            workspace={workspace}
            onUpdateRetention={async (days) => {
              if (!isSandbox) await saveTenantFields(workspace.tenant.id, { retentionDays: days });
              setWorkspace((prev) => (prev ? { ...prev, tenant: { ...prev.tenant, retentionDays: days } } : prev));
              await addAudit('security.retention.updated', `tenants/${workspace.tenant.id}`, `Retention: ${days} days`);
            }}
            onUpdateGrantStatus={async (grantId, status) => {
              if (!isSandbox) {
                await updateDoc(doc(db, 'tenants', workspace.tenant.id, 'supportGrants', grantId), {
                  status,
                  updatedAt: serverTimestamp(),
                });
              }
              setWorkspace((prev) =>
                prev
                  ? {
                      ...prev,
                      supportGrants: prev.supportGrants.map((g) => (g.id === grantId ? { ...g, status } : g)),
                    }
                  : prev
              );
              await addAudit(`security.support_grant.${status}`, `supportGrants/${grantId}`, `Tenant owner set grant ${status}.`);
            }}
            onExportWorkspace={() => {
              const blob = new Blob([JSON.stringify(workspace, null, 2)], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `verbavault-workspace-${workspace.tenant.id}.json`;
              a.click();
              URL.revokeObjectURL(url);
            }}
            onDeleteWorkspace={async () => {
              if (!isSandbox) {
                await deleteDoc(doc(db, 'tenants', workspace.tenant.id));
              }
              await handleSignOut();
            }}
          />
        );
      case 'settings':
        return (
          <AccountSettingsView
            workspace={workspace}
            userEmail={firebaseUser?.email ?? 'sandbox@verbavault.example'}
            darkMode={darkMode}
            onToggleDark={() => setDarkMode((d) => !d)}
            onRenameWorkspace={async (name) => {
              if (!isSandbox) await saveTenantFields(workspace.tenant.id, { name });
              setWorkspace((prev) => (prev ? { ...prev, tenant: { ...prev.tenant, name } } : prev));
            }}
            onSignOut={handleSignOut}
          />
        );
    }
  };

  return (
    <AppErrorBoundary>
      <div className="min-h-screen flex bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setActiveModule('overview')}
              className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white"
            >
              VerbaVault
            </button>
          </div>

          <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto vv-scroll" aria-label="Workspace modules">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveModule(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors ${
                    active
                      ? 'bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 font-medium'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
            {canSeeAdmin && (
              <button
                type="button"
                onClick={openAdminConsole}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Lock className="h-3.5 w-3.5 text-amber-600" />
                <span>Platform Admin</span>
              </button>
            )}
            <div className="flex items-center justify-between px-3 py-1 text-[11px] text-slate-500">
              <span>{isSandbox ? 'Sandbox Preview' : 'Live Synced'}</span>
              <button
                type="button"
                aria-label="Toggle theme"
                onClick={() => setDarkMode((d) => !d)}
                className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileMenuOpen(false)} />
            <div className="relative w-64 max-w-[82vw] bg-white dark:bg-slate-900 h-full p-4 flex flex-col justify-between border-r border-slate-200 dark:border-slate-800">
              <div>
                <div className="flex items-center justify-between pb-4 mb-2 border-b border-slate-200 dark:border-slate-800">
                  <span className="font-display font-bold text-lg">VerbaVault</span>
                  <button type="button" aria-label="Close navigation menu" onClick={() => setMobileMenuOpen(false)}>
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <nav className="space-y-1">
                  {NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveModule(item.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm ${
                          activeModule === item.id
                            ? 'bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 font-medium'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>
              <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                {canSeeAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      openAdminConsole();
                    }}
                    className="w-full py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
                  >
                    Open Platform Admin
                  </button>
                )}
                <div className="flex items-center justify-between px-2 py-1 text-xs text-slate-500">
                  <span>{isSandbox ? 'Sandbox Preview' : 'Live Synced'}</span>
                  <button
                    type="button"
                    aria-label="Toggle theme"
                    onClick={() => setDarkMode((d) => !d)}
                    className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Main Viewport */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-14 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                aria-label="Open navigation menu"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Menu className="h-5 w-5" />
              </button>
              <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {workspace.tenant.name} /{' '}
                <strong className="text-slate-900 dark:text-white font-medium">
                  {NAV_ITEMS.find((i) => i.id === activeModule)?.label}
                </strong>
              </span>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {!authReady ? null : isSandbox ? (
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium whitespace-nowrap"
                >
                  Sign In to Sync
                </button>
              ) : (
                <span className="text-xs font-mono text-slate-500 hidden sm:inline truncate max-w-[180px]">
                  {firebaseUser?.email}
                </span>
              )}
            </div>
          </header>

          <main className="flex-1 p-5 sm:p-8 max-w-7xl w-full mx-auto">
            {announcements.length > 0 && activeModule === 'overview' && (
              <div className="mb-6 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between gap-3">
                <span>
                  <strong className="text-slate-900 dark:text-white">{announcements[0].title}:</strong>{' '}
                  {announcements[0].body}
                </span>
              </div>
            )}
            {renderModule()}
          </main>
        </div>

        <AuthGateModal
          open={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          onGoogleSignIn={handleGoogleSignIn}
          onEnterPreview={launchSandbox}
          loading={authLoading || loadingWorkspace}
          error={authError}
        />
      </div>
    </AppErrorBoundary>
  );
}
