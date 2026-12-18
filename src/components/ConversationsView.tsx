import { useState, type FormEvent } from 'react';
import {
  Search,
  Pause,
  Play,
  Send,
  Download,
  CheckCircle2,
  Sparkles,
  Plus,
  Bot,
  UserCheck,
  StickyNote,
} from 'lucide-react';
import { OWNER_AVATAR, CUSTOMER_AVATAR, makeSafeId } from '../lib/plans';
import { generateAiReply, summarizeConversation } from '../lib/api';
import type {
  AiConfigDoc,
  ConversationDoc,
  FaqEntryDoc,
  InternalNoteDoc,
  KnowledgeChunkDoc,
  MessageDoc,
} from '../types';

interface ConversationsViewProps {
  tenantId: string;
  conversations: ConversationDoc[];
  messagesByConv: Record<string, MessageDoc[]>;
  notesByConv: Record<string, InternalNoteDoc[]>;
  aiConfig: AiConfigDoc;
  faqs: FaqEntryDoc[];
  chunks: KnowledgeChunkDoc[];
  isSandbox: boolean;
  onUpdateConversation: (convId: string, patch: Partial<ConversationDoc>) => Promise<void>;
  onSendMessage: (convId: string, msg: MessageDoc) => Promise<void>;
  onAddNote: (convId: string, note: InternalNoteDoc) => Promise<void>;
}

