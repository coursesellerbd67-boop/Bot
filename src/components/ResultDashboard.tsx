import {
  TrendingUp,
  TrendingDown,
  Minus,
  AlertTriangle,
  Info,
  ShieldAlert,
  BrainCircuit,
  Activity,
} from 'lucide-react';
import type { ScanRecord, MarketBias } from '../lib/types.ts';
import { getPriceDecimals } from '../lib/demoData.ts';

function getBiasMeta(bias: MarketBias) {
  switch (bias) {
    case 'BULLISH BIAS':
      return {
        color: 'text-emerald-400',
        bg: 'bg-emerald-500/12 border-emerald-500/35',
        bar: 'bg-emerald-400',
        icon: TrendingUp,
      };
    case 'BEARISH BIAS':
      return {
        color: 'text-rose-400',
        bg: 'bg-rose-500/12 border-rose-500/35',
        bar: 'bg-rose-400',
        icon: TrendingDown,
      };
    case 'NEUTRAL / WAIT':
      return {
        color: 'text-amber-400',
        bg: 'bg-amber-500/12 border-amber-500/35',
        bar: 'bg-amber-400',
        icon: Minus,
      };
    default:
      return {
        color: 'text-slate-300',
        bg: 'bg-slate-500/12 border-slate-500/35',
        bar: 'bg-slate-400',
        icon: AlertTriangle,
      };
  }
}

interface ResultDashboardProps {
  record: ScanRecord | null;
  confidenceThreshold: number;
  isScanning: boolean;
  scanError: string | null;
  onScanNow: () => void;
}

