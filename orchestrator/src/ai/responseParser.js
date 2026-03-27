/**
 * Parse AI response and extract JSON
 * Handles markdown code blocks and extra text
 */
export function parseAIResponse(responseText) {
  try {
    // Remove markdown code blocks if present
    let cleaned = String(responseText || '').trim();

    // Remove ```json and ``` markers
    cleaned = cleaned.replace(/```json\n?/gi, '');
    cleaned = cleaned.replace(/```\n?/g, '');
    cleaned = cleaned.trim();

    // Try to parse directly first
    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      // Fallback: extract JSON object from surrounding prose
      const firstBrace = cleaned.indexOf('{');
      const lastBrace = cleaned.lastIndexOf('}');
      if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
        throw new Error('No valid JSON object found in response');
      }
      const jsonSegment = cleaned.slice(firstBrace, lastBrace + 1);
      parsed = JSON.parse(jsonSegment);
    }

    // Validate required fields
    const required = ['rootCause', 'recommendedAction', 'actionReason', 'confidence', 'humanSummary'];
    for (const field of required) {
      if (!parsed[field]) {
        throw new Error(`Missing required field: ${field}`);
      }
    }

    // Validate recommendedAction is one of the allowed values
    const validActions = ['RESTART', 'ROLLBACK', 'SCALE_UP', 'INCREASE_TIMEOUT', 'ALERT_ONLY'];
    if (!validActions.includes(parsed.recommendedAction)) {
      console.warn(`Invalid action: ${parsed.recommendedAction}, defaulting to ALERT_ONLY`);
      parsed.recommendedAction = 'ALERT_ONLY';
    }

    // Validate confidence level
    const validConfidence = ['HIGH', 'MEDIUM', 'LOW'];
    if (!validConfidence.includes(parsed.confidence)) {
      console.warn(`Invalid confidence: ${parsed.confidence}, defaulting to LOW`);
      parsed.confidence = 'LOW';
    }

    return {
      success: true,
      data: parsed
    };
  } catch (error) {
    console.error('Failed to parse AI response:', error.message);
    console.error('Raw response:', responseText);

    return {
      success: false,
      error: error.message,
      rawResponse: responseText
    };
  }
}

/**
 * Create fallback response when AI fails
 */
export function createFallbackResponse(failureType) {
  const fallbackActions = {
    CRASH: 'RESTART',
    HIGH_ERROR_RATE: 'ALERT_ONLY',
    HIGH_LATENCY: 'SCALE_UP',
    CPU_SPIKE: 'SCALE_UP',
    MEMORY_PRESSURE: 'RESTART'
  };

  const action = fallbackActions[failureType] || 'ALERT_ONLY';

  return {
    rootCause: `Failure type: ${failureType}. AI analysis unavailable.`,
    recommendedAction: action,
    actionReason: 'Using rule-based fallback due to AI unavailability',
    confidence: 'LOW',
    humanSummary: `${failureType} detected - using fallback action`
  };
}
