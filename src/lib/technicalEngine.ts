import {
  DEFAULT_INDICATOR_CONFIG,
  type Candle,
  type CandlestickPattern,
  type DataQualityReport,
  type DirectionalSignal,
  type IndicatorConfig,
  type PriceLevel,
  type TechnicalAnalysisResult,
} from './types.ts';

function calcSMA(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (period <= 0 || values.length < period) return out;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

function calcEMA(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (period <= 0 || values.length < period) return out;
  let seedSum = 0;
  for (let i = 0; i < period; i++) seedSum += values[i];
  let prev = seedSum / period;
  out[period - 1] = prev;
  const k = 2 / (period + 1);
  for (let i = period; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

function calcRSI(closes: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(closes.length).fill(null);
  if (period <= 0 || closes.length <= period) return out;

  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff > 0) avgGain += diff;
    else avgLoss += Math.abs(diff);
  }
  avgGain /= period;
  avgLoss /= period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

function calcMACD(
  closes: number[],
  fast: number,
  slow: number,
  signalPeriod: number,
): {
  line: (number | null)[];
  signal: (number | null)[];
  histogram: (number | null)[];
} {
  const fastEma = calcEMA(closes, fast);
  const slowEma = calcEMA(closes, slow);
  const line: (number | null)[] = new Array(closes.length).fill(null);

  const validMacd: number[] = [];
  const validIndices: number[] = [];
  for (let i = 0; i < closes.length; i++) {
    if (fastEma[i] !== null && slowEma[i] !== null) {
      const m = (fastEma[i] as number) - (slowEma[i] as number);
      line[i] = m;
      validMacd.push(m);
      validIndices.push(i);
    }
  }

  const signalOnValid = calcEMA(validMacd, signalPeriod);
  const signal: (number | null)[] = new Array(closes.length).fill(null);
  const histogram: (number | null)[] = new Array(closes.length).fill(null);

  for (let j = 0; j < validIndices.length; j++) {
    const idx = validIndices[j];
    const s = signalOnValid[j];
    signal[idx] = s;
    if (s !== null && line[idx] !== null) {
      histogram[idx] = (line[idx] as number) - s;
    }
  }

  return { line, signal, histogram };
}

function calcBollingerBands(
  closes: number[],
  period: number,
  stdDevMult: number,
): {
  upper: (number | null)[];
  middle: (number | null)[];
  lower: (number | null)[];
} {
  const middle = calcSMA(closes, period);
  const upper: (number | null)[] = new Array(closes.length).fill(null);
  const lower: (number | null)[] = new Array(closes.length).fill(null);

  for (let i = period - 1; i < closes.length; i++) {
    const mean = middle[i];
    if (mean === null) continue;
    let sumSq = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const diff = closes[j] - mean;
      sumSq += diff * diff;
    }
    const stdDev = Math.sqrt(sumSq / period);
    upper[i] = mean + stdDevMult * stdDev;
    lower[i] = mean - stdDevMult * stdDev;
  }
  return { upper, middle, lower };
}

function calcATR(candles: Candle[], period = 14): number | null {
  if (candles.length <= period) return null;
  const trs: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const cur = candles[i];
    const prevClose = candles[i - 1].close;
    const tr = Math.max(
      cur.high - cur.low,
      Math.abs(cur.high - prevClose),
      Math.abs(cur.low - prevClose),
    );
    trs.push(tr);
  }
  let atr = trs.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < trs.length; i++) {
    atr = (atr * (period - 1) + trs[i]) / period;
  }
  return atr;
}