export function ResultDashboard({
  record,
  confidenceThreshold,
  isScanning,
  scanError,
  onScanNow,
}: ResultDashboardProps) {
  if (scanError && !record) {
    return (
      <div className="jb-panel rounded-2xl p-6 sm:p-8 border-rose-500/35">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-lg font-semibold jb-text-primary">
              Scan Could Not Complete
            </h2>
            <p className="mt-1.5 text-sm jb-text-secondary leading-relaxed">{scanError}</p>
            <p className="mt-2 text-xs jb-text-muted">
              No fabricated signal is shown when validation or an analysis service fails.
            </p>
            <button
              type="button"
              onClick={onScanNow}
              className="mt-4 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#03100a] text-xs font-semibold transition cursor-pointer"
            >
              Retry Scan
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!record) {
    return (
      <div className="jb-panel rounded-2xl p-8 sm:p-10 text-center">
        <div className="mx-auto mb-4 w-12 h-12 rounded-2xl bg-emerald-500/12 flex items-center justify-center text-emerald-400">
          <Activity className="w-6 h-6" />
        </div>
        <h2 className="font-display text-xl font-semibold jb-text-primary">
          Ready for Manual Analysis
        </h2>
        <p className="mt-2 max-w-lg mx-auto text-sm jb-text-secondary leading-relaxed">
          Review the loaded candles above, then press <span className="font-semibold jb-text-primary">Scan Now</span> to validate data quality, calculate EMA/RSI/MACD/Bollinger indicators, run Gemini AI reasoning, and fuse both readings.
        </p>
        <div className="mt-5 flex items-center justify-center gap-3 text-xs jb-text-muted">
          <span>Default mode: Manual</span>
          <span aria-hidden="true">·</span>
          <span>Engines: Technical + AI Fusion</span>
        </div>
        <button
          type="button"
          onClick={onScanNow}
          disabled={isScanning}
          className="mt-6 px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#03100a] text-sm font-semibold transition cursor-pointer"
        >
          {isScanning ? 'Scanning...' : 'Scan Now'}
        </button>
      </div>
    );
  }

  const meta = getBiasMeta(record.fusion.bias);
  const BiasIcon = meta.icon;
  const decimals = getPriceDecimals(record.asset, record.lastPrice);
  const tech = record.technical;
  const ai = record.ai;

  return (
    <div className="space-y-5">
      {scanError && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-300 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{scanError}</span>
        </div>
      )}

      {/* Primary Signal Fusion Result Card */}
      <section className="jb-panel rounded-2xl p-5 sm:p-7">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b jb-border">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs jb-text-muted">
              <span className="font-semibold jb-text-primary">{record.asset}</span>
              <span aria-hidden="true">·</span>
              <span>{record.timeframe}</span>
              <span aria-hidden="true">·</span>
              <span>{record.dataSourceLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">
                {new Date(record.timestamp).toLocaleString()}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-base sm:text-lg font-display font-bold ${meta.bg} ${meta.color}`}
              >
                <BiasIcon className="w-5 h-5" />
                <span>{record.fusion.bias}</span>
              </div>
              <span className="text-sm font-mono-num jb-text-secondary">
                Last {record.lastPrice.toFixed(decimals)}
              </span>
            </div>

            <p className="text-sm jb-text-primary font-medium">{record.fusion.headline}</p>
            <p className="text-xs sm:text-sm jb-text-secondary leading-relaxed max-w-3xl">
              {record.fusion.agreementSummary}
            </p>
          </div>

          {/* Model Assessment Confidence Score */}
          <div className="lg:w-64 shrink-0 pt-2 lg:pt-0 lg:border-l lg:jb-border lg:pl-6">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs jb-text-muted">AI Confidence Assessment</span>
              <span className={`font-mono-num text-2xl font-bold ${meta.color}`}>
                {record.fusion.confidenceScore}%
              </span>
            </div>
            <div className="mt-2 h-2 w-full rounded-full jb-muted-surface overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${meta.bar}`}
                style={{ width: `${record.fusion.confidenceScore}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] leading-relaxed jb-text-muted">
              Model assessment score — not a verified probability of winning.
              {record.fusion.confidenceScore < confidenceThreshold && (
                <span className="block mt-1 text-amber-400">
                  Below your {confidenceThreshold}% display threshold.
                </span>
              )}
            </p>
          </div>
        </div>

        {/* Technical vs AI Comparison Strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-5">
          <div>
            <div className="text-xs jb-text-muted mb-1">Technical Engine</div>
            <div className="text-sm font-semibold jb-text-primary">
              {tech.bias === 'INSUFFICIENT' ? 'INSUFFICIENT DATA' : `${tech.bias} (${tech.confidenceScore}%)`}
            </div>
            <p className="mt-1.5 text-xs jb-text-secondary leading-relaxed">{tech.summary}</p>
          </div>

          <div>
            <div className="text-xs jb-text-muted mb-1">Gemini AI Engine</div>
            <div className="text-sm font-semibold jb-text-primary">
              {ai ? `${ai.bias} (${ai.confidenceScore}%)` : 'Not Run / Unavailable'}
            </div>
            <p className="mt-1.5 text-xs jb-text-secondary leading-relaxed">
              {ai
                ? ai.simpleReasoning
                : record.aiError
                  ? record.aiError
                  : 'Bypassed in Technical-only mode or paused due to poor data quality.'}
            </p>
          </div>

          <div>
            <div className="text-xs jb-text-muted mb-1">Data Quality & Uncertainty</div>
            <div className="flex items-center gap-2 text-sm font-semibold jb-text-primary">
              <span>Data: {tech.dataQuality.level} ({tech.dataQuality.score}/100)</span>
              <span aria-hidden="true">·</span>
              <span>Uncertainty: {record.fusion.uncertaintyLevel}</span>
            </div>
            <p className="mt-1.5 text-xs jb-text-secondary leading-relaxed">
              {tech.dataQuality.issues.length > 0
                ? tech.dataQuality.issues[0]
                : `${record.candleCount} validated candles with clean OHLC structure.`}
            </p>
          </div>
        </div>

        {/* Educational disclaimer footer inside result card */}
        <div className="mt-5 pt-4 border-t jb-border flex items-start gap-2.5 text-[11px] jb-text-muted leading-relaxed">
          <ShieldAlert className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
          <span>{record.fusion.disclaimer}</span>
        </div>
      </section>

      {/* Detailed Indicator Breakdown Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* EMA Trend */}
        <div className="jb-surface rounded-xl p-4">
          <div className="text-xs jb-text-muted">EMA Trend ({tech.ema.fastPeriod}/{tech.ema.midPeriod}/{tech.ema.slowPeriod})</div>
          <div className="mt-1.5 text-sm font-semibold jb-text-primary">{tech.ema.trend}</div>
          <div className="mt-2.5 space-y-1 font-mono-num text-xs">
            <div className="flex justify-between">
              <span className="jb-text-muted">EMA {tech.ema.fastPeriod}</span>
              <span className="text-emerald-400">{tech.ema.fast?.toFixed(decimals) ?? '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="jb-text-muted">EMA {tech.ema.midPeriod}</span>
              <span className="text-sky-400">{tech.ema.mid?.toFixed(decimals) ?? '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="jb-text-muted">EMA {tech.ema.slowPeriod}</span>
              <span className="text-amber-400">{tech.ema.slow?.toFixed(decimals) ?? '—'}</span>
            </div>
          </div>
        </div>

        {/* RSI Reading */}
        <div className="jb-surface rounded-xl p-4">
          <div className="text-xs jb-text-muted">RSI ({tech.rsi.period})</div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="font-mono-num text-lg font-bold jb-text-primary">
              {tech.rsi.value !== null ? tech.rsi.value.toFixed(1) : '—'}
            </span>
            <span className="text-xs jb-text-secondary">{tech.rsi.zone} · {tech.rsi.slope}</span>
          </div>
          <div className="mt-3 h-1.5 rounded-full jb-muted-surface relative overflow-hidden">
            <div
              className="h-full bg-emerald-400 rounded-full"
              style={{ width: `${Math.max(0, Math.min(100, tech.rsi.value ?? 50))}%` }}
            />
          </div>
          <div className="mt-1.5 flex justify-between text-[10px] font-mono-num jb-text-muted">
            <span>30 Oversold</span>
            <span>50</span>
            <span>70 Overbought</span>
          </div>
        </div>

        {/* MACD Status */}
        <div className="jb-surface rounded-xl p-4">
          <div className="text-xs jb-text-muted">MACD Status</div>
          <div className="mt-1.5 text-sm font-semibold jb-text-primary">{tech.macd.status}</div>
          <div className="mt-2.5 space-y-1 font-mono-num text-xs">
            <div className="flex justify-between">
              <span className="jb-text-muted">MACD Line</span>
              <span className="jb-text-primary">{tech.macd.line?.toFixed(5) ?? '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="jb-text-muted">Signal Line</span>
              <span className="jb-text-primary">{tech.macd.signal?.toFixed(5) ?? '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="jb-text-muted">Histogram</span>
              <span
                className={
                  (tech.macd.histogram ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }
              >
                {tech.macd.histogram?.toFixed(5) ?? '—'}
              </span>
            </div>
          </div>
        </div>

        {/* Volatility & Bollinger */}
        <div className="jb-surface rounded-xl p-4">
          <div className="text-xs jb-text-muted">Volatility & Bollinger</div>
          <div className="mt-1.5 text-sm font-semibold jb-text-primary">
            {tech.volatility.level} Volatility
            {tech.bollinger.squeeze ? ' · Squeeze' : ''}
          </div>
          <div className="mt-2.5 space-y-1 text-xs">
            <div className="flex justify-between font-mono-num">
              <span className="jb-text-muted">ATR (14)</span>
              <span className="jb-text-primary">
                {tech.volatility.atrPct !== null ? `${tech.volatility.atrPct.toFixed(2)}%` : '—'}
              </span>
            </div>
            <div className="flex justify-between font-mono-num">
              <span className="jb-text-muted">Band Width</span>
              <span className="jb-text-primary">
                {tech.bollinger.bandwidthPct !== null
                  ? `${tech.bollinger.bandwidthPct.toFixed(2)}%`
                  : '—'}
              </span>
            </div>
            <div className="jb-text-secondary text-[11px] pt-0.5">{tech.bollinger.position}</div>
          </div>
        </div>
      </section>

      {/* Support/Resistance & Candlestick Patterns */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jb-surface rounded-xl p-5">
          <h3 className="font-display text-sm font-semibold jb-text-primary mb-3">
            Support & Resistance Levels
          </h3>
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <div className="jb-text-muted mb-2">Support Zones</div>
              {tech.supportLevels.length === 0 ? (
                <p className="jb-text-muted">No clear pivot support nearby.</p>
              ) : (
                <ul className="space-y-1.5 font-mono-num">
                  {tech.supportLevels.map((lvl, idx) => (
                    <li key={idx} className="flex items-center justify-between py-1 border-b jb-border last:border-0">
                      <span className="text-emerald-400 font-medium">{lvl.price.toFixed(decimals)}</span>
                      <span className="jb-text-muted">{lvl.touches} touches · {lvl.strength}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <div className="jb-text-muted mb-2">Resistance Zones</div>
              {tech.resistanceLevels.length === 0 ? (
                <p className="jb-text-muted">No clear pivot resistance nearby.</p>
              ) : (
                <ul className="space-y-1.5 font-mono-num">
                  {tech.resistanceLevels.map((lvl, idx) => (
                    <li key={idx} className="flex items-center justify-between py-1 border-b jb-border last:border-0">
                      <span className="text-rose-400 font-medium">{lvl.price.toFixed(decimals)}</span>
                      <span className="jb-text-muted">{lvl.touches} touches · {lvl.strength}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        <div className="jb-surface rounded-xl p-5">
          <h3 className="font-display text-sm font-semibold jb-text-primary mb-3">
            Detected Candlestick Patterns
          </h3>
          {tech.patterns.length === 0 ? (
            <p className="text-xs jb-text-muted">
              No textbook reversal or engulfing patterns detected in the most recent candles.
            </p>
          ) : (
            <ul className="divide-y jb-border">
              {tech.patterns.slice(0, 4).map((p, idx) => (
                <li key={`${p.name}-${idx}`} className="py-2 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold jb-text-primary">{p.name}</span>
                    <span
                      className={
                        p.sentiment === 'BULLISH'
                          ? 'text-emerald-400'
                          : p.sentiment === 'BEARISH'
                            ? 'text-rose-400'
                            : 'text-amber-400'
                      }
                    >
                      {p.sentiment} · {p.strength}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] jb-text-secondary leading-relaxed">
                    {p.description}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Deep Gemini AI Explanation Card (when available) */}
      {ai && (
        <section className="jb-panel rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b jb-border">
            <div className="flex items-center gap-2">
              <BrainCircuit className="w-4 h-4 text-emerald-400" />
              <h3 className="font-display text-sm font-semibold jb-text-primary">
                Gemini AI Educational Chart Reasoning
              </h3>
            </div>
            <span className="text-xs jb-text-muted font-mono-num">
              Uncertainty: {ai.marketUncertainty}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4 pt-4 text-xs leading-relaxed">
            <div>
              <div className="font-semibold jb-text-primary mb-1">Market Structure</div>
              <p className="jb-text-secondary">{ai.marketStructure}</p>
            </div>
            <div>
              <div className="font-semibold jb-text-primary mb-1">Bullish & Bearish Context</div>
              <p className="jb-text-secondary">
                <strong className="text-emerald-400 font-medium">Bullish:</strong> {ai.bullishContext}{' '}
                <strong className="text-rose-400 font-medium">Bearish:</strong> {ai.bearishContext}
              </p>
            </div>
            <div>
              <div className="font-semibold jb-text-primary mb-1">Continuation vs Reversal</div>
              <p className="jb-text-secondary">
                {ai.trendContinuation} {ai.possibleReversal}
              </p>
            </div>
            <div>
              <div className="font-semibold jb-text-primary mb-1">Indicator Agreement & Conflicts</div>
              <p className="jb-text-secondary">
                {ai.indicatorAgreement} <strong className="text-amber-400 font-medium">Conflicts:</strong> {ai.indicatorConflicts}
              </p>
            </div>
            <div>
              <div className="font-semibold jb-text-primary mb-1">Candlestick & Volatility Notes</div>
              <p className="jb-text-secondary">
                {ai.patternCommentary} {ai.volatilityAssessment}
              </p>
            </div>
            <div>
              <div className="font-semibold jb-text-primary mb-1">Data Quality & Uncertainty</div>
              <p className="jb-text-secondary">
                {ai.dataQualityAssessment} {ai.uncertaintyExplanation}
              </p>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t jb-border flex items-start gap-2 text-[11px] jb-text-muted">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-400" />
            <span>{ai.educationalDisclaimer}</span>
          </div>
        </section>
      )}
    </div>
  );
}
