import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, ArrowRight, Loader2, ShieldCheck } from 'lucide-react';
import { JubayrixLogo } from './JubayrixLogo.tsx';

interface AuthGateProps {
  setupRequired: boolean;
  authMode: 'env' | 'claimed' | 'unconfigured';
  onAuthenticated: (token: string, expiresAt: string, authMode: 'env' | 'claimed' | 'unconfigured') => void;
}

export function AuthGate({ setupRequired, authMode, onAuthenticated }: AuthGateProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (setupRequired) {
      if (password.trim().length < 6) {
        setError('Please choose a password of at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    } else if (!password) {
      setError('Please enter your access password.');
      return;
    }

    setLoading(true);
    try {
      const endpoint = setupRequired ? '/api/auth/setup' : '/api/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        expiresAt?: string;
        authMode?: 'env' | 'claimed' | 'unconfigured';
        error?: string;
      };
      if (!res.ok || !data.token || !data.expiresAt) {
        setError(data.error ?? 'Authentication failed. Please try again.');
        return;
      }
      setPassword('');
      setConfirmPassword('');
      onAuthenticated(data.token, data.expiresAt, data.authMode ?? authMode);
    } catch {
      setError('Network error while connecting to the server. Check your connection.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen flex items-center justify-center p-4 sm:p-6 overflow-hidden bg-[#050907] text-[#edf5f1]">
      {/* Generated obsidian & emerald architectural background */}
      {!imgFailed ? (
        <img
          src="/src/assets/images/jubayrix_obsidian_bg_1798007514925.jpg"
          alt="Obsidian and emerald abstract market research backdrop"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover opacity-80 pointer-events-none"
        />
      ) : (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse 80% 55% at 50% 85%, rgba(16, 185, 129, 0.22), transparent 65%), linear-gradient(160deg, #050907 0%, #091510 55%, #040806 100%)',
          }}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/40 to-black/80 pointer-events-none" />

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-emerald-500/20 bg-[#09120e]/85 backdrop-blur-xl p-7 sm:p-9 shadow-2xl">
        <div className="flex flex-col items-center text-center mb-7">
          <div className="mb-4 rounded-2xl p-1 jb-accent-glow">
            <JubayrixLogo size={54} />
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            JUBAYRIX TRADER
          </h1>
          <p className="mt-1.5 text-sm text-emerald-300/80">
            AI Market Intelligence
          </p>
        </div>

        <div className="mb-5 text-center">
          <h2 className="text-base font-semibold text-white">
            {setupRequired ? 'Set Up Workspace Password' : 'Sign In to Research Console'}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-300/80">
            {setupRequired
              ? 'First-run setup: create a server-side password (min 6 characters) to protect your session. Passwords are hashed on the server and never stored in browser storage.'
              : 'Enter your workspace password to unlock technical analysis, Gemini AI chart reasoning, and signal fusion.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="jb-password" className="block text-xs font-medium text-slate-300 mb-1.5">
              {setupRequired ? 'New Access Password' : 'Access Password'}
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-400/70" />
              <input
                id="jb-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={setupRequired ? 'new-password' : 'current-password'}
                placeholder={setupRequired ? 'Create a strong password' : 'Enter password'}
                className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-black/50 border border-emerald-500/20 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/25 transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-emerald-300 transition"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {setupRequired && (
            <div>
              <label htmlFor="jb-password-confirm" className="block text-xs font-medium text-slate-300 mb-1.5">
                Confirm Password
              </label>
              <div className="relative">
                <ShieldCheck className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-400/70" />
                <input
                  id="jb-password-confirm"
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder="Re-enter password"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-black/50 border border-emerald-500/20 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/25 transition"
                />
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/35 bg-rose-500/12 px-3.5 py-2.5 text-xs text-rose-200"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-[#03100a] font-semibold text-sm py-2.5 px-4 transition cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{setupRequired ? 'Initializing...' : 'Verifying...'}</span>
              </>
            ) : (
              <>
                <span>{setupRequired ? 'Create Password & Enter' : 'Sign In'}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-white/10 text-center space-y-1.5">
          <p className="text-[11px] leading-relaxed text-slate-400">
            Educational chart analysis only. This tool never executes trades, connects to private trading accounts, or provides financial advice.
          </p>
        </div>
      </div>
    </div>
  );
}
