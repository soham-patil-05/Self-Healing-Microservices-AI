import dotenv from 'dotenv';
import { callLLMWithRouting } from './llmClient.js';
import { buildAnalysisPrompt } from './promptBuilder.js';
import { parseAIResponse, createFallbackResponse } from './responseParser.js';
import { store, pushEvent } from '../store.js';
import { broadcastDashboardSnapshot } from '../api/websocket.js';
import { runReactAgent } from './agent/reactAgent.js';
import { getConsensusAnalysis } from './consensus/consensusEngine.js';
import { errorAi, logAi, warnAi } from './logger.js';

dotenv.config();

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

  const primaryFailure = incident.failures?.[0];
  logAi('ANALYZE_START', 'Starting incident analysis', {
    incidentId,
    service: incident.serviceName,
    severity: incident.severity,
    failure: primaryFailure?.type || 'UNKNOWN'
  });

  incident.status = 'ANALYZING';
  store.incidents.set(incidentId, incident);
  broadcastDashboardSnapshot('ai-analysis-started');

  try {
    const prompt = buildAnalysisPrompt(incident);
    const startedAt = Date.now();
    let finalAnalysis = null;
    let routingMeta = null;
    let source = 'AI';

    if (process.env.AI_AGENT_ENABLED !== 'false') {
      logAi('ANALYZE_PATH', 'Running agent investigation first', {
        incidentId,
        service: incident.serviceName
      });
      try {
        const agentRun = await runReactAgent(incident);
        if (agentRun?.finalResult) {
          finalAnalysis = {
            ...agentRun.finalResult,
            routingMeta: agentRun.routingMeta,
            investigationSteps: agentRun.steps,
            recoveryVerified: agentRun.finalResult.recoveryVerified
          };
          routingMeta = agentRun.routingMeta;
          source = 'AGENT';
          logAi('ANALYZE_PATH', 'Agent returned final analysis', {
            incidentId,
            service: incident.serviceName,
            action: finalAnalysis.recommendedAction,
            confidence: finalAnalysis.confidence
          });
        }
      } catch (agentError) {
        warnAi('ANALYZE_PATH', 'Agent investigation failed, continuing', {
          incidentId,
          service: incident.serviceName,
          error: agentError.message
        });
      }
    }

    if (!finalAnalysis && incident.severity === 'CRITICAL' && process.env.AI_CONSENSUS_ENABLED !== 'false') {
      logAi('ANALYZE_PATH', 'Running consensus analysis', {
        incidentId,
        service: incident.serviceName
      });
      try {
        finalAnalysis = await getConsensusAnalysis(prompt);
        routingMeta = finalAnalysis.routingMeta;
        source = 'CONSENSUS';
        logAi('ANALYZE_PATH', 'Consensus returned final analysis', {
          incidentId,
          service: incident.serviceName,
          action: finalAnalysis.recommendedAction,
          confidence: finalAnalysis.confidence,
          agreementPercent: finalAnalysis.agreementPercent
        });
      } catch (consensusError) {
        warnAi('ANALYZE_PATH', 'Consensus analysis failed, continuing', {
          incidentId,
          service: incident.serviceName,
          error: consensusError.message
        });
      }
    }

    if (!finalAnalysis) {
      logAi('ANALYZE_PATH', 'Running direct routed LLM analysis', {
        incidentId,
        service: incident.serviceName,
        task: incident.severity === 'CRITICAL' ? 'deep_analysis' : 'quick_classify'
      });
      const response = await callLLMWithRouting(prompt, 1200, {
        task: incident.severity === 'CRITICAL' ? 'deep_analysis' : 'quick_classify',
        severity: incident.severity || 'MEDIUM',
        expectJson: true
      });
      const parseResult = parseAIResponse(response.text);

      if (!parseResult.success) {
        throw new Error(`Failed to parse AI response: ${parseResult.error}`);
      }

      finalAnalysis = parseResult.data;
      routingMeta = response.routingMeta;
    }

    incident.aiAnalysis = {
      id: `analysis-${incidentId}`,
      ...finalAnalysis,
      routingMeta: finalAnalysis.routingMeta || routingMeta || null,
      usedConsensus: Boolean(finalAnalysis.usedConsensus),
      agreementPercent: finalAnalysis.agreementPercent || null,
      individualResponses: finalAnalysis.individualResponses || [],
      investigationSteps: finalAnalysis.investigationSteps || [],
      recoveryVerified: finalAnalysis.recoveryVerified ?? false,
      prompt,
      analysisTime: Date.now() - startedAt,
      timestamp: new Date()
    };
    incident.recommendedAction = {
      action: finalAnalysis.recommendedAction,
      source,
      confidence: finalAnalysis.confidence,
      reason: finalAnalysis.actionReason
    };
    incident.status = 'AWAITING_ACTION';
    logAi('ANALYZE_DONE', 'Incident analysis completed', {
      incidentId,
      service: incident.serviceName,
      source,
      action: finalAnalysis.recommendedAction,
      confidence: finalAnalysis.confidence,
      analysisTimeMs: incident.aiAnalysis.analysisTime,
      provider: (finalAnalysis.routingMeta || routingMeta)?.selectedProvider,
      model: (finalAnalysis.routingMeta || routingMeta)?.selectedModel
    });
  } catch (error) {
    const fallback = createFallbackResponse(primaryFailure?.type || 'UNKNOWN');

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
    errorAi('ANALYZE_FALLBACK', 'AI analysis failed, using fallback action', {
      incidentId,
      service: incident.serviceName,
      fallbackAction: fallback.recommendedAction,
      error: error.message
    });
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
    errorAi('AUTO_RECOVERY', 'Auto recovery failed after analysis', {
      incidentId,
      service: incident.serviceName,
      error: error.message
    });
  });

  return incident;
}
