import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import {
  checkRateLimit,
  claimInitialPassword,
  extractBearerToken,
  getAuthMode,
  isSetupRequired,
  issueSessionToken,
  requireAuth,
  revokeAllSessions,
  revokeSingleToken,
  updateClaimedPassword,
  verifyPassword,
  verifySessionToken,
} from './server/auth.ts';
import { formatGeminiError, runGeminiMarketAnalysis } from './server/aiAnalyzer.ts';
import { runTechnicalAnalysis } from './src/lib/technicalEngine.ts';
import { runSignalFusion } from './src/lib/fusionEngine.ts';
import type {
  AIAnalysisResult,
  Candle,
  EngineMode,
  IndicatorConfig,
  Timeframe,
} from './src/lib/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Security headers suitable for preview iframe hosting
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const VALID_TIMEFRAMES = new Set<Timeframe>(['1m', '5m', '15m', '1h', '4h']);
const VALID_ENGINE_MODES = new Set<EngineMode>(['both', 'technical', 'ai']);

// Hardcoded allowlist for optional public crypto OHLC lookup (prevents SSRF)
const PUBLIC_MARKET_MAP: Record<string, { id: string; label: string }> = {
  'BTC/USD': { id: 'bitcoin', label: 'Bitcoin / USD (CoinGecko Public API)' },
  'ETH/USD': { id: 'ethereum', label: 'Ethereum / USD (CoinGecko Public API)' },
  'SOL/USD': { id: 'solana', label: 'Solana / USD (CoinGecko Public API)' },
};

function sanitizeIndicatorConfig(raw: unknown): Partial<IndicatorConfig> {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const clampInt = (v: unknown, min: number, max: number): number | undefined => {
    const n = Number(v);
    if (!Number.isFinite(n)) return undefined;
    return Math.max(min, Math.min(max, Math.round(n)));
  };
  const clampFloat = (v: unknown, min: number, max: number): number | undefined => {
    const n = Number(v);
    if (!Number.isFinite(n)) return undefined;
    return Math.max(min, Math.min(max, Number(n.toFixed(2))));
  };

  return {
    emaFast: clampInt(obj.emaFast, 3, 50),
    emaMid: clampInt(obj.emaMid, 5, 100),
    emaSlow: clampInt(obj.emaSlow, 10, 200),
    rsiPeriod: clampInt(obj.rsiPeriod, 5, 40),
    macdFast: clampInt(obj.macdFast, 4, 40),
    macdSlow: clampInt(obj.macdSlow, 10, 80),
    macdSignal: clampInt(obj.macdSignal, 3, 30),
    bbPeriod: clampInt(obj.bbPeriod, 10, 50),
    bbStdDev: clampFloat(obj.bbStdDev, 1, 4),
  };
}

function validateCandlesPayload(raw: unknown): { ok: true; candles: Candle[] } | { ok: false; error: string } {
  if (!Array.isArray(raw)) {
    return { ok: false, error: 'Candles must be an array of OHLC objects.' };
  }
  if (raw.length === 0) {
    return { ok: false, error: 'Candle array is empty.' };
  }
  if (raw.length > 5000) {
    return { ok: false, error: 'Candle array exceeds maximum length of 5,000 rows.' };
  }
  const candles: Candle[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      return { ok: false, error: 'Invalid candle object encountered.' };
    }
    const c = item as Record<string, unknown>;
    const timestamp = Number(c.timestamp);
    const open = Number(c.open);
    const high = Number(c.high);
    const low = Number(c.low);
    const close = Number(c.close);
    const volume = c.volume !== undefined ? Number(c.volume) : undefined;
    if (
      !Number.isFinite(timestamp) ||
      !Number.isFinite(open) ||
      !Number.isFinite(high) ||
      !Number.isFinite(low) ||
      !Number.isFinite(close) ||
      open <= 0 ||
      high <= 0 ||
      low <= 0 ||
      close <= 0
    ) {
      return { ok: false, error: 'One or more candles have invalid numeric OHLC values.' };
    }
    candles.push({
      timestamp,
      open,
      high,
      low,
      close,
      volume: volume !== undefined && Number.isFinite(volume) && volume >= 0 ? volume : undefined,
    });
  }
  candles.sort((a, b) => a.timestamp - b.timestamp);
  return { ok: true, candles };
}