export function validateCandleData(
  candles: Candle[],
  minRequired = 55,
): DataQualityReport {
  const issues: string[] = [];
  let hasInvalidOhlc = false;
  let flatCount = 0;
  let hasGaps = false;

  if (!Array.isArray(candles) || candles.length === 0) {
    return {
      level: 'POOR',
      score: 0,
      candleCount: 0,
      minRequired,
      issues: ['No candle data provided.'],
      hasGaps: false,
      hasInvalidOhlc: true,
      flatCandleRatio: 1,
    };
  }

  for (const c of candles) {
    if (
      !Number.isFinite(c.open) ||
      !Number.isFinite(c.high) ||
      !Number.isFinite(c.low) ||
      !Number.isFinite(c.close) ||
      c.open <= 0 ||
      c.high <= 0 ||
      c.low <= 0 ||
      c.close <= 0 ||
      c.high < Math.max(c.open, c.close) ||
      c.low > Math.min(c.open, c.close)
    ) {
      hasInvalidOhlc = true;
    }
    if (Math.abs(c.high - c.low) <= c.close * 1e-8) {
      flatCount++;
    }
  }

  if (hasInvalidOhlc) {
    issues.push('One or more candles contain invalid OHLC relationships or non-positive prices.');
  }

  // Check timestamp spacing gaps
  if (candles.length >= 6) {
    const diffs: number[] = [];
    for (let i = 1; i < candles.length; i++) {
      diffs.push(candles[i].timestamp - candles[i - 1].timestamp);
    }
    const sorted = [...diffs].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    if (median > 0) {
      const gapCount = diffs.filter((d) => d > median * 2.5).length;
      if (gapCount > 0) {
        hasGaps = true;
        issues.push(`Detected ${gapCount} irregular time gap(s) between candles.`);
      }
    }
  }

  const flatCandleRatio = flatCount / candles.length;
  if (flatCandleRatio > 0.35) {
    issues.push(
      `High ratio of flat/stale candles (${Math.round(flatCandleRatio * 100)}%).`,
    );
  }

  if (candles.length < minRequired) {
    issues.push(
      `Insufficient candles (${candles.length} available; at least ${minRequired} recommended for EMA/MACD/RSI stability).`,
    );
  }

  let score = 100;
  if (hasInvalidOhlc) score -= 50;
  if (candles.length < minRequired) {
    score -= Math.min(45, Math.round(((minRequired - candles.length) / minRequired) * 65));
  }
  if (flatCandleRatio > 0.35) score -= 35;
  else if (flatCandleRatio > 0.15) score -= 12;
  if (hasGaps) score -= 10;
  score = Math.max(0, Math.min(100, score));

  const level =
    hasInvalidOhlc || candles.length < 35 || flatCandleRatio > 0.45 || score < 45
      ? 'POOR'
      : score < 75
        ? 'FAIR'
        : 'GOOD';

  return {
    level,
    score,
    candleCount: candles.length,
    minRequired,
    issues,
    hasGaps,
    hasInvalidOhlc,
    flatCandleRatio: Number(flatCandleRatio.toFixed(2)),
  };
}

