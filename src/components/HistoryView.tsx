import { useMemo, useState } from 'react';
import { Download, Trash2, Search, Eye, X, History } from 'lucide-react';
import type { MarketBias, ScanRecord } from '../lib/types.ts';
import { historyToCsv } from '../lib/csv.ts';

interface HistoryViewProps {
  records: ScanRecord[];
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

export function HistoryView({ records, onDelete, onClearAll }: HistoryViewProps) {
  const [query, setQuery] = useState('');
  const [biasFilter, setBiasFilter] = useState<'ALL' | MarketBias>('ALL');
  const [selected, setSelected] = useState<ScanRecord | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((r) => {
      if (biasFilter !== 'ALL' && r.fusion.bias !== biasFilter) return false;
      if (!q) return true;
      return (
        r.asset.toLowerCase().includes(q) ||
        r.timeframe.toLowerCase().includes(q) ||
        r.fusion.bias.toLowerCase().includes(q) ||
        r.fusion.explanation.toLowerCase().includes(q)
      );
    });
  }, [records, query, biasFilter]);

  function handleExportCsv() {
    if (records.length === 0) return;
    const csv = historyToCsv(filtered.length > 0 ? filtered : records);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jubayrix-educational-history-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="jb-panel rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold jb-text-primary">
            Educational Analysis History
          </h2>
          <p className="text-xs jb-text-secondary mt-0.5">
            Local archive of previous manual scans ({records.length} stored). Archived analyses are research notes, not verified profitable trades.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={records.length === 0}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg jb-surface text-xs font-medium jb-text-primary hover:border-emerald-500/40 disabled:opacity-45 transition whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>Export CSV</span>
          </button>

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              disabled={records.length === 0}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs font-medium text-rose-400 hover:bg-rose-500/18 disabled:opacity-45 transition whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear History</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                }}
                className="px-3 py-2 rounded-lg bg-rose-500 text-white text-xs font-semibold hover:bg-rose-400 transition whitespace-nowrap cursor-pointer"
              >
                Confirm Clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-2.5 py-2 rounded-lg jb-surface text-xs jb-text-secondary hover:jb-text-primary transition whitespace-nowrap cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 jb-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by asset, timeframe, or explanation..."
            className="w-full pl-10 pr-4 py-2 rounded-xl jb-surface text-xs jb-text-primary placeholder:jb-text-muted focus:outline-none focus:border-emerald-400"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl jb-muted-surface overflow-x-auto">
          {(['ALL', 'BULLISH BIAS', 'BEARISH BIAS', 'NEUTRAL / WAIT', 'INSUFFICIENT DATA'] as const).map(
            (opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setBiasFilter(opt)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-medium transition whitespace-nowrap shrink-0 cursor-pointer ${
                  biasFilter === opt
                    ? 'bg-emerald-500 text-[#03100a]'
                    : 'jb-text-secondary hover:jb-text-primary'
                }`}
              >
                {opt === 'ALL' ? 'All' : opt.replace(' BIAS', '').replace(' / WAIT', '')}
              </button>
            ),
          )}
        </div>
      </div>

      {/* Table / Empty state */}
      {records.length === 0 ? (
        <div className="jb-panel rounded-2xl p-10 text-center">
          <History className="w-8 h-8 mx-auto text-emerald-400/70 mb-3" />
          <h3 className="font-display text-base font-semibold jb-text-primary">No Analyses Yet</h3>
          <p className="mt-1 text-xs jb-text-secondary">
            Return to the Dashboard and run a manual scan to build your local educational research log.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="jb-panel rounded-2xl p-8 text-center text-xs jb-text-muted">
          No records match the current search or filter.
        </div>
      ) : (
        <div className="jb-panel rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b jb-border jb-muted-surface">
                <tr className="jb-text-muted font-medium">
                  <th className="py-3 px-4 whitespace-nowrap">Timestamp</th>
                  <th className="py-3 px-4 whitespace-nowrap">Asset</th>
                  <th className="py-3 px-4 whitespace-nowrap">Timeframe</th>
                  <th className="py-3 px-4 whitespace-nowrap">Educational Bias</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Assessment</th>
                  <th className="py-3 px-4 hidden lg:table-cell">Summary</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y jb-border">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-emerald-500/5 transition">
                    <td className="py-3 px-4 font-mono-num jb-text-secondary whitespace-nowrap">
                      {new Date(r.timestamp).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-semibold jb-text-primary whitespace-nowrap">
                      {r.asset}
                    </td>
                    <td className="py-3 px-4 font-mono-num jb-text-secondary whitespace-nowrap">
                      {r.timeframe}
                    </td>
                    <td
                      className={`py-3 px-4 font-semibold whitespace-nowrap ${
                        r.fusion.bias === 'BULLISH BIAS'
                          ? 'text-emerald-400'
                          : r.fusion.bias === 'BEARISH BIAS'
                            ? 'text-rose-400'
                            : r.fusion.bias === 'NEUTRAL / WAIT'
                              ? 'text-amber-400'
                              : 'text-slate-400'
                      }`}
                    >
                      {r.fusion.bias}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-right jb-text-primary whitespace-nowrap">
                      {r.fusion.confidenceScore}%
                    </td>
                    <td className="py-3 px-4 hidden lg:table-cell jb-text-secondary max-w-xs truncate">
                      {r.fusion.headline}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSelected(r)}
                          aria-label="View analysis details"
                          className="p-1.5 rounded-lg jb-text-secondary hover:text-emerald-400 hover:bg-emerald-500/10 transition cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(r.id)}
                          aria-label="Delete record"
                          className="p-1.5 rounded-lg jb-text-secondary hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl jb-surface p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b jb-border">
              <div>
                <div className="text-xs jb-text-muted font-mono-num">
                  {selected.asset} · {selected.timeframe} · {new Date(selected.timestamp).toLocaleString()}
                </div>
                <h3 className="mt-1 font-display text-xl font-bold jb-text-primary">
                  {selected.fusion.bias}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close detail view"
                className="p-2 rounded-lg jb-text-muted hover:jb-text-primary transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono-num">
              <div>
                <div className="jb-text-muted font-sans">Assessment</div>
                <div className="font-semibold jb-text-primary mt-0.5">{selected.fusion.confidenceScore}%</div>
              </div>
              <div>
                <div className="jb-text-muted font-sans">RSI</div>
                <div className="font-semibold jb-text-primary mt-0.5">
                  {selected.technical.rsi.value?.toFixed(1) ?? '—'}
                </div>
              </div>
              <div>
                <div className="jb-text-muted font-sans">EMA Trend</div>
                <div className="font-semibold jb-text-primary mt-0.5">{selected.technical.ema.trend}</div>
              </div>
              <div>
                <div className="jb-text-muted font-sans">Data Quality</div>
                <div className="font-semibold jb-text-primary mt-0.5">{selected.technical.dataQuality.level}</div>
              </div>
            </div>

            <div className="space-y-3 text-xs leading-relaxed">
              <div>
                <div className="font-semibold jb-text-primary mb-1">Signal Fusion Explanation</div>
                <p className="jb-text-secondary">{selected.fusion.explanation}</p>
              </div>
              {selected.ai && (
                <div>
                  <div className="font-semibold jb-text-primary mb-1">AI Market Structure Note</div>
                  <p className="jb-text-secondary">{selected.ai.marketStructure}</p>
                </div>
              )}
              <div className="pt-3 border-t jb-border text-[11px] jb-text-muted">
                {selected.fusion.disclaimer}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
