import type {
  AIAnalysisResult,
  EngineMode,
  MarketBias,
  SignalFusionResult,
  TechnicalAnalysisResult,
} from './types.ts';

const EDUCATIONAL_DISCLAIMER =
  'Educational research only — not financial advice or a trading recommendation. Confidence scores reflect model assessment and indicator alignment, never a verified probability of profit.';

export function runSignalFusion(
  technical: TechnicalAnalysisResult,
  ai: AIAnalysisResult | null,
  engineMode: EngineMode,
  confidenceThreshold: number,
  aiError?: string,
): SignalFusionResult {
  // Rule 1: Poor data quality always yields INSUFFICIENT DATA
  if (!technical.valid || technical.dataQuality.level === 'POOR') {
    return {
      bias: 'INSUFFICIENT DATA',
      engineModeUsed: engineMode,
      confidenceScore: 0,
      belowThreshold: true,
      agreementStatus: 'INSUFFICIENT',
      agreementSummary: 'Data validation did not meet the minimum quality bar for analysis.',
      headline: 'Insufficient clean candle data for an educational bias.',
      explanation:
        technical.dataQuality.issues.join(' ') ||
        'Load at least 50 clean, non-flat OHLC candles before scanning.',
      uncertaintyLevel: 'HIGH',
      technicalBias: 'INSUFFICIENT',
      aiBias: ai?.bias ?? null,
      disclaimer: EDUCATIONAL_DISCLAIMER,
    };
  }

  // Rule 2: Technical-only mode
  if (engineMode === 'technical') {
    const mapped: MarketBias =
      technical.bias === 'BULLISH'
        ? 'BULLISH BIAS'
        : technical.bias === 'BEARISH'
          ? 'BEARISH BIAS'
          : 'NEUTRAL / WAIT';
    const belowThreshold = technical.confidenceScore < confidenceThreshold;
    return {
      bias: mapped,
      engineModeUsed: 'technical',
      confidenceScore: technical.confidenceScore,
      belowThreshold,
      agreementStatus: 'SINGLE_ENGINE',
      agreementSummary: 'Technical Analysis Engine only (Gemini AI bypassed by setting).',
      headline:
        mapped === 'NEUTRAL / WAIT'
          ? 'Mixed quantitative indicators suggest waiting.'
          : `Quantitative indicators align toward ${mapped.toLowerCase()}.`,
      explanation: technical.summary,
      uncertaintyLevel: technical.bias === 'NEUTRAL' ? 'HIGH' : 'MODERATE',
      technicalBias: technical.bias,
      aiBias: null,
      disclaimer: EDUCATIONAL_DISCLAIMER,
    };
  }

  // Rule 3: AI-only mode (or missing AI result on error)
  if (!ai) {
    return {
      bias: engineMode === 'ai' ? 'INSUFFICIENT DATA' : 'NEUTRAL / WAIT',
      engineModeUsed: engineMode,
      confidenceScore: engineMode === 'ai' ? 0 : technical.confidenceScore,
      belowThreshold: true,
      agreementStatus: 'SINGLE_ENGINE',
      agreementSummary: aiError
        ? `AI analysis could not complete (${aiError}). Showing technical readings without fabricating AI output.`
        : 'AI analysis was not available for this scan.',
      headline:
        engineMode === 'ai'
          ? 'AI engine unavailable — no fabricated signal displayed.'
          : 'Technical data shown; AI confirmation unavailable.',
      explanation:
        engineMode === 'ai'
          ? aiError || 'Retry the scan once Gemini AI connectivity is available.'
          : `${technical.summary} Because the AI analysis did not finish, the fusion engine defaults to NEUTRAL / WAIT.`,
      uncertaintyLevel: 'HIGH',
      technicalBias: technical.bias,
      aiBias: null,
      disclaimer: EDUCATIONAL_DISCLAIMER,
    };
  }

  if (engineMode === 'ai') {
    const mapped: MarketBias =
      ai.bias === 'BULLISH'
        ? 'BULLISH BIAS'
        : ai.bias === 'BEARISH'
          ? 'BEARISH BIAS'
          : ai.bias === 'INSUFFICIENT'
            ? 'INSUFFICIENT DATA'
            : 'NEUTRAL / WAIT';
    return {
      bias: mapped,
      engineModeUsed: 'ai',
      confidenceScore: ai.confidenceScore,
      belowThreshold: ai.confidenceScore < confidenceThreshold,
      agreementStatus: 'SINGLE_ENGINE',
      agreementSummary: 'Gemini AI Engine only (Technical fusion disabled by setting).',
      headline: `Gemini AI assessment: ${mapped}.`,
      explanation: ai.simpleReasoning,
      uncertaintyLevel: ai.marketUncertainty,
      technicalBias: technical.bias,
      aiBias: ai.bias,
      disclaimer: EDUCATIONAL_DISCLAIMER,
    };
  }

  // Rule 4: Both engines (default Signal Fusion)
  if (ai.bias === 'INSUFFICIENT') {
    return {
      bias: 'INSUFFICIENT DATA',
      engineModeUsed: 'both',
      confidenceScore: Math.min(technical.confidenceScore, ai.confidenceScore),
      belowThreshold: true,
      agreementStatus: 'INSUFFICIENT',
      agreementSummary: 'AI engine reported insufficient chart evidence to form a directional view.',
      headline: 'Insufficient evidence for directional bias.',
      explanation: ai.uncertaintyExplanation || ai.simpleReasoning,
      uncertaintyLevel: 'HIGH',
      technicalBias: technical.bias,
      aiBias: ai.bias,
      disclaimer: EDUCATIONAL_DISCLAIMER,
    };
  }

  const techBias = technical.bias;
  const aiBias = ai.bias;
  const blendedConfidence = Math.round(technical.confidenceScore * 0.48 + ai.confidenceScore * 0.52);

  // Agreement check
  if (techBias === aiBias) {
    if (techBias === 'NEUTRAL') {
      return {
        bias: 'NEUTRAL / WAIT',
        engineModeUsed: 'both',
        confidenceScore: blendedConfidence,
        belowThreshold: blendedConfidence < confidenceThreshold,
        agreementStatus: 'AGREE',
        agreementSummary: 'Both Technical and AI engines agree the market lacks clear directional alignment.',
        headline: 'Engines agree: Neutral / Wait conditions.',
        explanation: `${technical.summary} ${ai.simpleReasoning}`,
        uncertaintyLevel: ai.marketUncertainty,
        technicalBias: techBias,
        aiBias,
        disclaimer: EDUCATIONAL_DISCLAIMER,
      };
    }

    // High AI uncertainty tempers directional output to Neutral / Wait
    if (ai.marketUncertainty === 'HIGH') {
      return {
        bias: 'NEUTRAL / WAIT',
        engineModeUsed: 'both',
        confidenceScore: Math.min(blendedConfidence, 54),
        belowThreshold: true,
        agreementStatus: 'AGREE',
        agreementSummary:
          'Both engines note the same lean, but elevated market uncertainty tempers the fused output to NEUTRAL / WAIT.',
        headline: 'Elevated uncertainty overrides directional lean.',
        explanation: `${ai.uncertaintyExplanation} ${ai.simpleReasoning}`,
        uncertaintyLevel: 'HIGH',
        technicalBias: techBias,
        aiBias,
        disclaimer: EDUCATIONAL_DISCLAIMER,
      };
    }

    const finalBias: MarketBias = techBias === 'BULLISH' ? 'BULLISH BIAS' : 'BEARISH BIAS';
    return {
      bias: finalBias,
      engineModeUsed: 'both',
      confidenceScore: Math.min(95, blendedConfidence + 4),
      belowThreshold: blendedConfidence + 4 < confidenceThreshold,
      agreementStatus: 'AGREE',
      agreementSummary: `Both Technical Analysis and Gemini AI agree on ${finalBias.toLowerCase()}.`,
      headline: `Aligned ${finalBias === 'BULLISH BIAS' ? 'bullish' : 'bearish'} educational bias.`,
      explanation: `${technical.summary} ${ai.simpleReasoning}`,
      uncertaintyLevel: ai.marketUncertainty,
      technicalBias: techBias,
      aiBias,
      disclaimer: EDUCATIONAL_DISCLAIMER,
    };
  }

  // Disagreement rule: ALWAYS return NEUTRAL / WAIT
  return {
    bias: 'NEUTRAL / WAIT',
    engineModeUsed: 'both',
    confidenceScore: Math.max(20, Math.min(55, Math.round(blendedConfidence * 0.72))),
    belowThreshold: true,
    agreementStatus: 'DISAGREE',
    agreementSummary: `Conflict detected: Technical Analysis reads ${techBias}, whereas Gemini AI reads ${aiBias}. Returning NEUTRAL / WAIT.`,
    headline: 'Engines disagree — stay cautious and wait.',
    explanation: `Technical summary: ${technical.summary} AI reasoning: ${ai.simpleReasoning} Conflict note: ${ai.indicatorConflicts}`,
    uncertaintyLevel: 'HIGH',
    technicalBias: techBias,
    aiBias,
    disclaimer: EDUCATIONAL_DISCLAIMER,
  };
}
