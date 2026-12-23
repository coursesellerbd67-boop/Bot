import type {
  Candle,
  DemoAssetProfile,
  DemoScenarioId,
  DemoScenarioOption,
  Timeframe,
} from './types.ts';

export const DEMO_ASSETS: DemoAssetProfile[] = [
  {
    symbol: 'EUR/USD',
    name: 'Euro / US Dollar (Demo)',
    category: 'Forex',
    basePrice: 1.0842,
    volatilityPct: 0.0012,
    decimals: 5,
  },
  {
    symbol: 'GBP/USD',
    name: 'British Pound / US Dollar (Demo)',
    category: 'Forex',
    basePrice: 1.2684,
    volatilityPct: 0.0015,
    decimals: 5,
  },
  {
    symbol: 'USD/JPY',
    name: 'US Dollar / Japanese Yen (Demo)',
    category: 'Forex',
    basePrice: 154.32,
    volatilityPct: 0.0014,
    decimals: 3,
  },
  {
    symbol: 'BTC/USD',
    name: 'Bitcoin / US Dollar (Demo)',
    category: 'Crypto',
    basePrice: 92450,
    volatilityPct: 0.0068,
    decimals: 2,
  },
  {
    symbol: 'ETH/USD',
    name: 'Ethereum / US Dollar (Demo)',
    category: 'Crypto',
    basePrice: 3320,
    volatilityPct: 0.0075,
    decimals: 2,
  },
  {
    symbol: 'XAU/USD',
    name: 'Gold Spot / US Dollar (Demo)',
    category: 'Commodity',
    basePrice: 2642.5,
    volatilityPct: 0.0028,
    decimals: 2,
  },
];

export const DEMO_SCENARIOS: DemoScenarioOption[] = [
  {
    id: 'uptrend_pullback',
    label: 'Uptrend Continuation',
    description: 'Higher highs and higher lows with a constructive pullback to EMA support.',
  },
  {
    id: 'downtrend_reversal',
    label: 'Bearish Structure',
    description: 'Sustained distribution below moving averages with selling pressure.',
  },
  {
    id: 'range_consolidation',
    label: 'Range / Consolidation',
    description: 'Sideways balance inside a tight horizontal support and resistance channel.',
  },
  {
    id: 'volatility_breakout',
    label: 'Bollinger Squeeze Breakout',
    description: 'Low-volatility compression followed by directional expansion candles.',
  },
  {
    id: 'hammer_support',
    label: 'Hammer at Support',
    description: 'Downward test rejected with a long lower wick Hammer + Bullish Engulfing.',
  },
  {
    id: 'shooting_star_resistance',
    label: 'Shooting Star Rejection',
    description: 'Upper resistance test rejected with a Shooting Star + Bearish Engulfing.',
  },
  {
    id: 'low_quality_choppy',
    label: 'Insufficient / Flat Data',
    description: 'Short sample with flat candles to demonstrate the Insufficient Data safeguard.',
  },
];