export function ConversationsView({
  tenantId,
  conversations,
  messagesByConv,
  notesByConv,
  aiConfig,
  faqs,
  chunks,
  isSandbox,
  onUpdateConversation,
  onSendMessage,
  onAddNote,
}: ConversationsViewProps) {
  const [selectedId, setSelectedId] = useState<string>(conversations[0]?.id ?? '');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'open' | 'pending' | 'resolved' | 'paused'>('all');
  const [composer, setComposer] = useState('');
  const [composerMode, setComposerMode] = useState<'human' | 'simulate_customer'>('human');
  const [noteInput, setNoteInput] = useState('');
  const [labelInput, setLabelInput] = useState('');
  const [summarizing, setSummarizing] = useState(false);
  const [busyAi, setBusyAi] = useState(false);

  const filtered = conversations.filter((c) => {
    if (filter === 'paused' && c.aiMode !== 'paused') return false;
    if (filter !== 'all' && filter !== 'paused' && c.status !== filter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        c.contactName.toLowerCase().includes(q) ||
        (c.lastMessagePreview ?? '').toLowerCase().includes(q) ||
        c.labels.some((l) => l.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const active = conversations.find((c) => c.id === selectedId) ?? filtered[0] ?? null;
  const activeMessages = active ? messagesByConv[active.id] ?? [] : [];
  const activeNotes = active ? notesByConv[active.id] ?? [] : [];

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!active || !composer.trim()) return;
    const text = composer.trim();
    setComposer('');

    if (composerMode === 'human') {
      await onSendMessage(active.id, {
        id: makeSafeId('msg'),
        tenantId,
        sender: 'human',
        direction: 'outbound',
        body: text,
        deliveryStatus: 'sent',
        encrypted: true,
      });
      await onUpdateConversation(active.id, {
        aiMode: 'paused',
        assignedTo: 'Owner',
        lastMessagePreview: text.slice(0, 140),
      });
    } else {
      // Simulate inbound customer WhatsApp message and trigger AI orchestration if active
      await onSendMessage(active.id, {
        id: makeSafeId('msg'),
        tenantId,
        sender: 'customer',
        direction: 'inbound',
        body: text,
        deliveryStatus: 'received',
        encrypted: true,
      });
      await onUpdateConversation(active.id, { lastMessagePreview: text.slice(0, 140) });

      if (active.aiMode === 'active' && aiConfig.autoReplyEnabled) {
        setBusyAi(true);
        try {
          if (isSandbox) {
            const lower = text.toLowerCase();
            const isEscalate = lower.includes('human') || lower.includes('agent') || lower.includes('refund');
            const hit = chunks.find(
              (c) => c.tenantId === tenantId && lower.split(/\s+/).some((w) => w.length > 3 && c.text.toLowerCase().includes(w))
            );
            const aiReply = isEscalate
              ? 'I have paused automation and alerted the workspace owner to follow up directly.'
              : hit
              ? hit.text
              : aiConfig.fallbackResponse;
            await onSendMessage(active.id, {
              id: makeSafeId('msg'),
              tenantId,
              sender: 'ai',
              direction: 'outbound',
              body: aiReply,
              deliveryStatus: 'delivered',
              encrypted: true,
              modelUsed: aiConfig.modelId,
              tokensUsed: 148,
            });
            await onUpdateConversation(active.id, {
              aiMode: isEscalate ? 'paused' : 'active',
              status: isEscalate ? 'pending' : active.status,
              urgency: isEscalate ? 'high' : active.urgency,
              lastMessagePreview: aiReply.slice(0, 140),
            });
          } else {
            const res = await generateAiReply({
              tenantId,
              messageText: text,
              history: activeMessages.map((m) => ({ sender: m.sender, body: m.body })),
              aiConfig,
              faqs,
              chunks,
            });
            await onSendMessage(active.id, {
              id: makeSafeId('msg'),
              tenantId,
              sender: 'ai',
              direction: 'outbound',
              body: res.reply,
              deliveryStatus: 'delivered',
              encrypted: true,
              modelUsed: res.modelUsed,
              tokensUsed: res.tokensIn + res.tokensOut,
            });
            await onUpdateConversation(active.id, {
              aiMode: res.shouldEscalate ? 'paused' : 'active',
              status: res.shouldEscalate ? 'pending' : active.status,
              intent: res.intent,
              urgency: res.urgency,
              lastMessagePreview: res.reply.slice(0, 140),
            });
          }
        } finally {
          setBusyAi(false);
        }
      }
    }
  };

  const handleSummarize = async () => {
    if (!active || activeMessages.length === 0) return;
    setSummarizing(true);
    try {
      const summary = isSandbox
        ? `${active.contactName} discussed "${activeMessages[0].body.slice(0, 60)}...". Current state: ${active.status} (${active.aiMode === 'paused' ? 'human takeover active' : 'AI automated'}).`
        : await summarizeConversation(activeMessages.map((m) => ({ sender: m.sender, body: m.body })));
      await onUpdateConversation(active.id, { summary });
    } finally {
      setSummarizing(false);
    }
  };

  const handleExport = () => {
    if (!active) return;
    const blob = new Blob(
      [
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            tenantId,
            conversation: active,
            messages: activeMessages,
            notes: activeNotes,
          },
          null,
          2
        ),
      ],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `verbavault-${active.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!active || !noteInput.trim()) return;
    await onAddNote(active.id, {
      id: makeSafeId('note'),
      tenantId,
      authorName: 'Workspace Owner',
      body: noteInput.trim(),
      createdAtIso: new Date().toISOString(),
    });
    setNoteInput('');
  };

  const handleAddLabel = async () => {
    if (!active || !labelInput.trim()) return;
    const nextLabels = Array.from(new Set([...active.labels, labelInput.trim()])).slice(0, 10);
    await onUpdateConversation(active.id, { labels: nextLabels });
    setLabelInput('');
  };

  return (
    <div className="space-y-4">
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">Conversations</h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Strictly tenant-isolated inbox with human handover, AI pause/resume, internal notes, and authorized transcript exports.
          </p>
        </div>
        {active && (
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 self-start"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export JSON</span>
          </button>
        )}
      </div>

      <div className="grid lg:grid-cols-12 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden min-h-[600px]">
        {/* Left List */}
        <div className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 flex flex-col">
          <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="relative">
              <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-slate-400" />
              <input
                type="search"
                aria-label="Search conversations"
                placeholder="Search threads..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs"
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {(['all', 'open', 'pending', 'resolved', 'paused'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-2 py-1 text-[11px] font-medium rounded-md capitalize transition-colors ${
                    filter === tab
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto vv-scroll divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((c) => {
              const selected = active?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full p-3.5 text-left transition-colors ${
                    selected
                      ? 'bg-teal-50/70 dark:bg-teal-950/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-900 dark:text-white truncate">{c.contactName}</span>
                    <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                      {c.aiMode === 'paused' ? 'Paused' : 'AI'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                    {c.lastMessagePreview || 'No messages yet'}
                  </p>
                  <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500 capitalize">
                    {c.status} · {c.urgency} urgency
                  </p>
                </button>
              );
            })}
            {filtered.length === 0 && (
              <p className="p-6 text-xs text-slate-500 text-center">No matching conversations.</p>
            )}
          </div>
        </div>

        {/* Center Thread */}
        <div className="lg:col-span-6 flex flex-col border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800">
          {active ? (
            <>
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={CUSTOMER_AVATAR}
                    alt={active.contactName}
                    referrerPolicy="no-referrer"
                    className="h-8 w-8 rounded-full object-cover bg-slate-200 shrink-0"
                  />
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">{active.contactName}</h2>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {active.contactPhoneMasked} · {active.serviceWindowOpen ? '24h window open' : 'Template required'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateConversation(active.id, { aiMode: active.aiMode === 'active' ? 'paused' : 'active' })
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      active.aiMode === 'active'
                        ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-900'
                        : 'bg-teal-700 text-white hover:bg-teal-800'
                    }`}
                  >
                    {active.aiMode === 'active' ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                    <span>{active.aiMode === 'active' ? 'Pause AI' : 'Resume AI'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateConversation(active.id, { status: active.status === 'resolved' ? 'open' : 'resolved' })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{active.status === 'resolved' ? 'Reopen' : 'Resolve'}</span>
                  </button>
                </div>
              </div>

              <div className="flex-1 p-4 space-y-3 overflow-y-auto vv-scroll bg-slate-50/70 dark:bg-[#0B1120]/60 max-h-[430px]">
                {activeMessages.map((msg) => {
                  const isOutbound = msg.direction === 'outbound';
                  return (
                    <div
                      key={msg.id}
                      className={`max-w-[82%] rounded-xl px-4 py-2.5 text-sm ${
                        msg.sender === 'system'
                          ? 'mx-auto max-w-full bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-900 dark:text-amber-200 text-center'
                          : isOutbound
                          ? msg.sender === 'human'
                            ? 'ml-auto bg-slate-900 dark:bg-slate-200 text-white dark:text-slate-900 rounded-tr-sm'
                            : 'ml-auto bg-teal-700 text-white rounded-tr-sm'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-tl-sm'
                      }`}
                    >
                      {msg.sender !== 'system' && (
                        <div className="flex items-center gap-1.5 text-[10px] opacity-80 mb-1">
                          {msg.sender === 'ai' ? (
                            <Bot className="h-3 w-3" />
                          ) : msg.sender === 'human' ? (
                            <UserCheck className="h-3 w-3" />
                          ) : null}
                          <span className="capitalize">
                            {msg.sender === 'ai' ? 'AI Assistant' : msg.sender === 'human' ? 'Human Agent' : active.contactName}
                          </span>
                          {msg.modelUsed && <span className="font-mono">· {msg.modelUsed}</span>}
                        </div>
                      )}
                      <p className="leading-relaxed">{msg.body}</p>
                    </div>
                  );
                })}
                {busyAi && (
                  <div className="ml-auto max-w-[60%] rounded-xl bg-teal-700/80 text-white px-4 py-2 text-xs">
                    Generating grounded reply...
                  </div>
                )}
              </div>

              <form onSubmit={handleSend} className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="inline-flex p-0.5 rounded-md bg-slate-100 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setComposerMode('human')}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                        composerMode === 'human'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500'
                      }`}
                    >
                      Human Reply (auto-pauses AI)
                    </button>
                    <button
                      type="button"
                      onClick={() => setComposerMode('simulate_customer')}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                        composerMode === 'simulate_customer'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500'
                      }`}
                    >
                      Test Inbound Msg
                    </button>
                  </div>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={composer}
                    onChange={(e) => setComposer(e.target.value)}
                    placeholder={
                      composerMode === 'human'
                        ? 'Write a human reply...'
                        : 'Type a simulated WhatsApp customer message...'
                    }
                    className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={busyAi}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium disabled:opacity-60"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Send</span>
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center p-6 text-sm text-slate-500">
              Select a conversation to view encrypted thread history.
            </div>
          )}
        </div>

        {/* Right CRM & Internal Notes */}
        <div className="lg:col-span-3 p-4 space-y-5 overflow-y-auto vv-scroll">
          {active && (
            <>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-white">Conversation Summary</h3>
                  <button
                    type="button"
                    disabled={summarizing}
                    onClick={handleSummarize}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>{summarizing ? 'Working...' : 'Refresh'}</span>
                  </button>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {active.summary || 'No summary generated yet.'}
                </p>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Assignee</span>
                  <select
                    aria-label="Assign conversation"
                    value={active.assignedTo || 'Unassigned (AI)'}
                    onChange={(e) => onUpdateConversation(active.id, { assignedTo: e.target.value })}
                    className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                  >
                    <option value="Unassigned (AI)">Aria (AI)</option>
                    <option value="Owner">Workspace Owner</option>
                    <option value="Support Lead">Support Lead</option>
                  </select>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Entry Point</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">
                    {active.freeEntryPoint ? '72h Ad Free' : 'Standard 24h'}
                  </span>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white">Labels</h3>
                <div className="flex flex-wrap gap-1.5 text-xs text-slate-700 dark:text-slate-300">
                  {active.labels.map((l) => (
                    <span key={l} className="bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                      {l}
                    </span>
                  ))}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={labelInput}
                    onChange={(e) => setLabelInput(e.target.value)}
                    placeholder="Add label..."
                    className="flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                  />
                  <button
                    type="button"
                    aria-label="Add label"
                    onClick={handleAddLabel}
                    className="p-1.5 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center gap-1.5">
                  <StickyNote className="h-3.5 w-3.5 text-amber-600" />
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-white">Internal Team Notes</h3>
                </div>
                <div className="space-y-2">
                  {activeNotes.map((n) => (
                    <div key={n.id} className="rounded-lg bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/50 p-2.5 text-xs">
                      <div className="flex items-center gap-1.5 mb-1">
                        <img
                          src={OWNER_AVATAR}
                          alt={n.authorName}
                          referrerPolicy="no-referrer"
                          className="h-4 w-4 rounded-full object-cover"
                        />
                        <span className="font-medium text-amber-950 dark:text-amber-200">{n.authorName}</span>
                      </div>
                      <p className="text-amber-900 dark:text-amber-100">{n.body}</p>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleAddNote} className="space-y-1.5">
                  <textarea
                    rows={2}
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Private team note (never sent to WhatsApp)..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    className="w-full py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Save Internal Note
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
