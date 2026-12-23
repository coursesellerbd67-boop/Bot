import { Download, Terminal, ShieldAlert, Database, CheckCircle2 } from 'lucide-react';
import { generateDemoCandles } from '../lib/demoData.ts';
import { candlesToSampleCsv } from '../lib/csv.ts';

export function GuideView() {
  function downloadSampleCsv() {
    const sample = generateDemoCandles('EUR/USD', '5m', 'uptrend_pullback', 80, 1);
    const csv = candlesToSampleCsv(sample);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'jubayrix-sample-eurusd-5m.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="jb-panel rounded-2xl p-6">
        <h2 className="font-display text-lg font-semibold jb-text-primary">
          Setup, Testing & Deployment Guide
        </h2>
        <p className="mt-1.5 text-xs jb-text-secondary leading-relaxed max-w-3xl">
          Test the complete Technical Analysis, Gemini AI, and Signal Fusion workflow with Synthetic Demo Data or CSV files first before connecting authorized public market data feeds. AI signals are never guaranteed outcomes—especially on short-term timeframes.
        </p>
        <p className="mt-2 text-xs text-emerald-300/90 leading-relaxed max-w-3xl">
          নোট: প্রথমে Synthetic Demo Data দিয়ে পুরো অ্যাপ পরীক্ষা করুন। পরে অনুমোদিত Live Market Data যুক্ত করুন। AI-এর সিগন্যাল কখনো নিশ্চিত ফলাফল নয়—বিশেষ করে স্বল্পমেয়াদি মার্কেট বিশ্লেষণে।
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="jb-surface rounded-2xl p-6 space-y-3 text-xs leading-relaxed">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-emerald-400" />
            <h3 className="font-display text-sm font-semibold jb-text-primary">
              1. Installation & Environment Variables
            </h3>
          </div>
          <pre className="p-3 rounded-xl bg-black/50 border jb-border font-mono-num text-[11px] text-emerald-300 overflow-x-auto">
{`npm install
cp .env.example .env
# Configure in .env or Settings > Secrets:
# GEMINI_API_KEY="your-server-side-key"
# ACCESS_PASSWORD="optional-login-password"
npm run dev`}
          </pre>
          <p className="jb-text-secondary">
            When <code className="font-mono-num">ACCESS_PASSWORD</code> is omitted, the login screen offers a one-time setup form that hashes your chosen password on the server with <code className="font-mono-num">scrypt</code>. Setting <code className="font-mono-num">ACCESS_PASSWORD</code> always overrides it.
          </p>
        </section>

        <section className="jb-surface rounded-2xl p-6 space-y-3 text-xs leading-relaxed">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-emerald-400" />
            <h3 className="font-display text-sm font-semibold jb-text-primary">
              2. CSV Candle Format & Sample Data
            </h3>
          </div>
          <p className="jb-text-secondary">
            Import OHLC files up to 5,000 rows containing headers <code className="font-mono-num">timestamp,open,high,low,close,volume</code> (ISO dates or Unix timestamps accepted). Invalid OHLC rows are rejected automatically.
          </p>
          <pre className="p-3 rounded-xl bg-black/50 border jb-border font-mono-num text-[11px] text-slate-300 overflow-x-auto">
{`timestamp,open,high,low,close,volume
2026-12-22T10:00:00.000Z,1.08420,1.08510,1.08390,1.08485,1420`}
          </pre>
          <button
            type="button"
            onClick={downloadSampleCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#03100a] text-xs font-semibold transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Sample CSV (80 Candles)</span>
          </button>
        </section>

        <section className="jb-surface rounded-2xl p-6 space-y-3 text-xs leading-relaxed">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <h3 className="font-display text-sm font-semibold jb-text-primary">
              3. Recommended Testing Checklist
            </h3>
          </div>
          <ul className="space-y-2 jb-text-secondary list-disc list-inside">
            <li>Scan <strong className="jb-text-primary">Uptrend Continuation</strong> and confirm EMA alignment + AI explanation.</li>
            <li>Scan <strong className="jb-text-primary">Hammer at Support</strong> and verify Hammer / Bullish Engulfing detection.</li>
            <li>Scan <strong className="jb-text-primary">Shooting Star Rejection</strong> to verify bearish wick detection.</li>
            <li>Scan <strong className="jb-text-primary">Insufficient / Flat Data</strong> to confirm the <code className="font-mono-num">INSUFFICIENT DATA</code> safeguard triggers.</li>
            <li>Switch Engine Mode to <strong className="jb-text-primary">Technical Only</strong>, run a scan, then switch back to <strong className="jb-text-primary">Both</strong>.</li>
            <li>Export records from History as CSV and test the draggable Floating Widget on mobile touch and desktop mouse.</li>
          </ul>
        </section>

        <section className="jb-surface rounded-2xl p-6 space-y-3 text-xs leading-relaxed">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            <h3 className="font-display text-sm font-semibold jb-text-primary">
              4. Deployment & Responsible Use
            </h3>
          </div>
          <pre className="p-3 rounded-xl bg-black/50 border jb-border font-mono-num text-[11px] text-emerald-300 overflow-x-auto">
{`npm run lint
npm run build
NODE_ENV=production npm start`}
          </pre>
          <p className="jb-text-secondary">
            Always set <code className="font-mono-num">ACCESS_PASSWORD</code> in production Secrets before sharing the URL. JUBAYRIX TRADER is strictly educational and never connects to private trading platforms, executes orders, or guarantees market outcomes.
          </p>
        </section>
      </div>
    </div>
  );
}
