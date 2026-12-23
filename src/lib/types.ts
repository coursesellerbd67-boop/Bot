export type Timeframe = '1m' | '5m' | '15m' | '1h' | '4h';

export type EngineMode = 'both' | 'technical' | 'ai';

export type ThemeMode = 'obsidian' | 'emerald' | 'light';

export type DataSourceType = 'demo' | 'csv' | 'public_api';

export type MarketBias =
  | 'BULLISH BIAS'
  | 'BEARISH BIAS'
  | 'NEUTRAL / WAIT'
  | 'INSUFFICIENT DATA';

export type DirectionalSignal = 'BULLISH' | 'BEARISH' | 'NEUTRAL' | 'INSUFFICIENT';

export type DataQualityLevel = 'GOOD' | 'FAIR' | 'POOR';

export type UncertaintyLevel = 'LOW' | 'MODERATE' | 'HIGH';

export interface Candle {
  timestamp: number; // Unix ms
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export interface IndicatorConfig {
  emaFast: number;
  emaMid: number;
  emaSlow: number;
  rsiPeriod: number;
  macdFast: number;
  macdSlow: number;
  macdSignal: number;
  bbPeriod: number;
  bbStdDev: number;
}

export interface AppSettings {
  engineMode: EngineMode;
  scanMode: 'manual';
  timeframe: Timeframe;
  indicators: IndicatorConfig;
  confidenceThreshold: number; // 0-100 display threshold
  soundNotification: boolean;
  theme: ThemeMode;
  showWidget: boolean;
}

export interface DataQualityReport {
  level: DataQualityLevel;
  score: number; // 0-100
  candleCount: number;
  minRequired: number;
  issues: string[];
  hasGaps: boolean;
  hasInvalidOhlc: boolean;
  flatCandleRatio: number;
}

export interface CandlestickPattern {
  name:
    | 'Bullish Engulfing'
    | 'Bearish Engulfing'
    | 'Doji'
    | 'Hammer'
    | 'Shooting Star'
    | 'Morning Star'
    | 'Evening Star';
  sentiment: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  index: number;
  timestamp: number;
  strength: 'LOW' | 'MODERATE' | 'HIGH';
  description: string;
}

export interface PriceLevel {
  price: number;
  type: 'SUPPORT' | 'RESISTANCE';
  touches: number;
  strength: 'WEAK' | 'MODERATE' | 'STRONG';
}

export interface TechnicalSeries {
  emaFast: (number | null)[];
  emaMid: (number | null)[];
  emaSlow: (number | null)[];
  rsi: (number | null)[];
  macdLine: (number | null)[];
  macdSignal: (number | null)[];
  macdHistogram: (number | null)[];
  bbUpper: (number | null)[];
  bbMiddle: (number | null)[];
  bbLower: (number | null)[];
}

export interface TechnicalAnalysisResult {
  valid: boolean;
  dataQuality: DataQualityReport;
  lastPrice: number;
  priceChangePct: number;
  ema: {
    fastPeriod: number;
    midPeriod: number;
    slowPeriod: number;
    fast: number | null;
    mid: number | null;
    slow: number | null;
    trend:
      | 'STRONG BULLISH'
      | 'MILD BULLISH'
      | 'RANGING'
      | 'MILD BEARISH'
      | 'STRONG BEARISH'
      | 'UNKNOWN';
    alignmentSummary: string;
  };
  rsi: {
    period: number;
    value: number | null;
    zone: 'OVERBOUGHT' | 'BULLISH' | 'NEUTRAL' | 'BEARISH' | 'OVERSOLD' | 'UNKNOWN';
    slope: 'RISING' | 'FALLING' | 'FLAT';
  };
  macd: {
    line: number | null;
    signal: number | null;
    histogram: number | null;
    status:
      | 'BULLISH CROSSOVER'
      | 'BEARISH CROSSOVER'
      | 'BULLISH MOMENTUM'
      | 'BEARISH MOMENTUM'
      | 'FLAT / CONVERGING'
      | 'UNKNOWN';
  };
  bollinger: {
    upper: number | null;
    middle: number | null;
    lower: number | null;
    percentB: number | null;
    bandwidthPct: number | null;
    squeeze: boolean;
    position: string;
  };
  volatility: {
    atr: number | null;
    atrPct: number | null;
    level: 'LOW' | 'MODERATE' | 'HIGH' | 'EXTREME' | 'UNKNOWN';
  };
  momentum: {
    rocPct: number | null;
    score: number; // -100 to +100
    state: 'BULLISH' | 'BEARISH' | 'WEAK / MIXED';
  };
  supportLevels: PriceLevel[];
  resistanceLevels: PriceLevel[];
  patterns: CandlestickPattern[];
  bullishPoints: number;
  bearishPoints: number;
  bias: DirectionalSignal;
  confidenceScore: number; // 0-100 rule-based technical alignment score
  summary: string;
  reasons: string[];
  series: TechnicalSeries;
}

export interface AIAnalysisResult {
  bias: DirectionalSignal;
  confidenceScore: number; // 0-100 model assessment, NOT win probability
  marketStructure: string;
  bullishContext: string;
  bearishContext: string;
  trendContinuation: string;
  possibleReversal: string;
  patternCommentary: string;
  indicatorAgreement: string;
  indicatorConflicts: string;
  volatilityAssessment: string;
  dataQualityAssessment: string;
  marketUncertainty: UncertaintyLevel;
  uncertaintyExplanation: string;
  simpleReasoning: string;
  educationalDisclaimer: string;
  modelUsed: string;
}

export interface SignalFusionResult {
  bias: MarketBias;
  engineModeUsed: EngineMode;
  confidenceScore: number; // model assessment / alignment score (0-100)
  belowThreshold: boolean;
  agreementStatus: 'AGREE' | 'DISAGREE' | 'SINGLE_ENGINE' | 'INSUFFICIENT';
  agreementSummary: string;
  headline: string;
  explanation: string;
  uncertaintyLevel: UncertaintyLevel;
  technicalBias: DirectionalSignal;
  aiBias: DirectionalSignal | null;
  disclaimer: string;
}

export interface ScanRecord {
  id: string;
  timestamp: string; // ISO string
  asset: string;
  timeframe: Timeframe;
  dataSource: DataSourceType;
  dataSourceLabel: string;
  candleCount: number;
  lastPrice: number;
  technical: Omit<TechnicalAnalysisResult, 'series'>;
  ai: AIAnalysisResult | null;
  aiError?: string;
  fusion: SignalFusionResult;
}

export interface DemoAssetProfile {
  symbol: string;
  name: string;
  category: 'Forex' | 'Crypto' | 'Commodity';
  basePrice: number;
  volatilityPct: number;
  decimals: number;
}

export type DemoScenarioId =
  | 'uptrend_pullback'
  | 'downtrend_reversal'
  | 'range_consolidation'
  | 'volatility_breakout'
  | 'hammer_support'
  | 'shooting_star_resistance'
  | 'low_quality_choppy';

export interface DemoScenarioOption {
  id: DemoScenarioId;
  label: string;
  description: string;
}

export const DEFAULT_INDICATOR_CONFIG: IndicatorConfig = {
  emaFast: 9,
  emaMid: 21,
  emaSlow: 50,
  rsiPeriod: 14,
  macdFast: 12,
  macdSlow: 26,
  macdSignal: 9,
  bbPeriod: 20,
  bbStdDev: 2,
};

export const DEFAULT_APP_SETTINGS: AppSettings = {
  engineMode: 'both',
  scanMode: 'manual',
  timeframe: '5m',
  indicators: DEFAULT_INDICATOR_CONFIG,
  confidenceThreshold: 55,
  soundNotification: true,
  theme: 'obsidian',
  showWidget: true,
};
