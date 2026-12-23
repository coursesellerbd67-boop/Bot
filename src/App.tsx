import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  LayoutDashboard,
  History,
  Bookmark,
  Settings,
  BookOpen,
  LogOut,
  Menu,
  X,
  ScanSearch,
  Upload,
  RefreshCw,
  Globe,
  Loader2,
  WifiOff,
  AlertCircle,
} from 'lucide-react';
import {
  DEFAULT_APP_SETTINGS,
  type AppSettings,
  type Candle,
  type DataSourceType,
  type DemoScenarioId,
  type ScanRecord,
  type Timeframe,
} from './lib/types.ts';
import { DEMO_ASSETS, DEMO_SCENARIOS, generateDemoCandles, getPriceDecimals } from './lib/demoData.ts';
import { parseCandlesCsv } from './lib/csv.ts';
import { runTechnicalAnalysis } from './lib/technicalEngine.ts';
import { playScanTone } from './lib/sound.ts';
import { JubayrixLogo } from './components/JubayrixLogo.tsx';
import { AuthGate } from './components/AuthGate.tsx';
import { CandlestickChart } from './components/CandlestickChart.tsx';
import { ResultDashboard } from './components/ResultDashboard.tsx';
import { FloatingWidget } from './components/FloatingWidget.tsx';
import { HistoryView } from './components/HistoryView.tsx';
import { BookmarkletView } from './components/BookmarkletView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { GuideView } from './components/GuideView.tsx';

type NavTab = 'dashboard' | 'history' | 'bookmarklet' | 'settings' | 'guide';

const SETTINGS_KEY = 'jubayrix_settings_v1';
const HISTORY_KEY = 'jubayrix_history_v1';

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_APP_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_APP_SETTINGS,
      ...parsed,
      scanMode: 'manual',
      indicators: {
        ...DEFAULT_APP_SETTINGS.indicators,
        ...(parsed.indicators ?? {}),
      },
    };
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

function loadHistory(): ScanRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ScanRecord[];
    return Array.isArray(parsed) ? parsed.slice(0, 120) : [];
  } catch {
    return [];
  }
}

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'history', label: 'History', icon: History },
  { id: 'bookmarklet', label: 'Bookmarklet', icon: Bookmark },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'guide', label: 'Guide', icon: BookOpen },
];

