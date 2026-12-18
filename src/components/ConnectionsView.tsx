import { useState, type FormEvent } from 'react';
import { Phone, ShieldCheck, AlertTriangle, RefreshCw, Unplug, KeyRound, Plus } from 'lucide-react';
import { verifyWebhookSignatureTest, exchangeMetaEmbeddedSignupCode } from '../lib/api';
import { makeSafeId } from '../lib/plans';
import type { WhatsAppAccountDoc } from '../types';

interface ConnectionsViewProps {
  tenantId: string;
  accounts: WhatsAppAccountDoc[];
  isSandbox: boolean;
  onAddAccount: (account: WhatsAppAccountDoc) => Promise<void>;
  onToggleStatus: (accountId: string, nextStatus: WhatsAppAccountDoc['status']) => Promise<void>;
}

export function ConnectionsView({
  tenantId,
  accounts,
  isSandbox,
  onAddAccount,
  onToggleStatus,
}: ConnectionsViewProps) {
  const [mode, setMode] = useState<'cloud_api' | 'coexistence'>('coexistence');
  const [verifiedName, setVerifiedName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [wabaId, setWabaId] = useState('');
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [oauthCode, setOauthCode] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'info' | 'err'; text: string } | null>(null);

  // Interactive HMAC-SHA256 verifier
  const [sigResult, setSigResult] = useState<{
    valid: boolean;
    algorithm: string;
    timingSafe: boolean;
    sampleSignature?: string;
  } | null>(null);
  const [testingSig, setTestingSig] = useState(false);

  const handleConnect = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!verifiedName.trim() || !phoneNumber.trim() || !wabaId.trim() || !phoneNumberId.trim()) {
      setFeedback({ type: 'err', text: 'Complete verified business name, phone number, WABA ID, and Phone Number ID.' });
      return;
    }
    setConnecting(true);
    try {
      let encryptedToken: string | undefined;
      let status: WhatsAppAccountDoc['status'] = 'pending_verification';
      let expiresAt = new Date(Date.now() + 60 * 86400_000).toISOString();

      if (!isSandbox && oauthCode.trim().length >= 4) {
        const res = await exchangeMetaEmbeddedSignupCode({
          code: oauthCode.trim(),
          wabaId: wabaId.trim(),
          phoneNumberId: phoneNumberId.trim(),
          mode,
        });
        if (res.connected) {
          encryptedToken = res.encryptedToken;
          status = 'connected';
          expiresAt = res.expiresAt || expiresAt;
          setFeedback({ type: 'ok', text: res.message });
        } else {
          setFeedback({ type: 'info', text: res.message });
        }
      } else {
        setFeedback({
          type: 'info',
          text: 'Account registered in Pending Verification state. Complete Meta Business Verification & Embedded Signup OAuth to activate live traffic.',
        });
      }

      await onAddAccount({
        id: makeSafeId('wa'),
        tenantId,
        displayPhoneNumber: phoneNumber.trim(),
        verifiedName: verifiedName.trim(),
        wabaId: wabaId.trim(),
        phoneNumberId: phoneNumberId.trim(),
        mode,
        status,
        qualityRating: status === 'connected' ? 'GREEN' : 'UNKNOWN',
        accessTokenEnc: encryptedToken,
        webhookSubscribed: status === 'connected',
        tokenExpiresAt: expiresAt,
      });

      setVerifiedName('');
      setPhoneNumber('');
      setWabaId('');
      setPhoneNumberId('');
      setOauthCode('');
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Connection failed.' });
    } finally {
      setConnecting(false);
    }
  };

  const runSignatureTest = async (useValidSecret: boolean) => {
    setTestingSig(true);
    try {
      const samplePayload = JSON.stringify({
        object: 'whatsapp_business_account',
        entry: [{ id: accounts[0]?.wabaId || '109283746519203', changes: [{ field: 'messages' }] }],
      });
      if (isSandbox) {
        setSigResult({
          valid: useValidSecret,
          algorithm: 'HMAC-SHA256',
          timingSafe: true,
          sampleSignature: useValidSecret ? 'sha256=9a81f0c4e2b9...4d21a8e3' : 'sha256=000000000000...00000000',
        });
      } else {
        const res = await verifyWebhookSignatureTest({
          payload: samplePayload,
          signatureHeader: '',
          useValidSecret,
        });
        setSigResult(res);
      }
    } catch {
      setSigResult({ valid: false, algorithm: 'HMAC-SHA256', timingSafe: true });
    } finally {
      setTestingSig(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
        <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">WhatsApp Connections</h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Connect official Meta WhatsApp Business Accounts (WABA) via Embedded Signup. Unofficial scraping is strictly prohibited.
        </p>
      </div>

      {/* Connected Accounts List */}
      <div className="grid md:grid-cols-2 gap-4">
        {accounts.map((acc) => (
          <div
            key={acc.id}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Phone className="h-4 w-4 text-teal-700 dark:text-teal-400 shrink-0" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{acc.verifiedName}</h2>
                </div>
                <span className="font-mono text-xs text-slate-600 dark:text-slate-300 capitalize">
                  {acc.status.replace('_', ' ')}
                </span>
              </div>
              <p className="mt-2 font-mono text-base font-medium text-slate-900 dark:text-white tabular-nums">
                {acc.displayPhoneNumber}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                WABA: {acc.wabaId} · Phone ID: {acc.phoneNumberId}
              </p>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Mode: {acc.mode === 'coexistence' ? 'Business App Coexistence' : 'Standard Cloud API'} · Quality: {acc.qualityRating} · Webhook: {acc.webhookSubscribed ? 'Subscribed' : 'Pending'}
              </p>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Token expires {acc.tokenExpiresAt ? new Date(acc.tokenExpiresAt).toLocaleDateString() : 'N/A'}
              </span>
              <button
                type="button"
                onClick={() =>
                  onToggleStatus(acc.id, acc.status === 'disconnected' ? 'connected' : 'disconnected')
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                {acc.status === 'disconnected' ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Reconnect</span>
                  </>
                ) : (
                  <>
                    <Unplug className="h-3.5 w-3.5" />
                    <span>Disconnect</span>
                  </>
                )}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add Account via Official Embedded Signup */}
      <div className="grid lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleConnect}
          className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Connect New WABA Number</h2>
            <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setMode('coexistence')}
                className={`px-3 py-1 text-xs font-medium rounded-md ${
                  mode === 'coexistence'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Coexistence
              </button>
              <button
                type="button"
                onClick={() => setMode('cloud_api')}
                className={`px-3 py-1 text-xs font-medium rounded-md ${
                  mode === 'cloud_api'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Cloud API Only
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="wa-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Verified Business Name
              </label>
              <input
                id="wa-name"
                type="text"
                required
                value={verifiedName}
                onChange={(e) => setVerifiedName(e.target.value)}
                placeholder="Northwind Retail Support"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="wa-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Display Phone Number
              </label>
              <input
                id="wa-phone"
                type="text"
                required
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+1 (415) 555-0199"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label htmlFor="wa-waba" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                WABA ID
              </label>
              <input
                id="wa-waba"
                type="text"
                required
                value={wabaId}
                onChange={(e) => setWabaId(e.target.value)}
                placeholder="109283746519203"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label htmlFor="wa-pid" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Phone Number ID
              </label>
              <input
                id="wa-pid"
                type="text"
                required
                value={phoneNumberId}
                onChange={(e) => setPhoneNumberId(e.target.value)}
                placeholder="283746591028374"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label htmlFor="wa-code" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Meta Embedded Signup OAuth Code (optional in staging)
            </label>
            <input
              id="wa-code"
              type="text"
              value={oauthCode}
              onChange={(e) => setOauthCode(e.target.value)}
              placeholder="Provided by Meta JS SDK FB.login() callback"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono"
            />
          </div>

          {feedback && (
            <p
              className={`text-xs ${
                feedback.type === 'err'
                  ? 'text-red-600 dark:text-red-400'
                  : feedback.type === 'ok'
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {feedback.text}
            </p>
          )}

          <button
            type="submit"
            disabled={connecting}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-medium transition-colors disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            <span>{connecting ? 'Verifying with Meta...' : 'Register WhatsApp Account'}</span>
          </button>
        </form>

        {/* Policy & Signature Verification Side Panel */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-950 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Meta Coexistence Eligibility & Limits</span>
            </div>
            <ul className="mt-3 space-y-2 text-xs text-amber-900 dark:text-amber-200/90 leading-relaxed">
              <li>• Consumer personal WhatsApp accounts cannot connect to Cloud API.</li>
              <li>• Requires WhatsApp Business App v2.24.17+ and 7+ days active history.</li>
              <li>• Mobile app disables disappearing messages, view-once media, live location, and new broadcast lists.</li>
              <li>• Throughput capped around 20 messages/sec; open mobile app every 10–12 days.</li>
              <li>• Group chats stay mobile-only; manual mobile replies sync via <span className="font-mono">smb_message_echo</span>.</li>
            </ul>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <KeyRound className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <span>Webhook HMAC-SHA256 Verifier</span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Test constant-time raw-body verification on <span className="font-mono">/api/webhooks/whatsapp</span>.
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={testingSig}
                onClick={() => runSignatureTest(true)}
                className="flex-1 px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium hover:opacity-90 transition-opacity"
              >
                Test Valid Sig
              </button>
              <button
                type="button"
                disabled={testingSig}
                onClick={() => runSignatureTest(false)}
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Test Spoofed Sig
              </button>
            </div>
            {sigResult && (
              <div className="mt-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 text-xs font-mono space-y-1">
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className={`h-3.5 w-3.5 ${sigResult.valid ? 'text-teal-600' : 'text-red-500'}`} />
                  <span>{sigResult.valid ? 'ACCEPTED (HTTP 200)' : 'REJECTED (HTTP 401)'}</span>
                </div>
                <p className="text-slate-500">{sigResult.algorithm} · timingSafeEqual: {String(sigResult.timingSafe)}</p>
                {sigResult.sampleSignature && <p className="text-slate-500 truncate">{sigResult.sampleSignature}</p>}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