export const TIMEFRAME_MS: Record<Timeframe, number> = {
  '1m': 60_000,
  '5m': 300_000,
  '15m': 900_000,
  '1h': 3_600_000,
  '4h': 14_400_000,
};

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function generateDemoCandles(
  assetSymbol: string,
  timeframe: Timeframe,
  scenario: DemoScenarioId,
  count = 96,
  seedOffset = 0,
): Candle[] {
  const profile =
    DEMO_ASSETS.find((a) => a.symbol === assetSymbol) ?? DEMO_ASSETS[0];
  const stepMs = TIMEFRAME_MS[timeframe];
  const tfMultiplier =
    timeframe === '1m'
      ? 0.55
      : timeframe === '5m'
        ? 0.85
        : timeframe === '15m'
          ? 1.1
          : timeframe === '1h'
            ? 1.65
            : 2.3;

  const vol = profile.volatilityPct * tfMultiplier;
  const rng = createSeededRandom(
    hashSeed(`${assetSymbol}|${timeframe}|${scenario}|${seedOffset}`),
  );
  const actualCount = scenario === 'low_quality_choppy' ? 28 : Math.max(60, count);
  const nowAligned = Math.floor(Date.now() / stepMs) * stepMs;
  const startTime = nowAligned - actualCount * stepMs;

  const candles: Candle[] = [];
  let price = profile.basePrice;

  for (let i = 0; i < actualCount; i++) {
    const t = startTime + i * stepMs;
    const progress = i / Math.max(1, actualCount - 1);
    const noise = (rng() - 0.5) * 2;
    let drift = 0;
    let localVol = vol;

    switch (scenario) {
      case 'uptrend_pullback': {
        if (progress < 0.72) {
          drift = vol * 0.42;
        } else if (progress < 0.86) {
          drift = -vol * 0.25;
        } else {
          drift = vol * 0.6;
        }
        break;
      }
      case 'downtrend_reversal': {
        if (progress < 0.65) {
          drift = -vol * 0.4;
        } else if (progress < 0.78) {
          drift = vol * 0.22;
        } else {
          drift = -vol * 0.58;
        }
        break;
      }
      case 'range_consolidation': {
        const wave = Math.sin(i * 0.36) * vol * 0.55;
        drift = wave - (price - profile.basePrice) * 0.08;
        localVol = vol * 0.65;
        break;
      }
      case 'volatility_breakout': {
        if (progress < 0.78) {
          drift = Math.sin(i * 0.4) * vol * 0.14;
          localVol = vol * 0.32;
        } else {
          drift = vol * 0.85;
          localVol = vol * 1.45;
        }
        break;
      }
      case 'hammer_support': {
        if (progress < 0.82) {
          drift = -vol * 0.22;
        } else {
          drift = vol * 0.1;
        }
        break;
      }
      case 'shooting_star_resistance': {
        if (progress < 0.82) {
          drift = vol * 0.24;
        } else {
          drift = -vol * 0.08;
        }
        break;
      }
      case 'low_quality_choppy': {
        // Produce mostly flat candles to trigger poor data quality safeguards
        const flat = i % 3 !== 0;
        const cPrice = roundTo(price, profile.decimals);
        candles.push({
          timestamp: t,
          open: cPrice,
          high: flat ? cPrice : roundTo(cPrice * (1 + vol * 0.08), profile.decimals),
          low: flat ? cPrice : roundTo(cPrice * (1 - vol * 0.08), profile.decimals),
          close: flat ? cPrice : roundTo(cPrice * (1 + noise * vol * 0.05), profile.decimals),
          volume: flat ? 0 : Math.round(120 + rng() * 60),
        });
        continue;
      }
    }

    const open = roundTo(price, profile.decimals);
    const bodyDelta = open * (drift + noise * localVol * 0.55);
    const close = roundTo(Math.max(open * 0.5, open + bodyDelta), profile.decimals);
    const upperWick = open * Math.abs((rng() * 0.75 + 0.12) * localVol);
    const lowerWick = open * Math.abs((rng() * 0.75 + 0.12) * localVol);
    const high = roundTo(Math.max(open, close) + upperWick, profile.decimals);
    const low = roundTo(Math.max(open * 0.4, Math.min(open, close) - lowerWick), profile.decimals);
    const volume = Math.round(
      (1000 + Math.abs(bodyDelta / (open * vol + 1e-9)) * 850) * (0.65 + rng() * 0.7),
    );

    candles.push({ timestamp: t, open, high, low, close, volume });
    price = close;
  }

  // Sculpt unmistakable textbook educational candlestick patterns at the tail
  if (scenario === 'hammer_support' && candles.length >= 4) {
    const base = candles[candles.length - 4].close;
    const d = profile.decimals;
    // Prior bearish drop
    candles[candles.length - 3] = {
      timestamp: candles[candles.length - 3].timestamp,
      open: roundTo(base, d),
      high: roundTo(base * (1 + vol * 0.25), d),
      low: roundTo(base * (1 - vol * 1.3), d),
      close: roundTo(base * (1 - vol * 1.05), d),
      volume: 1620,
    };
    const hOpen = candles[candles.length - 3].close;
    // Classic Hammer (small bullish body near high, long lower wick >= 2.5x body)
    candles[candles.length - 2] = {
      timestamp: candles[candles.length - 2].timestamp,
      open: roundTo(hOpen, d),
      high: roundTo(hOpen * (1 + vol * 0.55), d),
      low: roundTo(hOpen * (1 - vol * 2.1), d),
      close: roundTo(hOpen * (1 + vol * 0.45), d),
      volume: 2150,
    };
    // Follow-through Bullish Engulfing confirmation
    const eOpen = candles[candles.length - 2].close * (1 - vol * 0.55);
    candles[candles.length - 1] = {
      timestamp: candles[candles.length - 1].timestamp,
      open: roundTo(eOpen, d),
      high: roundTo(eOpen * (1 + vol * 1.85), d),
      low: roundTo(eOpen * (1 - vol * 0.12), d),
      close: roundTo(eOpen * (1 + vol * 1.65), d),
      volume: 2480,
    };
  }

  if (scenario === 'shooting_star_resistance' && candles.length >= 4) {
    const base = candles[candles.length - 4].close;
    const d = profile.decimals;
    candles[candles.length - 3] = {
      timestamp: candles[candles.length - 3].timestamp,
      open: roundTo(base, d),
      high: roundTo(base * (1 + vol * 1.35), d),
      low: roundTo(base * (1 - vol * 0.2), d),
      close: roundTo(base * (1 + vol * 1.1), d),
      volume: 1710,
    };
    const sOpen = candles[candles.length - 3].close;
    // Classic Shooting Star (long upper wick, small bearish body near low)
    candles[candles.length - 2] = {
      timestamp: candles[candles.length - 2].timestamp,
      open: roundTo(sOpen, d),
      high: roundTo(sOpen * (1 + vol * 2.2), d),
      low: roundTo(sOpen * (1 - vol * 0.55), d),
      close: roundTo(sOpen * (1 - vol * 0.45), d),
      volume: 2290,
    };
    // Bearish follow-through
    const eOpen = candles[candles.length - 2].close * (1 + vol * 0.5);
    candles[candles.length - 1] = {
      timestamp: candles[candles.length - 1].timestamp,
      open: roundTo(eOpen, d),
      high: roundTo(eOpen * (1 + vol * 0.1), d),
      low: roundTo(eOpen * (1 - vol * 1.85), d),
      close: roundTo(eOpen * (1 - vol * 1.65), d),
      volume: 2610,
    };
  }

  return candles;
}

export function getPriceDecimals(assetSymbol: string, samplePrice?: number): number {
  const found = DEMO_ASSETS.find((a) => assetSymbol.startsWith(a.symbol));
  if (found) return found.decimals;
  if (samplePrice === undefined) return 4;
  if (samplePrice >= 1000) return 2;
  if (samplePrice >= 10) return 3;
  return 5;
}
