import { useState, type FormEvent } from 'react';
import { RotateCcw, Volume2, Shield, Check, Loader2, LogOut } from 'lucide-react';
import {
  DEFAULT_APP_SETTINGS,
  type AppSettings,
  type EngineMode,
  type ThemeMode,
  type Timeframe,
} from '../lib/types.ts';
import { playScanTone } from '../lib/sound.ts';

interface SettingsViewProps {
  settings: AppSettings;
  onChange: (next: AppSettings) => void;
  authMode: 'env' | 'claimed' | 'unconfigured';
  sessionExpiresAt: string | null;
  authToken: string;
  onTokenRotated: (token: string, expiresAt: string) => void;
  onRevokeAll: () => void;
}

export function SettingsView({
  settings,
  onChange,
  authMode,
  sessionExpiresAt,
  authToken,
  onTokenRotated,
  onRevokeAll,
}: SettingsViewProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwLoading, setPwLoading] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [savedToast, setSavedToast] = useState(false);

  const patch = (partial: Partial<AppSettings>) => {
    onChange({ ...settings, ...partial });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1200);
  };

  const patchIndicator = (key: keyof AppSettings['indicators'], value: number) => {
    if (!Number.isFinite(value)) return;
    patch({ indicators: { ...settings.indicators, [key]: value } });
  };

  async function handlePasswordUpdate(e: FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    if (newPassword.trim().length < 6) {
      setPwMsg({ kind: 'err', text: 'New password must be at least 6 characters.' });
      return;
    }
    setPwLoading(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        expiresAt?: string;
        error?: string;
      };
      if (!res.ok || !data.token || !data.expiresAt) {
        setPwMsg({ kind: 'err', text: data.error ?? 'Could not update password.' });
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      onTokenRotated(data.token, data.expiresAt);
      setPwMsg({
        kind: 'ok',
        text: 'Access password updated and older sessions revoked.',
      });
    } catch {
      setPwMsg({ kind: 'err', text: 'Network error while updating password.' });
    } finally {
      setPwLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="jb-panel rounded-2xl p-5 flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold jb-text-primary">
            Analysis & Interface Settings
          </h2>
          <p className="text-xs jb-text-secondary mt-0.5">
            Preferences save automatically in local browser storage (no passwords or session tokens are ever saved there).
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {savedToast && (
            <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
              <Check className="w-3.5 h-3.5" /> Saved
            </span>
          )}
          <button
            type="button"
            onClick={() => onChange(DEFAULT_APP_SETTINGS)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg jb-surface text-xs font-medium jb-text-primary hover:border-emerald-500/40 transition cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5 jb-text-muted" />
            <span>Reset Settings</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Core Engine Settings */}
        <section className="jb-surface rounded-2xl p-6 space-y-5">
          <h3 className="font-display text-sm font-semibold jb-text-primary">
            Engines & Defaults
          </h3>

          <div>
            <label className="block text-xs jb-text-secondary mb-2">Analysis Engine</label>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl jb-muted-surface">
              {(
                [
                  { id: 'both', label: 'Both (Fusion)' },
                  { id: 'technical', label: 'Technical Only' },
                  { id: 'ai', label: 'AI Only' },
                ] as { id: EngineMode; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => patch({ engineMode: opt.id })}
                  className={`py-2 px-2 rounded-lg text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                    settings.engineMode === opt.id
                      ? 'bg-emerald-500 text-[#03100a]'
                      : 'jb-text-secondary hover:jb-text-primary'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="s-tf" className="block text-xs jb-text-secondary mb-1.5">
                Default Timeframe
              </label>
              <select
                id="s-tf"
                value={settings.timeframe}
                onChange={(e) => patch({ timeframe: e.target.value as Timeframe })}
                className="w-full px-3 py-2 rounded-xl jb-panel text-xs jb-text-primary focus:outline-none focus:border-emerald-400"
              >
                {(['1m', '5m', '15m', '1h', '4h'] as Timeframe[]).map((tf) => (
                  <option key={tf} value={tf} className="bg-[#0b120e] text-white">
                    {tf}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="text-xs jb-text-secondary mb-1.5">Scanning Mode</div>
              <div className="px-3 py-2 rounded-xl jb-muted-surface text-xs jb-text-primary font-medium">
                Manual Only
              </div>
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <label htmlFor="s-conf" className="jb-text-secondary">
                Confidence Display Threshold
              </label>
              <span className="font-mono-num text-emerald-400 font-semibold">
                {settings.confidenceThreshold}%
              </span>
            </div>
            <input
              id="s-conf"
              type="range"
              min={20}
              max={90}
              step={5}
              value={settings.confidenceThreshold}
              onChange={(e) => patch({ confidenceThreshold: Number(e.target.value) })}
              className="w-full accent-emerald-500"
            />
            <p className="mt-1 text-[11px] jb-text-muted">
              Results below this model assessment level display a gentle caution note.
            </p>
          </div>

          <div className="flex items-center justify-between pt-2 border-t jb-border">
            <div>
              <div className="text-xs font-medium jb-text-primary">Sound Notification</div>
              <div className="text-[11px] jb-text-muted">Play a subtle chime when a scan completes</div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => playScanTone('complete')}
                className="p-2 rounded-lg jb-panel jb-text-secondary hover:text-emerald-400 transition cursor-pointer"
                aria-label="Test chime sound"
              >
                <Volume2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => patch({ soundNotification: !settings.soundNotification })}
                className={`w-11 h-6 rounded-full transition relative cursor-pointer ${
                  settings.soundNotification ? 'bg-emerald-500' : 'bg-slate-600/60'
                }`}
                aria-pressed={settings.soundNotification}
                aria-label="Toggle sound notification"
              >
                <span
                  className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform ${
                    settings.soundNotification ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        </section>

        {/* Theme & Widget Preferences */}
        <section className="jb-surface rounded-2xl p-6 space-y-5">
          <h3 className="font-display text-sm font-semibold jb-text-primary">
            Appearance & Theme
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {(
              [
                { id: 'obsidian', label: 'Obsidian Dark', desc: 'Black + Emerald' },
                { id: 'emerald', label: 'Green Theme', desc: 'Deep Emerald' },
                { id: 'light', label: 'Light Slate', desc: 'Daylight contrast' },
              ] as { id: ThemeMode; label: string; desc: string }[]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => patch({ theme: t.id })}
                className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                  settings.theme === t.id
                    ? 'border-emerald-400 bg-emerald-500/12'
                    : 'jb-border hover:border-emerald-500/35'
                }`}
              >
                <div className="text-xs font-semibold jb-text-primary">{t.label}</div>
                <div className="text-[11px] jb-text-muted mt-0.5">{t.desc}</div>
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between pt-3 border-t jb-border">
            <div>
              <div className="text-xs font-medium jb-text-primary">Floating Scanner Widget</div>
              <div className="text-[11px] jb-text-muted">Show the draggable JUBAYRIX icon overlay</div>
            </div>
            <button
              type="button"
              onClick={() => patch({ showWidget: !settings.showWidget })}
              className={`w-11 h-6 rounded-full transition relative cursor-pointer ${
                settings.showWidget ? 'bg-emerald-500' : 'bg-slate-600/60'
              }`}
              aria-pressed={settings.showWidget}
              aria-label="Toggle floating widget"
            >
              <span
                className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform ${
                  settings.showWidget ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </section>

        {/* Indicator Configuration */}
        <section className="jb-surface rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-sm font-semibold jb-text-primary">
            Technical Indicator Parameters
          </h3>

          <div className="grid grid-cols-3 gap-3 text-xs">
            <NumberField
              label="EMA Fast"
              value={settings.indicators.emaFast}
              min={3}
              max={50}
              onChange={(v) => patchIndicator('emaFast', v)}
            />
            <NumberField
              label="EMA Mid"
              value={settings.indicators.emaMid}
              min={5}
              max={100}
              onChange={(v) => patchIndicator('emaMid', v)}
            />
            <NumberField
              label="EMA Slow"
              value={settings.indicators.emaSlow}
              min={10}
              max={200}
              onChange={(v) => patchIndicator('emaSlow', v)}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <NumberField
              label="RSI Period"
              value={settings.indicators.rsiPeriod}
              min={5}
              max={40}
              onChange={(v) => patchIndicator('rsiPeriod', v)}
            />
            <NumberField
              label="MACD Fast"
              value={settings.indicators.macdFast}
              min={4}
              max={40}
              onChange={(v) => patchIndicator('macdFast', v)}
            />
            <NumberField
              label="MACD Slow"
              value={settings.indicators.macdSlow}
              min={10}
              max={80}
              onChange={(v) => patchIndicator('macdSlow', v)}
            />
            <NumberField
              label="MACD Signal"
              value={settings.indicators.macdSignal}
              min={3}
              max={30}
              onChange={(v) => patchIndicator('macdSignal', v)}
            />
          </div>
        </section>

        {/* Backend Access Management */}
        <section className="jb-surface rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-emerald-400" />
            <h3 className="font-display text-sm font-semibold jb-text-primary">
              Server Access Management
            </h3>
          </div>

          <div className="text-xs jb-text-secondary space-y-1">
            <div>
              Auth Source:{' '}
              <span className="jb-text-primary font-medium">
                {authMode === 'env'
                  ? 'Server Environment Variable (ACCESS_PASSWORD)'
                  : 'In-App Claimed Hash (scrypt)'}
              </span>
            </div>
            {sessionExpiresAt && (
              <div className="font-mono-num">
                Current Session Expires: {new Date(sessionExpiresAt).toLocaleString()}
              </div>
            )}
          </div>

          {authMode === 'claimed' ? (
            <form onSubmit={handlePasswordUpdate} className="space-y-3 pt-2 border-t jb-border">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="px-3 py-2 rounded-xl jb-panel text-xs jb-text-primary focus:outline-none focus:border-emerald-400"
                />
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (min 6)"
                  className="px-3 py-2 rounded-xl jb-panel text-xs jb-text-primary focus:outline-none focus:border-emerald-400"
                />
              </div>
              {pwMsg && (
                <div
                  className={`text-xs ${
                    pwMsg.kind === 'ok' ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {pwMsg.text}
                </div>
              )}
              <button
                type="submit"
                disabled={pwLoading}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#03100a] text-xs font-semibold transition cursor-pointer"
              >
                {pwLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Update Password</span>
              </button>
            </form>
          ) : (
            <p className="text-[11px] jb-text-muted pt-2 border-t jb-border">
              When <code className="font-mono-num">ACCESS_PASSWORD</code> is set in the environment, update it via Settings &gt; Secrets and restart the server.
            </p>
          )}

          <div className="pt-2 border-t jb-border">
            <button
              type="button"
              onClick={onRevokeAll}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs font-medium text-rose-400 hover:bg-rose-500/18 transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Revoke All Sessions & Sign Out</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

function NumberField({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <label className="block text-[11px] jb-text-muted mb-1">{label}</label>
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(Math.max(min, Math.min(max, Math.round(n))));
        }}
        className="w-full px-2.5 py-2 rounded-xl jb-panel font-mono-num text-xs jb-text-primary focus:outline-none focus:border-emerald-400"
      />
    </div>
  );
}
