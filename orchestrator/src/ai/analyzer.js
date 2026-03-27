import { callLLM } from './llmClient.js';
import { buildAnalysisPrompt } from './promptBuilder.js';
import { parseAIResponse, createFallbackResponse } from './responseParser.js';
import { store, pushEvent } from '../store.js';
import { broadcastDashboardSnapshot } from '../api/websocket.js';

async function maybeAutoApplyRecovery(incidentId) {
  const incident = store.incidents.get(incidentId);
  if (!incident?.recommendedAction) {
    return;
  }

  if (store.recoveryMode !== 'AUTO' || incident.recommendedAction.confidence !== 'HIGH') {
    return;
  }

  const { applyRecoveryAction } = await import('../recovery/actionEngine.js');
  await applyRecoveryAction(incidentId);
}

export async function analyzeIncident(incidentId) {
  const incident = store.incidents.get(incidentId);
  if (!incident) {
    return null;
  }

  incident.status = 'ANALYZING';
  store.incidents.set(incidentId, incident);
  broadcastDashboardSnapshot('ai-analysis-started');

  try {
    const prompt = buildAnalysisPrompt(incident);
    const startedAt = Date.now();
    const response = await callLLM(prompt, 1200);
    const analysisTime = Date.now() - startedAt;
    const parseResult = parseAIResponse(response);

    if (!parseResult.success) {
      throw new Error(`Failed to parse AI response: ${parseResult.error}`);
    }

    incident.aiAnalysis = {
      id: `analysis-${incidentId}`,
      ...parseResult.data,
      prompt,
      analysisTime,
      timestamp: new Date()
    };
    incident.recommendedAction = {
      action: parseResult.data.recommendedAction,
      source: 'AI',
      confidence: parseResult.data.confidence,
      reason: parseResult.data.actionReason
    };
    incident.status = 'AWAITING_ACTION';
  } catch (error) {
    const primaryFailure = incident.failures?.[0]?.type || 'UNKNOWN';
    const fallback = createFallbackResponse(primaryFailure);

    incident.aiAnalysis = {
      id: `analysis-${incidentId}`,
      ...fallback,
      prompt: incident.aiAnalysis?.prompt || buildAnalysisPrompt(incident),
      analysisTime: 0,
      timestamp: new Date(),
      error: error.message
    };
    incident.recommendedAction = {
      action: fallback.recommendedAction,
      source: 'FALLBACK',
      confidence: 'LOW',
      reason: 'AI analysis failed, using rule-based fallback'
    };
    incident.status = 'AWAITING_ACTION';
  }

  store.incidents.set(incidentId, incident);
  pushEvent(
    'AI',
    `Analysis complete for ${incident.serviceName}: ${incident.recommendedAction.action}`,
    incident.serviceName,
    {
      incidentId,
      action: incident.recommendedAction.action,
      confidence: incident.recommendedAction.confidence
    }
  );
  broadcastDashboardSnapshot('ai-analysis-complete');

  maybeAutoApplyRecovery(incidentId).catch((error) => {
    console.error('Auto recovery failed:', error.message);
  });

  return incident;
}