export default function App() {
  // Auth state strictly held in React memory (never localStorage/sessionStorage)
  const [authReady, setAuthReady] = useState(false);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [sessionExpiresAt, setSessionExpiresAt] = useState<string | null>(null);
  const [setupRequired, setSetupRequired] = useState(false);
  const [authMode, setAuthMode] = useState<'env' | 'claimed' | 'unconfigured'>('unconfigured');

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  // Persisted UI preferences and local research history
  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const [history, setHistory] = useState<ScanRecord[]>(loadHistory);

  // Market data controls
  const [dataSource, setDataSource] = useState<DataSourceType>('demo');
  const [asset, setAsset] = useState<string>('EUR/USD');
  const [timeframe, setTimeframe] = useState<Timeframe>(() => loadSettings().timeframe);
  const [scenario, setScenario] = useState<DemoScenarioId>('uptrend_pullback');
  const [seedOffset, setSeedOffset] = useState(0);

  const [csvCandles, setCsvCandles] = useState<Candle[] | null>(null);
  const [csvLabel, setCsvLabel] = useState<string>('');
  const [csvWarning, setCsvWarning] = useState<string | null>(null);

  const [publicSymbol, setPublicSymbol] = useState<'BTC/USD' | 'ETH/USD' | 'SOL/USD'>('BTC/USD');
  const [publicCandles, setPublicCandles] = useState<Candle[] | null>(null);
  const [publicLabel, setPublicLabel] = useState<string>('');
  const [publicLoading, setPublicLoading] = useState(false);

  const [dataNotice, setDataNotice] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [latestRecord, setLatestRecord] = useState<ScanRecord | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync theme classes onto <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'theme-emerald');
    if (settings.theme === 'obsidian') {
      root.classList.add('dark');
    } else if (settings.theme === 'emerald') {
      root.classList.add('dark', 'theme-emerald');
    }
  }, [settings.theme]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    } catch {
      // Ignore storage errors
    }
  }, [history]);

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  // Check initial auth setup status
  useEffect(() => {
    let active = true;
    fetch('/api/auth/status')
      .then((r) => r.json())
      .then((data: { setupRequired?: boolean; authMode?: 'env' | 'claimed' | 'unconfigured' }) => {
        if (!active) return;
        setSetupRequired(Boolean(data.setupRequired));
        setAuthMode(data.authMode ?? 'unconfigured');
      })
      .catch(() => {
        // Leave default state so login screen renders gracefully
      })
      .finally(() => {
        if (active) setAuthReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Compute active candles and labels
  const demoCandles = useMemo(
    () => generateDemoCandles(asset, timeframe, scenario, 96, seedOffset),
    [asset, timeframe, scenario, seedOffset],
  );

  const activeCandles: Candle[] = useMemo(() => {
    if (dataSource === 'csv') return csvCandles ?? [];
    if (dataSource === 'public_api') return publicCandles ?? [];
    return demoCandles;
  }, [dataSource, csvCandles, publicCandles, demoCandles]);

  const activeAssetLabel =
    dataSource === 'public_api'
      ? publicSymbol
      : dataSource === 'csv'
        ? csvLabel || 'CSV Dataset'
        : asset;

  const activeSourceLabel =
    dataSource === 'public_api'
      ? publicLabel || 'CoinGecko Public API'
      : dataSource === 'csv'
        ? csvLabel
          ? `CSV Import (${csvLabel})`
          : 'CSV Import'
        : `Synthetic Demo · ${DEMO_SCENARIOS.find((s) => s.id === scenario)?.label ?? scenario}`;

  // Live technical calculation strictly for crisp chart overlays
  const chartTechnical = useMemo(
    () => runTechnicalAnalysis(activeCandles, settings.indicators),
    [activeCandles, settings.indicators],
  );

  const handleLogout = useCallback(async () => {
    if (authToken) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        });
      } catch {
        // Continue clearing client state
      }
    }
    setAuthToken(null);
    setSessionExpiresAt(null);
    setScanError(null);
    // Refresh auth status in case server restarted
    try {
      const r = await fetch('/api/auth/status');
      const d = (await r.json()) as { setupRequired?: boolean; authMode?: 'env' | 'claimed' | 'unconfigured' };
      setSetupRequired(Boolean(d.setupRequired));
      setAuthMode(d.authMode ?? 'unconfigured');
    } catch {
      // Ignore
    }
  }, [authToken]);

  const handleRevokeAll = useCallback(async () => {
    if (authToken) {
      try {
        await fetch('/api/auth/revoke-all', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        });
      } catch {
        // Ignore
      }
    }
    setAuthToken(null);
    setSessionExpiresAt(null);
  }, [authToken]);

  // CSV Import Handler
  function handleCsvFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvWarning(null);
    setDataNotice(null);

    if (!file.name.toLowerCase().endsWith('.csv') && file.type && !file.type.includes('csv') && !file.type.includes('text')) {
      setCsvWarning('Unsupported file format. Please select a .csv file containing OHLC headers.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const result = parseCandlesCsv(text);
      if (!result.ok) {
        setCsvCandles(null);
        setCsvWarning(result.error ?? 'Could not parse CSV file.');
        return;
      }
      setCsvCandles(result.candles);
      setCsvLabel(file.name.replace(/\.csv$/i, ''));
      setDataSource('csv');
      if (result.warnings.length > 0) {
        setCsvWarning(result.warnings.join(' '));
      } else {
        setDataNotice(`Loaded ${result.candles.length} validated candles from ${file.name}.`);
      }
    };
    reader.onerror = () => setCsvWarning('Failed to read the selected CSV file.');
    reader.readAsText(file);
    e.target.value = '';
  }

  // Authorized Public Crypto OHLC fetch
  async function handleLoadPublicMarket() {
    if (!authToken) return;
    setPublicLoading(true);
    setDataNotice(null);
    setScanError(null);
    try {
      const res = await fetch(
        `/api/market/public?symbol=${encodeURIComponent(publicSymbol)}&days=1`,
        { headers: { Authorization: `Bearer ${authToken}` } },
      );
      const data = (await res.json()) as {
        candles?: Candle[];
        sourceLabel?: string;
        error?: string;
      };
      if (res.status === 401) {
        setAuthToken(null);
        return;
      }
      if (!res.ok || !data.candles || data.candles.length === 0) {
        setDataNotice(
          data.error ??
            'Could not load authorized public market data right now. Try Synthetic Demo Data.',
        );
        return;
      }
      setPublicCandles(data.candles);
      setPublicLabel(data.sourceLabel ?? 'CoinGecko Public API');
      setDataSource('public_api');
      setDataNotice(`Loaded ${data.candles.length} public candles for ${publicSymbol}.`);
    } catch {
      setDataNotice('Network error while contacting the public market feed.');
    } finally {
      setPublicLoading(false);
    }
  }

  // Manual Scan Execution Pipeline
  async function handleScanNow() {
    if (!authToken || isScanning) return;
    setActiveTab('dashboard');
    setScanError(null);

    if (!isOnline) {
      setScanError('You appear to be offline. Reconnect to run AI analysis.');
      if (settings.soundNotification) playScanTone('warning');
      return;
    }

    if (activeCandles.length === 0) {
      setScanError('No candle data is loaded. Select a demo scenario, import a CSV file, or load public candles first.');
      if (settings.soundNotification) playScanTone('warning');
      return;
    }

    setIsScanning(true);
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          asset: activeAssetLabel,
          timeframe,
          engineMode: settings.engineMode,
          dataSourceLabel: activeSourceLabel,
          confidenceThreshold: settings.confidenceThreshold,
          indicators: settings.indicators,
          candles: activeCandles,
        }),
      });

      const data = (await res.json()) as ScanRecord & { error?: string };

      if (res.status === 401) {
        setAuthToken(null);
        setSessionExpiresAt(null);
        return;
      }

      if (!res.ok) {
        setScanError(data.error ?? 'Analysis request failed. No signal was generated.');
        if (settings.soundNotification) playScanTone('warning');
        return;
      }

      const record: ScanRecord = {
        ...data,
        dataSource,
      };
      setLatestRecord(record);
      setHistory((prev) => [record, ...prev].slice(0, 120));
      if (record.aiError) {
        setScanError(record.aiError);
      }
      if (settings.soundNotification) {
        playScanTone(record.fusion.bias === 'INSUFFICIENT DATA' ? 'warning' : 'complete');
      }
    } catch {
      setScanError('Unable to reach the analysis backend. Check your internet connection and retry.');
      if (settings.soundNotification) playScanTone('warning');
    } finally {
      setIsScanning(false);
    }
  }

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#050907] text-emerald-400">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  if (!authToken) {
    return (
      <AuthGate
        setupRequired={setupRequired}
        authMode={authMode}
        onAuthenticated={(token, exp, mode) => {
          setAuthToken(token);
          setSessionExpiresAt(exp);
          setAuthMode(mode);
          setSetupRequired(false);
        }}
      />
    );
  }

  const lastPrice = activeCandles[activeCandles.length - 1]?.close ?? 0;
  const decimals = getPriceDecimals(activeAssetLabel, lastPrice);
  const currentNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Dashboard';

  return (
    <div className="min-h-screen flex bg-[var(--canvas)] jb-text-primary">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r jb-border bg-[var(--surface)] sticky top-0 h-screen">
        <div className="px-5 py-5 flex items-center gap-3 border-b jb-border">
          <JubayrixLogo size={34} />
          <div className="min-w-0">
            <div className="font-display text-sm font-bold tracking-tight jb-text-primary whitespace-nowrap">
              JUBAYRIX TRADER
            </div>
            <div className="text-[11px] jb-text-muted truncate">AI Market Intelligence</div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-emerald-500/14 text-emerald-400'
                    : 'jb-text-secondary hover:jb-text-primary hover:bg-emerald-500/6'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t jb-border space-y-2">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium jb-text-secondary hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="absolute inset-0 bg-black/65 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[82vw] bg-[var(--surface)] border-r jb-border flex flex-col h-full">
            <div className="px-4 py-4 flex items-center justify-between border-b jb-border">
              <div className="flex items-center gap-2.5">
                <JubayrixLogo size={30} />
                <span className="font-display text-sm font-bold jb-text-primary">
                  JUBAYRIX TRADER
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 jb-text-muted hover:jb-text-primary cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                      active
                        ? 'bg-emerald-500/14 text-emerald-400'
                        : 'jb-text-secondary hover:jb-text-primary'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t jb-border">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  void handleLogout();
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar (3-zone single-row contract) */}
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 border-b jb-border bg-[var(--surface-glass)] backdrop-blur-lg flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-1.5 -ml-1.5 rounded-lg jb-text-secondary hover:jb-text-primary cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display text-base font-bold jb-text-primary whitespace-nowrap shrink-0 truncate">
              {currentNavLabel}
            </h1>
          </div>

          <div className="hidden md:flex items-center gap-2 text-xs jb-text-muted whitespace-nowrap">
            <span>Educational Research</span>
            <span aria-hidden="true">·</span>
            <span>
              Engine:{' '}
              {settings.engineMode === 'both'
                ? 'Technical + AI'
                : settings.engineMode === 'technical'
                  ? 'Technical'
                  : 'AI'}
            </span>
            <span aria-hidden="true">·</span>
            <span>Manual Scan</span>
          </div>

          <button
            type="button"
            onClick={handleScanNow}
            disabled={isScanning}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-[#03100a] text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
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
        </header>

        {/* Offline Banner */}
        {!isOnline && (
          <div className="px-4 sm:px-6 py-2 bg-amber-500/15 border-b border-amber-500/30 text-amber-300 text-xs flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>No internet connection detected. Local technical overlays still work, but Gemini AI analysis requires connectivity.</span>
          </div>
        )}

        {/* Active Page Body */}
        <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-10 max-w-7xl w-full mx-auto space-y-5">
          {activeTab === 'dashboard' && (
            <>
              {/* Workspace Controls Toolbar */}
              <section className="jb-panel rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {/* Source Switcher */}
                  <div className="flex items-center gap-1 p-1 rounded-xl jb-muted-surface">
                    {(
                      [
                        { id: 'demo', label: 'Synthetic Demo' },
                        { id: 'csv', label: 'CSV Import' },
                        { id: 'public_api', label: 'Public API' },
                      ] as { id: DataSourceType; label: string }[]
                    ).map((src) => (
                      <button
                        key={src.id}
                        type="button"
                        onClick={() => {
                          setDataSource(src.id);
                          setDataNotice(null);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap shrink-0 cursor-pointer ${
                          dataSource === src.id
                            ? 'bg-emerald-500 text-[#03100a]'
                            : 'jb-text-secondary hover:jb-text-primary'
                        }`}
                      >
                        {src.label}
                      </button>
                    ))}
                  </div>

                  {/* Timeframe Tabs */}
                  {dataSource !== 'public_api' && (
                    <div className="flex items-center gap-1 p-1 rounded-xl jb-muted-surface">
                      {(['1m', '5m', '15m', '1h', '4h'] as Timeframe[]).map((tf) => (
                        <button
                          key={tf}
                          type="button"
                          onClick={() => setTimeframe(tf)}
                          className={`px-2.5 py-1.5 rounded-lg font-mono-num text-xs font-medium transition whitespace-nowrap shrink-0 cursor-pointer ${
                            timeframe === tf
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : 'jb-text-muted hover:jb-text-primary'
                          }`}
                        >
                          {tf}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Source-specific controls */}
                {dataSource === 'demo' && (
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <select
                      aria-label="Select demo asset"
                      value={asset}
                      onChange={(e) => setAsset(e.target.value)}
                      className="px-3 py-2 rounded-xl jb-surface text-xs font-medium jb-text-primary focus:outline-none focus:border-emerald-400"
                    >
                      {DEMO_ASSETS.map((a) => (
                        <option key={a.symbol} value={a.symbol} className="bg-[#0b120e] text-white">
                          {a.symbol} — {a.category}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Select market scenario"
                      value={scenario}
                      onChange={(e) => setScenario(e.target.value as DemoScenarioId)}
                      className="px-3 py-2 rounded-xl jb-surface text-xs font-medium jb-text-primary focus:outline-none focus:border-emerald-400 flex-1 min-w-[200px] max-w-sm"
                    >
                      {DEMO_SCENARIOS.map((sc) => (
                        <option key={sc.id} value={sc.id} className="bg-[#0b120e] text-white">
                          {sc.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => setSeedOffset((n) => n + 1)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl jb-surface text-xs jb-text-secondary hover:text-emerald-400 hover:border-emerald-500/40 transition cursor-pointer whitespace-nowrap"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>New Sample</span>
                    </button>

                    <div className="ml-auto text-xs font-mono-num jb-text-secondary hidden sm:flex items-center gap-2">
                      <span>{activeCandles.length} candles</span>
                      <span aria-hidden="true">·</span>
                      <span className="jb-text-primary font-semibold">
                        {lastPrice.toFixed(decimals)}
                      </span>
                    </div>
                  </div>
                )}

                {dataSource === 'csv' && (
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,text/csv"
                      onChange={handleCsvFile}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/22 transition cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload OHLC CSV</span>
                    </button>
                    <span className="text-xs jb-text-muted">
                      {csvCandles
                        ? `${csvLabel} · ${csvCandles.length} validated candles`
                        : 'Required headers: timestamp,open,high,low,close,volume'}
                    </span>
                  </div>
                )}

                {dataSource === 'public_api' && (
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <select
                      aria-label="Select public crypto asset"
                      value={publicSymbol}
                      onChange={(e) =>
                        setPublicSymbol(e.target.value as 'BTC/USD' | 'ETH/USD' | 'SOL/USD')
                      }
                      className="px-3 py-2 rounded-xl jb-surface text-xs font-medium jb-text-primary focus:outline-none focus:border-emerald-400"
                    >
                      <option value="BTC/USD" className="bg-[#0b120e] text-white">BTC/USD</option>
                      <option value="ETH/USD" className="bg-[#0b120e] text-white">ETH/USD</option>
                      <option value="SOL/USD" className="bg-[#0b120e] text-white">SOL/USD</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleLoadPublicMarket}
                      disabled={publicLoading}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/22 disabled:opacity-50 transition cursor-pointer"
                    >
                      {publicLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Globe className="w-3.5 h-3.5" />
                      )}
                      <span>Load Public OHLC</span>
                    </button>
                    <span className="text-xs jb-text-muted">
                      Authorized CoinGecko public endpoint for educational study.
                    </span>
                  </div>
                )}

                {(csvWarning || dataNotice) && (
                  <div className="flex items-start gap-2 text-xs pt-1 text-amber-300">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{csvWarning ?? dataNotice}</span>
                  </div>
                )}
              </section>

              {/* Interactive Candlestick Chart */}
              <CandlestickChart
                candles={activeCandles}
                series={chartTechnical.series}
                indicatorConfig={settings.indicators}
                asset={activeAssetLabel}
                supportLevels={chartTechnical.supportLevels}
                resistanceLevels={chartTechnical.resistanceLevels}
                patterns={chartTechnical.patterns}
                isScanning={isScanning}
              />

              {/* Educational Signal Fusion Result Dashboard */}
              <ResultDashboard
                record={latestRecord}
                confidenceThreshold={settings.confidenceThreshold}
                isScanning={isScanning}
                scanError={scanError}
                onScanNow={handleScanNow}
              />
            </>
          )}

          {activeTab === 'history' && (
            <HistoryView
              records={history}
              onDelete={(id) => setHistory((prev) => prev.filter((r) => r.id !== id))}
              onClearAll={() => setHistory([])}
            />
          )}

          {activeTab === 'bookmarklet' && (
            <BookmarkletView
              showWidget={settings.showWidget}
              onToggleWidget={() =>
                setSettings((prev) => ({ ...prev, showWidget: !prev.showWidget }))
              }
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              onChange={(next) => {
                setSettings(next);
                setTimeframe(next.timeframe);
              }}
              authMode={authMode}
              sessionExpiresAt={sessionExpiresAt}
              authToken={authToken}
              onTokenRotated={(tok, exp) => {
                setAuthToken(tok);
                setSessionExpiresAt(exp);
              }}
              onRevokeAll={handleRevokeAll}
            />
          )}

          {activeTab === 'guide' && <GuideView />}
        </main>

        {/* Quiet Footer */}
        <footer className="hidden lg:flex items-center justify-between px-6 py-4 border-t jb-border text-xs jb-text-muted">
          <span>JUBAYRIX TRADER · Educational Market Intelligence</span>
          <span>No automated trading · No financial advice · Demo & authorized public data only</span>
        </footer>
      </div>

      {/* Mobile Compact Bottom Nav */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 border-t jb-border bg-[var(--surface-glass)] backdrop-blur-lg flex items-center justify-around px-1"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 px-2.5 py-1 rounded-lg transition cursor-pointer ${
                active ? 'text-emerald-400' : 'jb-text-muted'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] font-medium">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* QX999-inspired Draggable Floating Scanner Widget */}
      <FloatingWidget
        visible={settings.showWidget}
        asset={activeAssetLabel}
        timeframe={timeframe}
        lastRecord={latestRecord}
        isScanning={isScanning}
        onScanNow={handleScanNow}
        onClose={() => setSettings((prev) => ({ ...prev, showWidget: false }))}
      />
    </div>
  );
}
