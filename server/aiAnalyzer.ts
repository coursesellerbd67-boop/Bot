import { GoogleGenAI } from '@google/genai';
import type {
  AIAnalysisResult,
  Candle,
  DirectionalSignal,
  TechnicalAnalysisResult,
  Timeframe,
  UncertaintyLevel,
} from '../src/lib/types.ts';

const MODEL_NAME = 'gemini-helium';

let cachedClient: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

const AI_ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    bias: {
      type: 'string',
      enum: ['BULLISH', 'BEARISH', 'NEUTRAL', 'INSUFFICIENT'],
      description: 'Educational directional lean based purely on observed chart evidence.',
    },
    confidenceScore: {
      type: 'integer',
      description:
        'Model assessment score from 0 to 100 representing clarity of evidence, NOT a verified win probability.',
    },
    marketStructure: {
      type: 'string',
      description: 'Concise analysis of highs/lows structure, swings, and range behavior.',
    },
    bullishContext: {
      type: 'string',
      description: 'Evidence supporting buyers or upside continuation.',
    },
    bearishContext: {
      type: 'string',
      description: 'Evidence supporting sellers or downside pressure.',
    },
    trendContinuation: {
      type: 'string',
      description: 'Factors favoring trend continuation vs exhaustion.',
    },
    possibleReversal: {
      type: 'string',
      description: 'Early educational cues that could precede a reversal.',
    },
    patternCommentary: {
      type: 'string',
      description: 'Interpretation of detected candlestick patterns in context.',
    },
    indicatorAgreement: {
      type: 'string',
      description: 'Where EMA, RSI, MACD, and Bollinger Bands align.',
    },
    indicatorConflicts: {
      type: 'string',
      description: 'Where indicators diverge or send mixed messages.',
    },
    volatilityAssessment: {
      type: 'string',
      description: 'Evaluation of ATR volatility and Bollinger Band width.',
    },
    dataQualityAssessment: {
      type: 'string',
      description: 'Evaluation of sample size, candle integrity, and reliability.',
    },
    marketUncertainty: {
      type: 'string',
      enum: ['LOW', 'MODERATE', 'HIGH'],
      description: 'Estimated uncertainty level in the current short-term structure.',
    },
    uncertaintyExplanation: {
      type: 'string',
      description: 'Why uncertainty is rated low, moderate, or high.',
    },
    simpleReasoning: {
      type: 'string',
      description: '2 to 4 plain-language educational sentences explaining the overall view.',
    },
    educationalDisclaimer: {
      type: 'string',
      description: 'Clear reminder that this is educational analysis, never a guaranteed prediction.',
    },
  },
  required: [
    'bias',
    'confidenceScore',
    'marketStructure',
    'bullishContext',
    'bearishContext',
    'trendContinuation',
    'possibleReversal',
    'patternCommentary',
    'indicatorAgreement',
    'indicatorConflicts',
    'volatilityAssessment',
    'dataQualityAssessment',
    'marketUncertainty',
    'uncertaintyExplanation',
    'simpleReasoning',
    'educationalDisclaimer',
  ],
};

function sanitizeDirectional(val: unknown): DirectionalSignal {
  if (val === 'BULLISH' || val === 'BEARISH' || val === 'NEUTRAL' || val === 'INSUFFICIENT') {
    return val;
  }
  return 'NEUTRAL';
}

function sanitizeUncertainty(val: unknown): UncertaintyLevel {
  if (val === 'LOW' || val === 'MODERATE' || val === 'HIGH') return val;
  return 'HIGH';
}