function detectPatterns(candles: Candle[]): CandlestickPattern[] {
  const patterns: CandlestickPattern[] = [];
  const start = Math.max(2, candles.length - 18);

  for (let i = start; i < candles.length; i++) {
    const c = candles[i];
    const p1 = candles[i - 1];
    const p2 = candles[i - 2];

    const body = Math.abs(c.close - c.open);
    const range = Math.max(c.high - c.low, 1e-9);
    const upperWick = c.high - Math.max(c.open, c.close);
    const lowerWick = Math.min(c.open, c.close) - c.low;
    const isBull = c.close > c.open;
    const isBear = c.close < c.open;

    const p1Body = Math.abs(p1.close - p1.open);
    const p1Range = Math.max(p1.high - p1.low, 1e-9);
    const p1Bull = p1.close > p1.open;
    const p1Bear = p1.close < p1.open;

    const p2Body = Math.abs(p2.close - p2.open);
    const p2Bull = p2.close > p2.open;
    const p2Bear = p2.close < p2.open;

    // Average recent range for contextual sizing
    const avgSlice = candles.slice(Math.max(0, i - 6), i);
    const avgRange =
      avgSlice.reduce((s, k) => s + Math.max(k.high - k.low, 1e-9), 0) /
      Math.max(1, avgSlice.length);

    // Morning Star (3-candle bullish reversal)
    if (
      p2Bear &&
      p2Body > avgRange * 0.45 &&
      p1Body < avgRange * 0.35 &&
      isBull &&
      c.close > (p2.open + p2.close) / 2
    ) {
      patterns.push({
        name: 'Morning Star',
        sentiment: 'BULLISH',
        index: i,
        timestamp: c.timestamp,
        strength: 'HIGH',
        description:
          'Three-candle bullish reversal formation signaling fading selling pressure and buyer entry.',
      });
      continue;
    }

    // Evening Star (3-candle bearish reversal)
    if (
      p2Bull &&
      p2Body > avgRange * 0.45 &&
      p1Body < avgRange * 0.35 &&
      isBear &&
      c.close < (p2.open + p2.close) / 2
    ) {
      patterns.push({
        name: 'Evening Star',
        sentiment: 'BEARISH',
        index: i,
        timestamp: c.timestamp,
        strength: 'HIGH',
        description:
          'Three-candle bearish reversal formation signaling buyer exhaustion near local highs.',
      });
      continue;
    }

    // Bullish Engulfing
    if (
      p1Bear &&
      isBull &&
      p1Body > p1Range * 0.25 &&
      c.open <= p1.close &&
      c.close >= p1.open &&
      body > p1Body * 1.05
    ) {
      patterns.push({
        name: 'Bullish Engulfing',
        sentiment: 'BULLISH',
        index: i,
        timestamp: c.timestamp,
        strength: body > p1Body * 1.4 ? 'HIGH' : 'MODERATE',
        description:
          'Bullish candle body completely engulfs the prior bearish body, reflecting a shift in short-term demand.',
      });
      continue;
    }

    // Bearish Engulfing
    if (
      p1Bull &&
      isBear &&
      p1Body > p1Range * 0.25 &&
      c.open >= p1.close &&
      c.close <= p1.open &&
      body > p1Body * 1.05
    ) {
      patterns.push({
        name: 'Bearish Engulfing',
        sentiment: 'BEARISH',
        index: i,
        timestamp: c.timestamp,
        strength: body > p1Body * 1.4 ? 'HIGH' : 'MODERATE',
        description:
          'Bearish candle body completely engulfs the prior bullish body, reflecting increasing supply.',
      });
      continue;
    }

    // Hammer (long lower wick, small body near top)
    if (
      range >= avgRange * 0.65 &&
      body / range <= 0.36 &&
      lowerWick >= body * 1.9 &&
      upperWick <= range * 0.24
    ) {
      patterns.push({
        name: 'Hammer',
        sentiment: 'BULLISH',
        index: i,
        timestamp: c.timestamp,
        strength: lowerWick >= body * 2.6 ? 'HIGH' : 'MODERATE',
        description:
          'Lower price rejection with a long bottom wick showing buyers absorbing intraday dips.',
      });
      continue;
    }

    // Shooting Star (long upper wick, small body near bottom)
    if (
      range >= avgRange * 0.65 &&
      body / range <= 0.36 &&
      upperWick >= body * 1.9 &&
      lowerWick <= range * 0.24
    ) {
      patterns.push({
        name: 'Shooting Star',
        sentiment: 'BEARISH',
        index: i,
        timestamp: c.timestamp,
        strength: upperWick >= body * 2.6 ? 'HIGH' : 'MODERATE',
        description:
          'Upper price rejection with a long top wick showing sellers pushing back higher prices.',
      });
      continue;
    }

    // Doji (tiny body relative to total range)
    if (range >= avgRange * 0.45 && body / range <= 0.1) {
      patterns.push({
        name: 'Doji',
        sentiment: 'NEUTRAL',
        index: i,
        timestamp: c.timestamp,
        strength: 'MODERATE',
        description:
          'Indecision candle where open and close are nearly equal, reflecting equilibrium between buyers and sellers.',
      });
    }
  }

  return patterns.slice(-6).reverse();
}

