import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Minimize2, X, ScanSearch, Loader2 } from 'lucide-react';
import type { ScanRecord, Timeframe } from '../lib/types.ts';
import { JubayrixLogo } from './JubayrixLogo.tsx';

const POS_STORAGE_KEY = 'jubayrix_widget_pos_v1';

interface FloatingWidgetProps {
  visible: boolean;
  asset: string;
  timeframe: Timeframe;
  lastRecord: ScanRecord | null;
  isScanning: boolean;
  onScanNow: () => void;
  onClose: () => void;
}

interface Pos {
  x: number;
  y: number;
}

function clampPosition(pos: Pos): Pos {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  return {
    x: Math.max(12, Math.min(vw - 88, pos.x)),
    y: Math.max(12, Math.min(vh - 96, pos.y)),
  };
}

export function FloatingWidget({
  visible,
  asset,
  timeframe,
  lastRecord,
  isScanning,
  onScanNow,
  onClose,
}: FloatingWidgetProps) {
  const [pos, setPos] = useState<Pos>(() => {
    try {
      const raw = localStorage.getItem(POS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Pos;
        if (Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
          return clampPosition(parsed);
        }
      }
    } catch {
      // Ignore storage errors
    }
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    return clampPosition({ x: vw - 104, y: vh - 170 });
  });

  const [expanded, setExpanded] = useState(false);
  const draggingRef = useRef(false);
  const movedRef = useRef(false);
  const startRef = useRef<{ px: number; py: number; ox: number; oy: number }>({
    px: 0,
    py: 0,
    ox: 0,
    oy: 0,
  });

  useEffect(() => {
    const onResize = () => setPos((prev) => clampPosition(prev));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (!visible) return null;

  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    draggingRef.current = true;
    movedRef.current = false;
    startRef.current = { px: e.clientX, py: e.clientY, ox: pos.x, oy: pos.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (!draggingRef.current) return;
    const dx = e.clientX - startRef.current.px;
    const dy = e.clientY - startRef.current.py;
    if (Math.hypot(dx, dy) > 6) movedRef.current = true;
    setPos(clampPosition({ x: startRef.current.ox + dx, y: startRef.current.oy + dy }));
  };

  const handlePointerUp = (e: PointerEvent<HTMLButtonElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if already released
    }
    if (movedRef.current) {
      try {
        localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(pos));
      } catch {
        // Ignore storage errors
      }
    } else {
      setExpanded((v) => !v);
    }
  };

  const popLeft = typeof window !== 'undefined' ? pos.x > window.innerWidth / 2 : true;
  const popTop = typeof window !== 'undefined' ? pos.y > window.innerHeight / 2 : true;

  return (
    <div
      className="fixed z-50 select-none"
      style={{
        left: `${pos.x}px`,
        top: `${pos.y}px`,
      }}
    >
      {/* Expanded floating scanner card */}
      {expanded && (
        <div
          className={`absolute ${popLeft ? 'right-0' : 'left-0'} ${
            popTop ? 'bottom-20' : 'top-20'
          } w-64 rounded-2xl border border-emerald-500/35 bg-[#07110d]/95 backdrop-blur-xl p-4 shadow-2xl text-[#edf5f1]`}
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-emerald-500/15">
            <div className="flex items-center gap-2 min-w-0">
              <JubayrixLogo size={24} />
              <div className="truncate">
                <div className="font-display text-xs font-bold tracking-tight text-white truncate">
                  JUBAYRIX TRADER
                </div>
                <div className="text-[10px] text-emerald-300/80">Manual Scanner</div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Minimize widget"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
              >
                <Minimize2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setExpanded(false);
                  onClose();
                }}
                aria-label="Close floating widget"
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="py-3 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Asset</span>
              <span className="font-mono-num text-white font-medium">{asset} · {timeframe}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Last Bias</span>
              <span
                className={`font-semibold ${
                  lastRecord?.fusion.bias === 'BULLISH BIAS'
                    ? 'text-emerald-400'
                    : lastRecord?.fusion.bias === 'BEARISH BIAS'
                      ? 'text-rose-400'
                      : lastRecord?.fusion.bias === 'NEUTRAL / WAIT'
                        ? 'text-amber-400'
                        : 'text-slate-300'
                }`}
              >
                {lastRecord?.fusion.bias ?? 'Not Scanned'}
              </span>
            </div>
            {lastRecord && (
              <div className="flex justify-between">
                <span className="text-slate-400">Assessment</span>
                <span className="font-mono-num text-emerald-300">
                  {lastRecord.fusion.confidenceScore}%
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onScanNow}
            disabled={isScanning}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-[#03100a] text-xs font-bold py-2.5 transition cursor-pointer"
          >
            {isScanning ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Scanning...</span>
              </>
            ) : (
              <>
                <ScanSearch className="w-3.5 h-3.5" />
                <span>SCAN NOW</span>
              </>
            )}
          </button>

          <p className="mt-2.5 text-[10px] leading-snug text-slate-400 text-center">
            Educational overlay only. Never clicks or accesses trading controls.
          </p>
        </div>
      )}

      {/* Draggable Circular Widget Trigger */}
      <div className="flex flex-col items-center gap-1">
        <button
          type="button"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          aria-label="Open JUBAYRIX TRADER floating scanner (draggable)"
          className="relative w-14 h-14 rounded-full bg-[#06100c] border border-emerald-400/60 flex items-center justify-center touch-none cursor-grab active:cursor-grabbing jb-widget-glow focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
        >
          {isScanning && (
            <span className="absolute inset-0 rounded-full border-2 border-emerald-400 jb-scan-ring pointer-events-none" />
          )}
          <JubayrixLogo size={36} />
        </button>
        <span className="px-2 py-0.5 rounded-md bg-black/75 border border-emerald-500/25 text-[9px] font-display font-bold tracking-wider text-emerald-300 whitespace-nowrap pointer-events-none shadow">
          JUBAYRIX TRADER
        </span>
      </div>
    </div>
  );
}