export async function runGeminiMarketAnalysis(params: {
  asset: string;
  timeframe: Timeframe;
  dataSourceLabel: string;
  candles: Candle[];
  technical: Omit<TechnicalAnalysisResult, 'series'>;
}): Promise<AIAnalysisResult> {
  const ai = getClient();
  const recentCandles = params.candles.slice(-24).map((c) => ({
    t: new Date(c.timestamp).toISOString().slice(11, 19),
    o: Number(c.open.toFixed(6)),
    h: Number(c.high.toFixed(6)),
    l: Number(c.low.toFixed(6)),
    c: Number(c.close.toFixed(6)),
    v: c.volume ?? 0,
  }));

  const promptPayload = {
    asset: params.asset,
    timeframe: params.timeframe,
    dataSource: params.dataSourceLabel,
    candleCount: params.candles.length,
    technicalSummary: {
      lastPrice: params.technical.lastPrice,
      priceChangePct: Number(params.technical.priceChangePct.toFixed(3)),
      ema: params.technical.ema,
      rsi: params.technical.rsi,
      macd: params.technical.macd,
      bollinger: params.technical.bollinger,
      volatility: params.technical.volatility,
      momentum: params.technical.momentum,
      supportLevels: params.technical.supportLevels,
      resistanceLevels: params.technical.resistanceLevels,
      detectedPatterns: params.technical.patterns.map((p) => ({
        name: p.name,
        sentiment: p.sentiment,
        strength: p.strength,
      })),
      dataQuality: params.technical.dataQuality,
      quantitativeBias: params.technical.bias,
      quantitativeScore: params.technical.confidenceScore,
    },
    recent24Candles: recentCandles,
  };

  const systemInstruction = [
    'You are an educational quantitative market-analysis researcher inside JUBAYRIX TRADER.',
    'Analyze the provided validated OHLC candles and computed technical indicators objectively.',
    'STRICT RULES:',
    '1. This is strictly educational chart research, NOT trading advice.',
    '2. NEVER predict the future, guarantee direction, or imply a winning probability.',
    '3. NEVER recommend opening trades, clicking call/put buttons, or risking real money.',
    '4. Always note conflicting indicators and short-term market uncertainty honestly.',
    '5. If data quality is poor or signals conflict heavily, lean toward NEUTRAL or INSUFFICIENT with HIGH uncertainty.',
    '6. Keep explanations crisp, calm, and easy for learners to understand.',
    '7. Keep confidenceScore as a 0-100 model assessment of structural clarity, never a probability of profit.',
  ].join('\n');

  const interaction = await ai.interactions.create({
    model: MODEL_NAME,
    system_instruction: systemInstruction,
    input: `Evaluate this chart snapshot and return structured JSON educational commentary:\n${JSON.stringify(promptPayload)}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: AI_ANALYSIS_SCHEMA,
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Gemini API returned an empty analysis response.');
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    throw new Error('Gemini API returned malformed JSON analysis output.');
  }

  const scoreRaw = Number(parsed.confidenceScore);
  const clampedScore = Number.isFinite(scoreRaw)
    ? Math.max(0, Math.min(100, Math.round(scoreRaw)))
    : 50;

  return {
    bias: sanitizeDirectional(parsed.bias),
    confidenceScore: clampedScore,
    marketStructure: String(parsed.marketStructure ?? ''),
    bullishContext: String(parsed.bullishContext ?? ''),
    bearishContext: String(parsed.bearishContext ?? ''),
    trendContinuation: String(parsed.trendContinuation ?? ''),
    possibleReversal: String(parsed.possibleReversal ?? ''),
    patternCommentary: String(parsed.patternCommentary ?? ''),
    indicatorAgreement: String(parsed.indicatorAgreement ?? ''),
    indicatorConflicts: String(parsed.indicatorConflicts ?? ''),
    volatilityAssessment: String(parsed.volatilityAssessment ?? ''),
    dataQualityAssessment: String(parsed.dataQualityAssessment ?? ''),
    marketUncertainty: sanitizeUncertainty(parsed.marketUncertainty),
    uncertaintyExplanation: String(parsed.uncertaintyExplanation ?? ''),
    simpleReasoning: String(parsed.simpleReasoning ?? ''),
    educationalDisclaimer: String(
      parsed.educationalDisclaimer ??
        'Educational research only. AI analysis cannot guarantee future market movement.',
    ),
    modelUsed: MODEL_NAME,
  };
}

export function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/not configured/i.test(raw)) {
    return {
      status: 503,
      message:
        'Gemini API key is not configured yet. Add GEMINI_API_KEY in Settings > Secrets to enable AI analysis.',
    };
  }
  if (/403|PERMISSION_DENIED|API_KEY_INVALID/i.test(raw)) {
    return {
      status: 403,
      message:
        'Gemini API key was rejected. Please verify your key in Settings > Secrets.',
    };
  }
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(raw)) {
    return {
      status: 429,
      message:
        'Gemini API rate limit or quota reached. Please wait a moment and try scanning again.',
    };
  }
  return {
    status: 502,
    message: 'AI analysis request failed. No signal was fabricated — please retry.',
  };
}