// ---------------------------------------------------------------------------
// Auth Routes
// ---------------------------------------------------------------------------
app.get('/api/auth/status', (req, res) => {
  const token = extractBearerToken(req);
  const payload = token ? verifySessionToken(token) : null;
  res.json({
    setupRequired: isSetupRequired(),
    authMode: getAuthMode(),
    authenticated: payload !== null,
    expiresAt: payload ? new Date(payload.exp).toISOString() : null,
    aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
  });
});

app.post('/api/auth/setup', (req, res) => {
  const rl = checkRateLimit(req.ip ?? 'unknown', 'auth_setup', 10, 15 * 60 * 1000);
  if (!rl.allowed) {
    res.status(429).json({
      error: `Too many setup attempts. Retry in ${rl.retryAfterSec}s.`,
    });
    return;
  }
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const result = claimInitialPassword(password);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  const session = issueSessionToken();
  res.json({
    ok: true,
    token: session.token,
    expiresAt: session.expiresAt,
    authMode: getAuthMode(),
  });
});

app.post('/api/auth/login', (req, res) => {
  const rl = checkRateLimit(req.ip ?? 'unknown', 'auth_login', 15, 15 * 60 * 1000);
  if (!rl.allowed) {
    res.status(429).json({
      error: `Too many sign-in attempts. Retry in ${rl.retryAfterSec}s.`,
    });
    return;
  }
  if (isSetupRequired()) {
    res.status(409).json({
      error: 'No access password has been configured yet. Complete first-run setup.',
      setupRequired: true,
    });
    return;
  }
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!verifyPassword(password)) {
    res.status(401).json({ error: 'Invalid password. Please try again.' });
    return;
  }
  const session = issueSessionToken();
  res.json({
    ok: true,
    token: session.token,
    expiresAt: session.expiresAt,
    authMode: getAuthMode(),
  });
});

app.post('/api/auth/logout', requireAuth, (req, res) => {
  const token = extractBearerToken(req);
  if (token) revokeSingleToken(token);
  res.json({ ok: true });
});

app.post('/api/auth/change-password', requireAuth, (req, res) => {
  const rl = checkRateLimit(req.ip ?? 'unknown', 'auth_pwchange', 10, 15 * 60 * 1000);
  if (!rl.allowed) {
    res.status(429).json({
      error: `Too many attempts. Retry in ${rl.retryAfterSec}s.`,
    });
    return;
  }
  const currentPassword =
    typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  const result = updateClaimedPassword(currentPassword, newPassword);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  const session = issueSessionToken();
  res.json({ ok: true, token: session.token, expiresAt: session.expiresAt });
});

