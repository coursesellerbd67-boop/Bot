import { useMemo, useState, useRef, type PointerEvent } from 'react';
import type {
  Candle,
  CandlestickPattern,
  IndicatorConfig,
  PriceLevel,
  TechnicalSeries,
} from '../lib/types.ts';
import { getPriceDecimals } from '../lib/demoData.ts';

interface CandlestickChartProps {
  candles: Candle[];
  series: TechnicalSeries;
  indicatorConfig: IndicatorConfig;
  asset: string;
  supportLevels: PriceLevel[];
  resistanceLevels: PriceLevel[];
  patterns: CandlestickPattern[];
  isScanning: boolean;
}

export function CandlestickChart({
  candles,
  series,
  indicatorConfig,
  asset,
  supportLevels,
  resistanceLevels,
  patterns,
  isScanning,
}: CandlestickChartProps) {
  const [showEma, setShowEma] = useState(true);
  const [showBb, setShowBb] = useState(true);
  const [showSr, setShowSr] = useState(true);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const visibleCount = Math.min(candles.length, 88);
  const offset = candles.length - visibleCount;
  const visible = useMemo(() => candles.slice(offset), [candles, offset]);
  const decimals = getPriceDecimals(asset, candles[candles.length - 1]?.close);

  const width = 920;
  const height = 340;
  const padLeft = 14;
  const padRight = 76;
  const padTop = 20;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const { minPrice, maxPrice } = useMemo(() => {
    if (visible.length === 0) return { minPrice: 0, maxPrice: 1 };
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < visible.length; i++) {
      const c = visible[i];
      const absIdx = offset + i;
      if (c.low < lo) lo = c.low;
      if (c.high > hi) hi = c.high;
      if (showBb) {
        const bu = series.bbUpper[absIdx];
        const bl = series.bbLower[absIdx];
        if (bu !== null && bu > hi) hi = bu;
        if (bl !== null && bl < lo) lo = bl;
      }
      if (showEma) {
        const ef = series.emaFast[absIdx];
        const es = series.emaSlow[absIdx];
        if (ef !== null) {
          if (ef > hi) hi = ef;
          if (ef < lo) lo = ef;
        }
        if (es !== null) {
          if (es > hi) hi = es;
          if (es < lo) lo = es;
        }
      }
    }
    const span = Math.max(hi - lo, hi * 0.0005, 1e-6);
    return { minPrice: lo - span * 0.08, maxPrice: hi + span * 0.08 };
  }, [visible, offset, series, showBb, showEma]);

  const stepX = visible.length > 0 ? plotW / visible.length : plotW;
  const candleW = Math.max(2.4, Math.min(11, stepX * 0.64));

  const xAt = (localIdx: number) => padLeft + localIdx * stepX + stepX / 2;
  const yAt = (price: number) =>
    padTop + ((maxPrice - price) / Math.max(maxPrice - minPrice, 1e-9)) * plotH;

  const buildLinePath = (arr: (number | null)[]) => {
    const segs: string[] = [];
    let drawing = false;
    for (let i = 0; i < visible.length; i++) {
      const val = arr[offset + i];
      if (val === null || val === undefined || !Number.isFinite(val)) {
        drawing = false;
        continue;
      }
      const x = xAt(i).toFixed(1);
      const y = yAt(val).toFixed(1);
      segs.push(drawing ? `L${x},${y}` : `M${x},${y}`);
      drawing = true;
    }
    return segs.join(' ');
  };

  const bbBandPath = useMemo(() => {
    if (!showBb) return '';
    const upperPts: string[] = [];
    const lowerPts: string[] = [];
    for (let i = 0; i < visible.length; i++) {
      const u = series.bbUpper[offset + i];
      const l = series.bbLower[offset + i];
      if (u === null || l === null) continue;
      upperPts.push(`${xAt(i).toFixed(1)},${yAt(u).toFixed(1)}`);
      lowerPts.unshift(`${xAt(i).toFixed(1)},${yAt(l).toFixed(1)}`);
    }
    if (upperPts.length < 2) return '';
    return `M${upperPts.join(' L')} L${lowerPts.join(' L')} Z`;
  }, [showBb, visible, offset, series, minPrice, maxPrice]);

  const yTicks = useMemo(() => {
    const count = 5;
    return Array.from({ length: count }, (_, i) => {
      const ratio = i / (count - 1);
      const price = maxPrice - ratio * (maxPrice - minPrice);
      return { price, y: yAt(price) };
    });
  }, [minPrice, maxPrice]);

  const patternByLocalIdx = useMemo(() => {
    const map = new Map<number, CandlestickPattern>();
    for (const p of patterns) {
      const local = p.index - offset;
      if (local >= 0 && local < visible.length) {
        map.set(local, p);
      }
    }
    return map;
  }, [patterns, offset, visible.length]);

  const handlePointer = (e: PointerEvent<SVGSVGElement>) => {
    if (!svgRef.current || visible.length === 0) return;
    const rect = svgRef.current.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    const rawIdx = Math.floor((relX - padLeft) / stepX);
    if (rawIdx >= 0 && rawIdx < visible.length) {
      setHoverIdx(rawIdx);
    } else {
      setHoverIdx(null);
    }
  };

  const activeIdx = hoverIdx !== null && hoverIdx < visible.length ? hoverIdx : visible.length - 1;
  const activeCandle = visible[activeIdx];
  const activeAbsIdx = offset + activeIdx;

  const formatTime = (ts: number) =>
    new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="jb-panel rounded-2xl overflow-hidden">
      {/* Chart toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b jb-border">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono-num">
          {activeCandle ? (
            <>
              <span className="jb-text-muted">
                {formatTime(activeCandle.timestamp)}
              </span>
              <span>
                <span className="jb-text-muted">O </span>
                <span className="jb-text-primary">{activeCandle.open.toFixed(decimals)}</span>
              </span>
              <span>
                <span className="jb-text-muted">H </span>
                <span className="jb-text-primary">{activeCandle.high.toFixed(decimals)}</span>
              </span>
              <span>
                <span className="jb-text-muted">L </span>
                <span className="jb-text-primary">{activeCandle.low.toFixed(decimals)}</span>
              </span>
              <span>
                <span className="jb-text-muted">C </span>
                <span
                  className={
                    activeCandle.close >= activeCandle.open
                      ? 'text-emerald-400 font-semibold'
                      : 'text-rose-400 font-semibold'
                  }
                >
                  {activeCandle.close.toFixed(decimals)}
                </span>
              </span>
              {showEma && series.emaFast[activeAbsIdx] !== null && (
                <span className="text-emerald-400 hidden sm:inline">
                  EMA{indicatorConfig.emaFast}: {series.emaFast[activeAbsIdx]!.toFixed(decimals)}
                </span>
              )}
              {showEma && series.emaMid[activeAbsIdx] !== null && (
                <span className="text-sky-400 hidden md:inline">
                  EMA{indicatorConfig.emaMid}: {series.emaMid[activeAbsIdx]!.toFixed(decimals)}
                </span>
              )}
              {showEma && series.emaSlow[activeAbsIdx] !== null && (
                <span className="text-amber-400 hidden lg:inline">
                  EMA{indicatorConfig.emaSlow}: {series.emaSlow[activeAbsIdx]!.toFixed(decimals)}
                </span>
              )}
            </>
          ) : (
            <span className="jb-text-muted">No candle data loaded</span>
          )}
        </div>

        {/* Overlay toggles */}
        <div className="flex items-center gap-1 p-0.5 rounded-lg jb-muted-surface">
          <button
            type="button"
            onClick={() => setShowEma((v) => !v)}
            className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition whitespace-nowrap shrink-0 cursor-pointer ${
              showEma
                ? 'bg-emerald-500/20 text-emerald-400'
                : 'jb-text-muted hover:jb-text-primary'
            }`}
          >
            EMA
          </button>
          <button
            type="button"
            onClick={() => setShowBb((v) => !v)}
            className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition whitespace-nowrap shrink-0 cursor-pointer ${
              showBb
                ? 'bg-emerald-500/20 text-emerald-400'
                : 'jb-text-muted hover:jb-text-primary'
            }`}
          >
            Bollinger
          </button>
          <button
            type="button"
            onClick={() => setShowSr((v) => !v)}
            className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition whitespace-nowrap shrink-0 cursor-pointer ${
              showSr
                ? 'bg-emerald-500/20 text-emerald-400'
                : 'jb-text-muted hover:jb-text-primary'
            }`}
          >
            S/R
          </button>
        </div>
      </div>

      {/* Interactive SVG Canvas */}
      <div className="relative select-none" style={{ backgroundColor: 'var(--chart-bg)' }}>
        {/* Neon-green scanning sweep overlay */}
        {isScanning && (
          <div className="absolute inset-0 z-10 pointer-events-none overflow-hidden">
            <div
              className="jb-scan-beam h-full w-1/3"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(16,185,129,0.08) 45%, rgba(52,211,153,0.34) 50%, rgba(16,185,129,0.08) 55%, transparent 100%)',
                borderRight: '2px solid rgba(52,211,153,0.75)',
              }}
            />
            <div className="absolute inset-x-0 top-3 flex justify-center">
              <div className="px-4 py-1.5 rounded-full bg-[#06150e]/90 border border-emerald-400/50 text-xs font-medium text-emerald-300 shadow-lg">
                Scanning chart structure, indicators, and AI reasoning...
              </div>
            </div>
          </div>
        )}

        {visible.length === 0 ? (
          <div className="h-[300px] flex items-center justify-center text-sm jb-text-muted">
            Select a demo scenario or import a valid CSV candle file to render the chart.
          </div>
        ) : (
          <svg
            ref={svgRef}
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-[270px] sm:h-[330px] touch-pan-y"
            onPointerMove={handlePointer}
            onPointerDown={handlePointer}
            onPointerLeave={() => setHoverIdx(null)}
            role="img"
            aria-label={`${asset} candlestick chart with technical overlays`}
          >
            {/* Horizontal gridlines + Y labels */}
            {yTicks.map((t, i) => (
              <g key={i}>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={t.y}
                  y2={t.y}
                  stroke="var(--chart-grid)"
                  strokeWidth="1"
                />
                <text
                  x={width - padRight + 8}
                  y={t.y + 4}
                  fontSize="10.5"
                  fill="var(--text-muted)"
                  fontFamily="var(--font-mono)"
                >
                  {t.price.toFixed(decimals)}
                </text>
              </g>
            ))}

            {/* X-axis timestamps */}
            {visible.map((c, i) => {
              const stride = Math.max(1, Math.floor(visible.length / 7));
              if (i % stride !== 0 && i !== visible.length - 1) return null;
              return (
                <text
                  key={c.timestamp}
                  x={xAt(i)}
                  y={height - 10}
                  textAnchor="middle"
                  fontSize="10"
                  fill="var(--text-muted)"
                  fontFamily="var(--font-mono)"
                >
                  {formatTime(c.timestamp)}
                </text>
              );
            })}

            {/* Support & Resistance dashed lines */}
            {showSr &&
              resistanceLevels.slice(0, 2).map((lvl, idx) => {
                if (lvl.price < minPrice || lvl.price > maxPrice) return null;
                const y = yAt(lvl.price);
                return (
                  <g key={`r-${idx}`}>
                    <line
                      x1={padLeft}
                      x2={width - padRight}
                      y1={y}
                      y2={y}
                      stroke="#fb7185"
                      strokeOpacity="0.45"
                      strokeWidth="1"
                      strokeDasharray="5 4"
                    />
                    <text
                      x={padLeft + 6}
                      y={y - 4}
                      fontSize="9.5"
                      fill="#fb7185"
                      fontFamily="var(--font-mono)"
                    >
                      R {lvl.price.toFixed(decimals)}
                    </text>
                  </g>
                );
              })}

            {showSr &&
              supportLevels.slice(0, 2).map((lvl, idx) => {
                if (lvl.price < minPrice || lvl.price > maxPrice) return null;
                const y = yAt(lvl.price);
                return (
                  <g key={`s-${idx}`}>
                    <line
                      x1={padLeft}
                      x2={width - padRight}
                      y1={y}
                      y2={y}
                      stroke="#34d399"
                      strokeOpacity="0.48"
                      strokeWidth="1"
                      strokeDasharray="5 4"
                    />
                    <text
                      x={padLeft + 6}
                      y={y + 11}
                      fontSize="9.5"
                      fill="#34d399"
                      fontFamily="var(--font-mono)"
                    >
                      S {lvl.price.toFixed(decimals)}
                    </text>
                  </g>
                );
              })}

            {/* Bollinger Bands shaded envelope */}
            {showBb && bbBandPath && (
              <>
                <path d={bbBandPath} fill="#10b981" fillOpacity="0.06" />
                <path
                  d={buildLinePath(series.bbUpper)}
                  fill="none"
                  stroke="#34d399"
                  strokeOpacity="0.32"
                  strokeWidth="1"
                />
                <path
                  d={buildLinePath(series.bbLower)}
                  fill="none"
                  stroke="#34d399"
                  strokeOpacity="0.32"
                  strokeWidth="1"
                />
              </>
            )}

            {/* Candlesticks */}
            {visible.map((c, i) => {
              const cx = xAt(i);
              const isBull = c.close >= c.open;
              const color = isBull ? '#10b981' : '#f43f5e';
              const topBody = yAt(Math.max(c.open, c.close));
              const botBody = yAt(Math.min(c.open, c.close));
              const bodyH = Math.max(1.5, botBody - topBody);
              const pat = patternByLocalIdx.get(i);

              return (
                <g key={c.timestamp}>
                  <line
                    x1={cx}
                    x2={cx}
                    y1={yAt(c.high)}
                    y2={yAt(c.low)}
                    stroke={color}
                    strokeWidth="1.25"
                  />
                  <rect
                    x={cx - candleW / 2}
                    y={topBody}
                    width={candleW}
                    height={bodyH}
                    rx="1"
                    fill={color}
                    fillOpacity={isBull ? 0.92 : 0.88}
                  />
                  {pat && (
                    <g>
                      <circle
                        cx={cx}
                        cy={pat.sentiment === 'BEARISH' ? yAt(c.high) - 10 : yAt(c.low) + 10}
                        r="3.2"
                        fill={
                          pat.sentiment === 'BULLISH'
                            ? '#34d399'
                            : pat.sentiment === 'BEARISH'
                              ? '#fb7185'
                              : '#fbbf24'
                        }
                      />
                    </g>
                  )}
                </g>
              );
            })}

            {/* EMA Lines */}
            {showEma && (
              <>
                <path
                  d={buildLinePath(series.emaSlow)}
                  fill="none"
                  stroke="#fbbf24"
                  strokeWidth="1.4"
                  strokeOpacity="0.88"
                />
                <path
                  d={buildLinePath(series.emaMid)}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="1.4"
                  strokeOpacity="0.9"
                />
                <path
                  d={buildLinePath(series.emaFast)}
                  fill="none"
                  stroke="#34d399"
                  strokeWidth="1.6"
                />
              </>
            )}

            {/* Hover crosshair */}
            {hoverIdx !== null && visible[hoverIdx] && (
              <g pointerEvents="none">
                <line
                  x1={xAt(hoverIdx)}
                  x2={xAt(hoverIdx)}
                  y1={padTop}
                  y2={height - padBottom}
                  stroke="rgba(52,211,153,0.45)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={yAt(visible[hoverIdx].close)}
                  y2={yAt(visible[hoverIdx].close)}
                  stroke="rgba(52,211,153,0.38)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <rect
                  x={width - padRight + 2}
                  y={yAt(visible[hoverIdx].close) - 9}
                  width={padRight - 6}
                  height={18}
                  rx="4"
                  fill="#10b981"
                />
                <text
                  x={width - padRight + 6}
                  y={yAt(visible[hoverIdx].close) + 4}
                  fontSize="10"
                  fontWeight="600"
                  fill="#03100a"
                  fontFamily="var(--font-mono)"
                >
                  {visible[hoverIdx].close.toFixed(decimals)}
                </text>
              </g>
            )}
          </svg>
        )}
      </div>
    </div>
  );
}