function detectSupportResistance(candles: Candle[]): {
  support: PriceLevel[];
  resistance: PriceLevel[];
} {
  if (candles.length < 15) return { support: [], resistance: [] };
  const lastClose = candles[candles.length - 1].close;
  const lookback = 3;
  const pivotHighs: number[] = [];
  const pivotLows: number[] = [];

  for (let i = lookback; i < candles.length - lookback; i++) {
    let isHigh = true;
    let isLow = true;
    for (let j = 1; j <= lookback; j++) {
      if (candles[i].high <= candles[i - j].high || candles[i].high <= candles[i + j].high) {
        isHigh = false;
      }
      if (candles[i].low >= candles[i - j].low || candles[i].low >= candles[i + j].low) {
        isLow = false;
      }
    }
    if (isHigh) pivotHighs.push(candles[i].high);
    if (isLow) pivotLows.push(candles[i].low);
  }

  const cluster = (levels: number[], type: 'SUPPORT' | 'RESISTANCE'): PriceLevel[] => {
    const tol = lastClose * 0.0035;
    const clusters: { sum: number; count: number }[] = [];
    for (const lvl of levels) {
      const existing = clusters.find((cl) => Math.abs(cl.sum / cl.count - lvl) <= tol);
      if (existing) {
        existing.sum += lvl;
        existing.count += 1;
      } else {
        clusters.push({ sum: lvl, count: 1 });
      }
    }
    return clusters
      .map((cl) => ({
        price: cl.sum / cl.count,
        type,
        touches: cl.count,
        strength: (cl.count >= 3 ? 'STRONG' : cl.count === 2 ? 'MODERATE' : 'WEAK') as PriceLevel['strength'],
      }))
      .filter((l) => (type === 'SUPPORT' ? l.price <= lastClose * 1.005 : l.price >= lastClose * 0.995))
      .sort((a, b) => Math.abs(a.price - lastClose) - Math.abs(b.price - lastClose))
      .slice(0, 3);
  };

  return {
    support: cluster(pivotLows, 'SUPPORT'),
    resistance: cluster(pivotHighs, 'RESISTANCE'),
  };
}

