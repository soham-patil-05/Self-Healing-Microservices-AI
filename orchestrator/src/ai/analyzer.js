import { callLLM } from './llmClient.js';
import { buildAnalysisPrompt } from './promptBuilder.js';
import { parseAIResponse, createFallbackResponse } from './responseParser.js';
import { store } from '../store.js';
import { wss } from '../index.js';

/**
 * Analyze an incident with AI
 * @param {string} incidentId - Incident ID
 */
export async function analyzeIncident(incidentId) {
  const incident = store.incidents.get(incidentId);
  if (!incident) {
    console.error(`Incident ${incidentId} not found`);
    return null;
  }

  console.log(`🤖 Starting AI analysis for ${incidentId}...`);
  incident.status = 'ANALYZING';
  store.incidents.set(incidentId, incident);

  try {
    // Build prompt
    const prompt = buildAnalysisPrompt(incident);

    // Call AI
    const startTime = Date.now();
    const response = await callLLM(prompt, 1000);
    const analysisTime = Date.now() - startTime;

    // Parse response
    const parseResult = parseAIResponse(response);

    if (!parseResult.success) {
      throw new Error(`Failed to parse AI response: ${parseResult.error}`);
    }

    // Update incident with AI analysis
    incident.aiAnalysis = {
      ...parseResult.data,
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

    console.log(`✅ AI analysis complete for ${incidentId}`);
    console.log(`   Root cause: ${parseResult.data.rootCause}`);
    console.log(
      `   Recommended: ${parseResult.data.recommendedAction} (${parseResult.data.confidence})`
    );
  } catch (error) {
    console.error(`❌ AI analysis failed for ${incidentId}:`, error.message);

    // Use fallback
    const primaryFailure = incident.failures?.[0]?.type || 'UNKNOWN';
    const fallback = createFallbackResponse(primaryFailure);

    incident.aiAnalysis = {
      ...fallback,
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

  // Save and broadcast
  store.incidents.set(incidentId, incident);
  broadcastToFrontend('incident-updated', incident);

  return incident;
}

/**
 * Broadcast to frontend
 */
function broadcastToFrontend(type, data) {
  if (!wss) {
    return;
  }

  const message = JSON.stringify({ type, data, timestamp: new Date() });

  wss.clients.forEach((client) => {
    if (client.readyState === 1) {
      client.send(message);
    }
  });
}