app.post('/api/auth/revoke-all', requireAuth, (_req, res) => {
  revokeAllSessions();
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Public Market Data Proxy (Strictly Allowlisted Educational Feed)
// ---------------------------------------------------------------------------
app.get('/api/market/public', requireAuth, async (req, res) => {
  const rl = checkRateLimit(req.ip ?? 'unknown', 'public_market', 20, 5 * 60 * 1000);
  if (!rl.allowed) {
    res.status(429).json({ error: `Rate limit reached. Retry in ${rl.retryAfterSec}s.` });
    return;
  }

  const symbol = typeof req.query.symbol === 'string' ? req.query.symbol.trim() : 'BTC/USD';
  const entry = PUBLIC_MARKET_MAP[symbol];
  if (!entry) {
    res.status(400).json({
      error: `Unsupported public symbol. Choose one of: ${Object.keys(PUBLIC_MARKET_MAP).join(', ')}.`,
    });
    return;
  }

  const rawDays = Number(req.query.days);
  const days = [1, 7, 14, 30].includes(rawDays) ? rawDays : 1;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    const url = `https://api.coingecko.com/api/v3/coins/${entry.id}/ohlc?vs_currency=usd&days=${days}`;
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timeout);

    if (!response.ok) {
      res.status(502).json({
        error: `Authorized public market feed returned HTTP ${response.status}. You can continue testing with Synthetic Demo Data or CSV import.`,
      });
      return;
    }

    const raw = (await response.json()) as unknown;
    if (!Array.isArray(raw) || raw.length === 0) {
      res.status(502).json({
        error: 'Public market feed returned no OHLC candles.',
      });
      return;
    }

    const candles: Candle[] = raw
      .filter((row): row is [number, number, number, number, number] => Array.isArray(row) && row.length >= 5)
      .map((row) => ({
        timestamp: Number(row[0]),
        open: Number(row[1]),
        high: Number(row[2]),
        low: Number(row[3]),
        close: Number(row[4]),
      }))
      .filter(
        (c) =>
          Number.isFinite(c.timestamp) &&
          Number.isFinite(c.open) &&
          Number.isFinite(c.high) &&
          Number.isFinite(c.low) &&
          Number.isFinite(c.close) &&
          c.open > 0,
      )
      .sort((a, b) => a.timestamp - b.timestamp);

    res.json({
      symbol,
      sourceLabel: entry.label,
      timeframe: days === 1 ? '30m (public)' : '4h (public)',
      candles,
      note: 'Public market OHLC feed for educational analysis only.',
    });
  } catch {
    res.status(502).json({
      error:
        'Could not reach the authorized public market feed right now. Use Synthetic Demo Data or CSV import.',
    });
  }
});

