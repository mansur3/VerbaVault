import { X, ShieldCheck, Lock, ArrowRight } from 'lucide-react';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onGoogleSignIn: () => Promise<void>;
  onEnterPreview: () => void;
  loading: boolean;
  error: string | null;
}

export function AuthGateModal({
  open,
  onClose,
  onGoogleSignIn,
  onEnterPreview,
  loading,
  error,
}: AuthModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="auth-modal-title" className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              Sign in to VerbaVault
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Access your isolated WhatsApp automation workspace.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-6 space-y-3">
          <button
            type="button"
            disabled={loading}
            onClick={onGoogleSignIn}
            className="w-full flex items-center justify-center gap-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white px-4 py-2.5 text-sm font-medium transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>{loading ? 'Signing in...' : 'Continue with Google'}</span>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={onEnterPreview}
            className="w-full flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap"
          >
            <span>Explore Interactive Sandbox</span>
            <ArrowRight className="h-4 w-4 shrink-0" />
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-500 dark:text-slate-400">
          <Lock className="h-3.5 w-3.5 mt-0.5 shrink-0 text-teal-700 dark:text-teal-400" />
          <p className="leading-relaxed">
            Workspaces are cryptographically isolated per verified account. Platform administrators cannot read customer conversations without an explicit, time-limited approval from you.
          </p>
        </div>
      </div>
    </div>
  );
}