export function runTechnicalAnalysis(
  candles: Candle[],
  rawConfig: Partial<IndicatorConfig> = {},
): TechnicalAnalysisResult {
  const cfg: IndicatorConfig = { ...DEFAULT_INDICATOR_CONFIG, ...rawConfig };
  const minRequired = Math.max(cfg.emaSlow + 5, cfg.macdSlow + cfg.macdSignal + 5, 50);
  const dataQuality = validateCandleData(candles, minRequired);

  const closes = candles.map((c) => c.close);
  const lastIdx = candles.length - 1;
  const lastPrice = lastIdx >= 0 ? closes[lastIdx] : 0;
  const prevPrice = lastIdx >= 1 ? closes[lastIdx - 1] : lastPrice;
  const priceChangePct = prevPrice > 0 ? ((lastPrice - prevPrice) / prevPrice) * 100 : 0;

  const emaFastSeries = calcEMA(closes, cfg.emaFast);
  const emaMidSeries = calcEMA(closes, cfg.emaMid);
  const emaSlowSeries = calcEMA(closes, cfg.emaSlow);
  const rsiSeries = calcRSI(closes, cfg.rsiPeriod);
  const macd = calcMACD(closes, cfg.macdFast, cfg.macdSlow, cfg.macdSignal);
  const bb = calcBollingerBands(closes, cfg.bbPeriod, cfg.bbStdDev);
  const atr = calcATR(candles, 14);
  const patterns = detectPatterns(candles);
  const { support, resistance } = detectSupportResistance(candles);

  const series = {
    emaFast: emaFastSeries,
    emaMid: emaMidSeries,
    emaSlow: emaSlowSeries,
    rsi: rsiSeries,
    macdLine: macd.line,
    macdSignal: macd.signal,
    macdHistogram: macd.histogram,
    bbUpper: bb.upper,
    bbMiddle: bb.middle,
    bbLower: bb.lower,
  };

  const emaFast = lastIdx >= 0 ? emaFastSeries[lastIdx] : null;
  const emaMid = lastIdx >= 0 ? emaMidSeries[lastIdx] : null;
  const emaSlow = lastIdx >= 0 ? emaSlowSeries[lastIdx] : null;
  const rsiVal = lastIdx >= 0 ? rsiSeries[lastIdx] : null;
  const rsiPrev = lastIdx >= 1 ? rsiSeries[lastIdx - 1] : null;
  const macdLine = lastIdx >= 0 ? macd.line[lastIdx] : null;
  const macdSig = lastIdx >= 0 ? macd.signal[lastIdx] : null;
  const macdHist = lastIdx >= 0 ? macd.histogram[lastIdx] : null;
  const macdHistPrev = lastIdx >= 1 ? macd.histogram[lastIdx - 1] : null;
  const bbUpper = lastIdx >= 0 ? bb.upper[lastIdx] : null;
  const bbMiddle = lastIdx >= 0 ? bb.middle[lastIdx] : null;
  const bbLower = lastIdx >= 0 ? bb.lower[lastIdx] : null;

  if (dataQuality.level === 'POOR') {
    return {
      valid: false,
      dataQuality,
      lastPrice,
      priceChangePct,
      ema: {
        fastPeriod: cfg.emaFast,
        midPeriod: cfg.emaMid,
        slowPeriod: cfg.emaSlow,
        fast: emaFast,
        mid: emaMid,
        slow: emaSlow,
        trend: 'UNKNOWN',
        alignmentSummary: 'Not enough clean candles to evaluate EMA trend structure.',
      },
      rsi: {
        period: cfg.rsiPeriod,
        value: rsiVal,
        zone: 'UNKNOWN',
        slope: 'FLAT',
      },
      macd: {
        line: macdLine,
        signal: macdSig,
        histogram: macdHist,
        status: 'UNKNOWN',
      },
      bollinger: {
        upper: bbUpper,
        middle: bbMiddle,
        lower: bbLower,
        percentB: null,
        bandwidthPct: null,
        squeeze: false,
        position: 'Insufficient data',
      },
      volatility: {
        atr,
        atrPct: atr && lastPrice ? (atr / lastPrice) * 100 : null,
        level: 'UNKNOWN',
      },
      momentum: {
        rocPct: null,
        score: 0,
        state: 'WEAK / MIXED',
      },
      supportLevels: support,
      resistanceLevels: resistance,
      patterns,
      bullishPoints: 0,
      bearishPoints: 0,
      bias: 'INSUFFICIENT',
      confidenceScore: 0,
      summary:
        'Data quality check flagged insufficient or invalid candles. No directional signal was computed.',
      reasons: dataQuality.issues,
      series,
    };
  }

  let bullishPoints = 0;
  let bearishPoints = 0;
  const reasons: string[] = [];

  // 1. EMA Trend evaluation
  let emaTrend: TechnicalAnalysisResult['ema']['trend'] = 'RANGING';
  let alignmentSummary = `EMAs (${cfg.emaFast}/${cfg.emaMid}/${cfg.emaSlow}) are intertwined.`;
  if (emaFast !== null && emaMid !== null && emaSlow !== null) {
    if (emaFast > emaMid && emaMid > emaSlow && lastPrice > emaFast) {
      emaTrend = 'STRONG BULLISH';
      bullishPoints += 3;
      alignmentSummary = `Price sits above aligned bullish EMA stack (${cfg.emaFast} > ${cfg.emaMid} > ${cfg.emaSlow}).`;
      reasons.push(alignmentSummary);
    } else if (emaFast > emaMid && lastPrice >= emaSlow) {
      emaTrend = 'MILD BULLISH';
      bullishPoints += 2;
      alignmentSummary = `Short-term EMA ${cfg.emaFast} holds above EMA ${cfg.emaMid} with price supported above EMA ${cfg.emaSlow}.`;
      reasons.push(alignmentSummary);
    } else if (emaFast < emaMid && emaMid < emaSlow && lastPrice < emaFast) {
      emaTrend = 'STRONG BEARISH';
      bearishPoints += 3;
      alignmentSummary = `Price trades below aligned bearish EMA stack (${cfg.emaFast} < ${cfg.emaMid} < ${cfg.emaSlow}).`;
      reasons.push(alignmentSummary);
    } else if (emaFast < emaMid && lastPrice <= emaSlow) {
      emaTrend = 'MILD BEARISH';
      bearishPoints += 2;
      alignmentSummary = `Short-term EMA ${cfg.emaFast} tracks beneath EMA ${cfg.emaMid} under EMA ${cfg.emaSlow}.`;
      reasons.push(alignmentSummary);
    } else {
      reasons.push(alignmentSummary);
    }
  }

  // 2. RSI evaluation
  let rsiZone: TechnicalAnalysisResult['rsi']['zone'] = 'NEUTRAL';
  let rsiSlope: TechnicalAnalysisResult['rsi']['slope'] = 'FLAT';
  if (rsiVal !== null) {
    if (rsiPrev !== null) {
      if (rsiVal - rsiPrev > 0.6) rsiSlope = 'RISING';
      else if (rsiPrev - rsiVal > 0.6) rsiSlope = 'FALLING';
    }
    if (rsiVal >= 70) {
      rsiZone = 'OVERBOUGHT';
      bearishPoints += 1;
      reasons.push(`RSI(${cfg.rsiPeriod}) is overbought at ${rsiVal.toFixed(1)}, warning of potential cooling.`);
    } else if (rsiVal >= 55) {
      rsiZone = 'BULLISH';
      bullishPoints += 1.5;
      reasons.push(`RSI(${cfg.rsiPeriod}) shows positive momentum at ${rsiVal.toFixed(1)}.`);
    } else if (rsiVal <= 30) {
      rsiZone = 'OVERSOLD';
      bullishPoints += 1;
      reasons.push(`RSI(${cfg.rsiPeriod}) is oversold at ${rsiVal.toFixed(1)}, increasing bounce risk.`);
    } else if (rsiVal <= 45) {
      rsiZone = 'BEARISH';
      bearishPoints += 1.5;
      reasons.push(`RSI(${cfg.rsiPeriod}) reflects weak momentum at ${rsiVal.toFixed(1)}.`);
    } else {
      reasons.push(`RSI(${cfg.rsiPeriod}) sits in neutral territory at ${rsiVal.toFixed(1)}.`);
    }
  }

  // 3. MACD evaluation
  let macdStatus: TechnicalAnalysisResult['macd']['status'] = 'FLAT / CONVERGING';
  if (macdLine !== null && macdSig !== null && macdHist !== null) {
    if (macdHistPrev !== null && macdHistPrev <= 0 && macdHist > 0) {
      macdStatus = 'BULLISH CROSSOVER';
      bullishPoints += 2.5;
      reasons.push('MACD line just crossed above the signal line (bullish crossover).');
    } else if (macdHistPrev !== null && macdHistPrev >= 0 && macdHist < 0) {
      macdStatus = 'BEARISH CROSSOVER';
      bearishPoints += 2.5;
      reasons.push('MACD line just crossed below the signal line (bearish crossover).');
    } else if (macdLine > macdSig && macdHist > 0) {
      macdStatus = 'BULLISH MOMENTUM';
      bullishPoints += 1.5;
      reasons.push('MACD remains above its signal line with a positive histogram.');
    } else if (macdLine < macdSig && macdHist < 0) {
      macdStatus = 'BEARISH MOMENTUM';
      bearishPoints += 1.5;
      reasons.push('MACD tracks below its signal line with a negative histogram.');
    }
  }

  // 4. Bollinger Bands evaluation
  let percentB: number | null = null;
  let bandwidthPct: number | null = null;
  let squeeze = false;
  let bbPosition = 'Middle channel';
  if (bbUpper !== null && bbLower !== null && bbMiddle !== null && bbMiddle > 0) {
    const bandWidth = bbUpper - bbLower;
    percentB = bandWidth > 0 ? (lastPrice - bbLower) / bandWidth : 0.5;
    bandwidthPct = (bandWidth / bbMiddle) * 100;

    // Compare bandwidth to recent average bandwidth
    const recentBw: number[] = [];
    for (let i = Math.max(0, lastIdx - 25); i <= lastIdx; i++) {
      const u = bb.upper[i];
      const l = bb.lower[i];
      const m = bb.middle[i];
      if (u !== null && l !== null && m !== null && m > 0) {
        recentBw.push(((u - l) / m) * 100);
      }
    }
    const avgBw =
      recentBw.length > 0 ? recentBw.reduce((a, b) => a + b, 0) / recentBw.length : bandwidthPct;
    squeeze = bandwidthPct < avgBw * 0.72;

    if (percentB > 1.0) {
      bbPosition = 'Above upper band (extended)';
      bullishPoints += 0.5;
    } else if (percentB > 0.72) {
      bbPosition = 'Upper half near resistance';
    } else if (percentB < 0) {
      bbPosition = 'Below lower band (stretched)';
      bearishPoints += 0.5;
    } else if (percentB < 0.28) {
      bbPosition = 'Lower half near support';
    } else {
      bbPosition = 'Balanced near middle band';
    }

    if (squeeze) {
      reasons.push('Bollinger Bands show volatility compression (squeeze), often preceding a wider move.');
    }
  }

  // 5. Recent candlestick patterns (last 4 candles carry weight)
  const freshPatterns = patterns.filter((p) => p.index >= lastIdx - 3);
  for (const p of freshPatterns) {
    const weight = p.strength === 'HIGH' ? 1.5 : 1.0;
    if (p.sentiment === 'BULLISH') {
      bullishPoints += weight;
      reasons.push(`Recent ${p.name} pattern detected on the chart.`);
    } else if (p.sentiment === 'BEARISH') {
      bearishPoints += weight;
      reasons.push(`Recent ${p.name} pattern detected on the chart.`);
    } else {
      reasons.push(`Recent ${p.name} signals indecision.`);
    }
  }

  // 6. Volatility & Momentum
  const atrPct = atr !== null && lastPrice > 0 ? (atr / lastPrice) * 100 : null;
  let volLevel: TechnicalAnalysisResult['volatility']['level'] = 'UNKNOWN';
  if (atrPct !== null) {
    volLevel =
      atrPct < 0.12 ? 'LOW' : atrPct < 0.45 ? 'MODERATE' : atrPct < 1.1 ? 'HIGH' : 'EXTREME';
  }

  const rocLookback = Math.min(10, lastIdx);
  const rocPct =
    rocLookback > 0 && closes[lastIdx - rocLookback] > 0
      ? ((lastPrice - closes[lastIdx - rocLookback]) / closes[lastIdx - rocLookback]) * 100
      : null;

  const totalPoints = bullishPoints + bearishPoints;
  const diff = bullishPoints - bearishPoints;
  const momentumScore =
    totalPoints > 0 ? Math.max(-100, Math.min(100, Math.round((diff / totalPoints) * 100))) : 0;

  let bias: DirectionalSignal = 'NEUTRAL';
  if (diff >= 2.0 && bullishPoints >= bearishPoints * 1.35) {
    bias = 'BULLISH';
  } else if (diff <= -2.0 && bearishPoints >= bullishPoints * 1.35) {
    bias = 'BEARISH';
  }

  const rawConfidence =
    totalPoints > 0 ? Math.round((Math.abs(diff) / totalPoints) * 78 + (dataQuality.score / 100) * 18) : 35;
  const confidenceScore =
    bias === 'NEUTRAL'
      ? Math.max(25, Math.min(58, rawConfidence))
      : Math.max(48, Math.min(92, rawConfidence));

  const summary =
    bias === 'BULLISH'
      ? `Technical indicators lean bullish (${bullishPoints.toFixed(1)} vs ${bearishPoints.toFixed(1)} points). ${alignmentSummary}`
      : bias === 'BEARISH'
        ? `Technical indicators lean bearish (${bearishPoints.toFixed(1)} vs ${bullishPoints.toFixed(1)} points). ${alignmentSummary}`
        : `Technical indicators are mixed (${bullishPoints.toFixed(1)} bullish vs ${bearishPoints.toFixed(1)} bearish points), suggesting caution and neutral conditions.`;

  return {
    valid: true,
    dataQuality,
    lastPrice,
    priceChangePct,
    ema: {
      fastPeriod: cfg.emaFast,
      midPeriod: cfg.emaMid,
      slowPeriod: cfg.emaSlow,
      fast: emaFast,
      mid: emaMid,
      slow: emaSlow,
      trend: emaTrend,
      alignmentSummary,
    },
    rsi: {
      period: cfg.rsiPeriod,
      value: rsiVal,
      zone: rsiZone,
      slope: rsiSlope,
    },
    macd: {
      line: macdLine,
      signal: macdSig,
      histogram: macdHist,
      status: macdStatus,
    },
    bollinger: {
      upper: bbUpper,
      middle: bbMiddle,
      lower: bbLower,
      percentB,
      bandwidthPct,
      squeeze,
      position: bbPosition,
    },
    volatility: {
      atr,
      atrPct,
      level: volLevel,
    },
    momentum: {
      rocPct,
      score: momentumScore,
      state:
        momentumScore >= 25
          ? 'BULLISH'
          : momentumScore <= -25
            ? 'BEARISH'
            : 'WEAK / MIXED',
    },
    supportLevels: support,
    resistanceLevels: resistance,
    patterns,
    bullishPoints: Number(bullishPoints.toFixed(1)),
    bearishPoints: Number(bearishPoints.toFixed(1)),
    bias,
    confidenceScore,
    summary,
    reasons,
    series,
  };
}