// ---------------------------------------------------------------------------
// Core Analysis Endpoint (Technical + Gemini AI + Signal Fusion)
// ---------------------------------------------------------------------------
app.post('/api/analyze', requireAuth, async (req, res) => {
  const rl = checkRateLimit(req.ip ?? 'unknown', 'analyze', 30, 5 * 60 * 1000);
  if (!rl.allowed) {
    res.status(429).json({
      error: `Analysis rate limit reached. Retry in ${rl.retryAfterSec}s.`,
    });
    return;
  }

  const asset =
    typeof req.body?.asset === 'string' && req.body.asset.trim()
      ? req.body.asset.trim().slice(0, 48)
      : 'UNKNOWN';
  const timeframe: Timeframe = VALID_TIMEFRAMES.has(req.body?.timeframe)
    ? req.body.timeframe
    : '5m';
  const engineMode: EngineMode = VALID_ENGINE_MODES.has(req.body?.engineMode)
    ? req.body.engineMode
    : 'both';
  const dataSourceLabel =
    typeof req.body?.dataSourceLabel === 'string' && req.body.dataSourceLabel.trim()
      ? req.body.dataSourceLabel.trim().slice(0, 80)
      : 'Synthetic Demo Data';
  const confidenceThreshold = Number.isFinite(Number(req.body?.confidenceThreshold))
    ? Math.max(0, Math.min(100, Number(req.body.confidenceThreshold)))
    : 55;
  const indicatorConfig = sanitizeIndicatorConfig(req.body?.indicators);

  const candleValidation = validateCandlesPayload(req.body?.candles);
  if (!candleValidation.ok) {
    res.status(400).json({ error: candleValidation.error });
    return;
  }

  const candles = candleValidation.candles;
  const fullTechnical = runTechnicalAnalysis(candles, indicatorConfig);
  const { series: _series, ...technicalSummary } = fullTechnical;

  let aiResult: AIAnalysisResult | null = null;
  let aiError: string | undefined;

  // Only invoke Gemini AI when engine mode requests it and data quality passes
  if ((engineMode === 'both' || engineMode === 'ai') && fullTechnical.valid) {
    try {
      aiResult = await runGeminiMarketAnalysis({
        asset,
        timeframe,
        dataSourceLabel,
        candles,
        technical: technicalSummary,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      aiError = formatted.message;
      // In AI-only mode, surface the upstream error directly rather than faking results
      if (engineMode === 'ai') {
        res.status(formatted.status).json({
          error: formatted.message,
          technical: technicalSummary,
        });
        return;
      }
    }
  }

  const fusion = runSignalFusion(
    fullTechnical,
    aiResult,
    engineMode,
    confidenceThreshold,
    aiError,
  );

  res.json({
    id: `scan_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    timestamp: new Date().toISOString(),
    asset,
    timeframe,
    dataSourceLabel,
    candleCount: candles.length,
    lastPrice: fullTechnical.lastPrice,
    technical: technicalSummary,
    ai: aiResult,
    aiError,
    fusion,
  });
});

// ---------------------------------------------------------------------------
// Hosted Educational Bookmarklet Widget Script (safe DOM-only, no eval/scraping)
// ---------------------------------------------------------------------------
function resolvePublicAppOrigin(req: express.Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Fallback to validated host header below
    }
  }
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000')
    .split(',')[0]
    .trim();
  const safeHost = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(rawHost) ? rawHost : 'localhost:3000';
  const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0]
    .trim();
  const safeProto = rawProto === 'http' ? 'http' : 'https';
  return `${safeProto}://${safeHost}`;
}

app.get('/jubayrix-widget.js', (req, res) => {
  const appOrigin = JSON.stringify(resolvePublicAppOrigin(req));
  const script = `(function(){
  var ROOT_ID='jubayrix-trader-floating-root';
  var existing=document.getElementById(ROOT_ID);
  if(existing){
    existing.style.display=existing.style.display==='none'?'block':'none';
    return;
  }
  var APP_URL=${appOrigin};
  var root=document.createElement('div');
  root.id=ROOT_ID;
  root.style.cssText='position:fixed;bottom:24px;right:24px;z-index:2147483647;font-family:system-ui,-apple-system,sans-serif;user-select:none;touch-action:none;';

  var panel=document.createElement('div');
  panel.style.cssText='display:none;position:absolute;bottom:76px;right:0;width:270px;padding:16px;border-radius:18px;background:rgba(6,14,10,0.95);border:1px solid rgba(52,211,153,0.45);box-shadow:0 18px 44px rgba(0,0,0,0.62);color:#edf5f1;backdrop-filter:blur(12px);';

  var head=document.createElement('div');
  head.style.cssText='display:flex;align-items:center;justify-content:space-between;padding-bottom:10px;border-bottom:1px solid rgba(16,185,129,0.2);';
  var brand=document.createElement('div');
  brand.style.cssText='font-weight:700;font-size:13px;letter-spacing:0.02em;color:#34d399;';
  brand.textContent='JUBAYRIX TRADER';
  var actions=document.createElement('div');
  actions.style.cssText='display:flex;gap:6px;';

  var minBtn=document.createElement('button');
  minBtn.type='button';
  minBtn.textContent='_';
  minBtn.title='Minimize';
  minBtn.style.cssText='width:24px;height:24px;border-radius:7px;border:1px solid rgba(255,255,255,0.12);background:rgba(255,255,255,0.06);color:#cbd5e1;cursor:pointer;font-size:13px;line-height:1;';
  minBtn.onclick=function(){panel.style.display='none';};

  var closeBtn=document.createElement('button');
  closeBtn.type='button';
  closeBtn.textContent='×';
  closeBtn.title='Close';
  closeBtn.style.cssText='width:24px;height:24px;border-radius:7px;border:1px solid rgba(244,63,94,0.3);background:rgba(244,63,94,0.12);color:#fda4af;cursor:pointer;font-size:15px;line-height:1;';
  closeBtn.onclick=function(){root.remove();};

  actions.appendChild(minBtn);
  actions.appendChild(closeBtn);
  head.appendChild(brand);
  head.appendChild(actions);

  var sub=document.createElement('div');
  sub.style.cssText='margin-top:10px;font-size:11px;line-height:1.45;color:#cbd5e1;';
  sub.textContent='AI Market Intelligence — Educational overlay only. It never reads trading-platform internals or clicks trading buttons.';

  var openLink=document.createElement('a');
  openLink.href=APP_URL;
  openLink.target='_blank';
  openLink.rel='noopener noreferrer';
  openLink.textContent='Open Full Scanner Console';
  openLink.style.cssText='display:block;margin-top:12px;text-align:center;padding:10px 12px;border-radius:11px;background:#10b981;color:#03100a;font-size:12px;font-weight:700;text-decoration:none;';

  var note=document.createElement('div');
  note.style.cssText='margin-top:8px;text-align:center;font-size:10px;color:#6ee7b7;opacity:0.8;';
  note.textContent='Drag icon anywhere · Educational use only';

  panel.appendChild(head);
  panel.appendChild(sub);
  panel.appendChild(openLink);
  panel.appendChild(note);

  var bubbleWrap=document.createElement('div');
  bubbleWrap.style.cssText='display:flex;flex-direction:column;align-items:center;gap:4px;';

  var bubble=document.createElement('button');
  bubble.type='button';
  bubble.title='JUBAYRIX TRADER (Drag or click)';
  bubble.style.cssText='width:56px;height:56px;border-radius:9999px;background:#06120d;border:1.5px solid rgba(52,211,153,0.75);box-shadow:0 8px 26px rgba(0,0,0,0.55),0 0 22px rgba(16,185,129,0.45);cursor:grab;display:flex;align-items:center;justify-content:center;padding:0;font-weight:800;font-size:18px;color:#34d399;';
  bubble.textContent='JB';

  var lbl=document.createElement('span');
  lbl.textContent='JUBAYRIX TRADER';
  lbl.style.cssText='padding:2px 6px;border-radius:5px;background:rgba(0,0,0,0.78);border:1px solid rgba(16,185,129,0.3);font-size:9px;font-weight:700;letter-spacing:0.06em;color:#34d399;white-space:nowrap;';

  bubbleWrap.appendChild(bubble);
  bubbleWrap.appendChild(lbl);
  root.appendChild(panel);
  root.appendChild(bubbleWrap);
  document.body.appendChild(root);

  var dragging=false,moved=false,sx=0,sy=0,ox=0,oy=0;
  function onDown(e){
    var p=e.touches?e.touches[0]:e;
    var r=root.getBoundingClientRect();
    dragging=true;moved=false;sx=p.clientX;sy=p.clientY;ox=r.left;oy=r.top;
    root.style.right='auto';root.style.bottom='auto';
    root.style.left=ox+'px';root.style.top=oy+'px';
    bubble.style.cursor='grabbing';
  }
  function onMove(e){
    if(!dragging)return;
    var p=e.touches?e.touches[0]:e;
    var dx=p.clientX-sx,dy=p.clientY-sy;
    if(Math.abs(dx)>5||Math.abs(dy)>5)moved=true;
    var nx=Math.max(8,Math.min(window.innerWidth-76,ox+dx));
    var ny=Math.max(8,Math.min(window.innerHeight-84,oy+dy));
    root.style.left=nx+'px';root.style.top=ny+'px';
  }
  function onUp(){
    if(!dragging)return;
    dragging=false;bubble.style.cursor='grab';
    if(!moved){
      panel.style.display=panel.style.display==='none'?'block':'none';
    }
  }
  bubble.addEventListener('mousedown',onDown);
  window.addEventListener('mousemove',onMove);
  window.addEventListener('mouseup',onUp);
  bubble.addEventListener('touchstart',onDown,{passive:true});
  window.addEventListener('touchmove',onMove,{passive:true});
  window.addEventListener('touchend',onUp);
})();`;

  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.send(script);
});

// ---------------------------------------------------------------------------
// Frontend Hosting (Vite dev middleware in dev, dist/ static in prod)
// ---------------------------------------------------------------------------
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(503).send('Application build not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`JUBAYRIX TRADER server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
