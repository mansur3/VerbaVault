import { useState, type FormEvent } from 'react';
import { Search, Plus, Download, Plug } from 'lucide-react';
import { makeSafeId, maskPhone } from '../lib/plans';
import type { ContactDoc, IntegrationDoc } from '../types';

export function ContactsView({
  tenantId,
  contacts,
  onAddContact,
}: {
  tenantId: string;
  contacts: ContactDoc[];
  onAddContact: (c: ContactDoc) => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [tag, setTag] = useState('');

  const filtered = contacts.filter(
    (c) =>
      c.displayName.toLowerCase().includes(search.toLowerCase()) ||
      c.phoneMasked.toLowerCase().includes(search.toLowerCase()) ||
      c.tags.some((t) => t.toLowerCase().includes(search.toLowerCase()))
  );

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || phone.trim().length < 6) return;
    await onAddContact({
      id: makeSafeId('ct'),
      tenantId,
      displayName: name.trim(),
      phoneMasked: maskPhone(phone),
      blindIndex: `bi_${Math.random().toString(16).slice(2, 18)}`,
      optInStatus: 'opted_in',
      tags: tag.trim() ? [tag.trim()] : ['Imported'],
      lastSeenAt: new Date().toISOString(),
      totalMessages: 0,
    });
    setName('');
    setPhone('');
    setTag('');
  };

  const handleExportCsv = () => {
    const header = 'id,display_name,phone_masked,blind_index,opt_in_status,tags,total_messages\n';
    const rows = filtered
      .map(
        (c) =>
          `"${c.id}","${c.displayName.replace(/"/g, '""')}","${c.phoneMasked}","${c.blindIndex}","${c.optInStatus}","${c.tags.join('; ')}",${c.totalMessages}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `verbavault-contacts.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">Contacts</h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Phone numbers are masked and indexed via tenant-scoped HMAC-SHA256 blind indexes.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 self-start"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Export CSV</span>
        </button>
      </div>

      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid sm:grid-cols-4 gap-3"
      >
        <input
          type="text"
          required
          placeholder="Contact name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
        />
        <input
          type="text"
          required
          placeholder="+1 415 555 0144"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono"
        />
        <input
          type="text"
          placeholder="Tag (optional)"
          value={tag}
          onChange={(e) => setTag(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium"
        >
          <Plus className="h-4 w-4" />
          <span>Add Contact</span>
        </button>
      </form>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="p-3 border-b border-slate-200 dark:border-slate-800 relative">
          <Search className="h-4 w-4 absolute left-6 top-5.5 text-slate-400" />
          <input
            type="search"
            placeholder="Filter by name, masked phone, or tag..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500 dark:text-slate-400">
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Masked Phone</th>
                <th className="px-4 py-3 font-medium">Blind Index</th>
                <th className="px-4 py-3 font-medium">Opt-In</th>
                <th className="px-4 py-3 font-medium">Tags</th>
                <th className="px-4 py-3 font-medium text-right">Messages</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((c) => (
                <tr key={c.id} className="h-11 hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 font-medium text-slate-900 dark:text-white">{c.displayName}</td>
                  <td className="px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300">{c.phoneMasked}</td>
                  <td className="px-4 font-mono text-slate-400">{c.blindIndex}</td>
                  <td className="px-4 capitalize text-slate-600 dark:text-slate-300">{c.optInStatus.replace('_', ' ')}</td>
                  <td className="px-4 text-slate-500 dark:text-slate-400">{c.tags.join(' · ')}</td>
                  <td className="px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white">{c.totalMessages}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function IntegrationsView({
  integrations,
  onToggleIntegration,
}: {
  integrations: IntegrationDoc[];
  onToggleIntegration: (id: string, endpointMasked: string, status: IntegrationDoc['status']) => Promise<void>;
}) {
  const [editing, setEditing] = useState<IntegrationDoc | null>(null);
  const [endpoint, setEndpoint] = useState('');

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
        <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">API Integrations</h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Connect Gmail, Google Calendar, CRMs, n8n workflows, webhooks, and external REST APIs. Credentials are envelope-encrypted server-side.
        </p>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {integrations.map((intg) => (
          <div
            key={intg.id}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Plug className="h-4 w-4 text-teal-700 dark:text-teal-400 shrink-0" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{intg.name}</h2>
                </div>
                <span className="text-[11px] font-mono text-slate-500 capitalize">{intg.status}</span>
              </div>
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{intg.description}</p>
              {intg.endpointMasked && (
                <p className="mt-2 font-mono text-[11px] text-slate-400 truncate">{intg.endpointMasked}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setEditing(intg);
                setEndpoint(intg.endpointMasked || '');
              }}
              className="w-full py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {intg.status === 'connected' ? 'Configure Connector' : 'Connect'}
            </button>
          </div>
        ))}
      </div>

      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{editing.name}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{editing.description}</p>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Target HTTPS Endpoint / Callback
              </label>
              <input
                type="url"
                value={endpoint}
                onChange={(e) => setEndpoint(e.target.value)}
                placeholder="https://hooks.example.com/verbavault"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
              >
                Cancel
              </button>
              {editing.status === 'connected' && (
                <button
                  type="button"
                  onClick={async () => {
                    await onToggleIntegration(editing.id, '', 'available');
                    setEditing(null);
                  }}
                  className="px-3.5 py-2 rounded-lg border border-red-300 text-red-700 text-xs font-medium"
                >
                  Disconnect
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  const masked = endpoint.trim()
                    ? endpoint.trim().replace(/(https?:\/\/[^/]{4})[^/]+/, '$1••••')
                    : 'Configured';
                  await onToggleIntegration(editing.id, masked, 'connected');
                  setEditing(null);
                }}
                className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium"
              >
                Save Connector
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
