import dotenv from 'dotenv';
import { broadcastDashboardSnapshot } from '../../api/websocket.js';
import { routedCall } from '../router/llmRouter.js';
import { buildAgentSystemPrompt, buildAgentUserMessage } from './prompts.js';
import { executeTool, getAvailableTools } from './toolBridge.js';
import { pushEvent, upsertAgentRun } from '../../store.js';
import { logAi, summarizeObservation, summarizeValue, warnAi } from '../logger.js';

dotenv.config();

const MAX_AGENT_STEPS = parseInt(process.env.AI_AGENT_MAX_STEPS, 10) || 8;

function extractJson(text) {
  const cleaned = String(text || '').trim().replace(/```json/gi, '').replace(/```/g, '').trim();
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');

  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('No JSON object found in agent response');
  }

  return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
}

function createAgentRun(incident) {
  return {
    id: `agent-${incident.id}`,
    incidentId: incident.id,
    serviceName: incident.serviceName,
    severity: incident.severity,
    status: 'RUNNING',
    startedAt: new Date().toISOString(),
    completedAt: null,
    totalSteps: 0,
    steps: [],
    finalResult: null,
    routingMeta: null
  };
}

function normalizeFinalResult(result = {}) {
  const validActions = ['RESTART', 'ROLLBACK', 'SCALE_UP', 'INCREASE_TIMEOUT', 'ALERT_ONLY'];
  const validConfidence = ['HIGH', 'MEDIUM', 'LOW'];

  return {
    rootCause: result.rootCause || 'Unable to determine a precise root cause.',
    recommendedAction: validActions.includes(result.recommendedAction)
      ? result.recommendedAction
      : 'ALERT_ONLY',
    actionReason: result.actionReason || 'Additional investigation is required.',
    confidence: validConfidence.includes(result.confidence) ? result.confidence : 'LOW',
    humanSummary: result.humanSummary || result.rootCause || 'No summary available.',
    actionsTaken: Array.isArray(result.actionsTaken) ? result.actionsTaken : [],
    recoveryVerified: Boolean(result.recoveryVerified)
  };
}

function persistAgentRun(agentRun, reason = 'agent-update') {
  upsertAgentRun(agentRun);
  broadcastDashboardSnapshot(reason);
}

export async function runReactAgent(incident) {
  const tools = getAvailableTools();
  const systemPrompt = buildAgentSystemPrompt(tools);
  const agentRun = createAgentRun(incident);

  logAi('AGENT_START', 'Starting agent investigation', {
    incidentId: incident.id,
    service: incident.serviceName,
    severity: incident.severity,
    maxSteps: MAX_AGENT_STEPS
  });

  pushEvent('AI', `Agent investigation started for ${incident.serviceName}`, incident.serviceName, {
    incidentId: incident.id
  });
  persistAgentRun(agentRun, 'agent-started');

  for (let stepNumber = 1; stepNumber <= MAX_AGENT_STEPS; stepNumber += 1) {
    const userMessage = buildAgentUserMessage(incident, agentRun.steps);
    logAi('AGENT_STEP', 'Requesting next agent step', {
      incidentId: incident.id,
      service: incident.serviceName,
      step: stepNumber,
      completedSteps: agentRun.steps.length
    });
    const response = await routedCall({
      task: 'react_agent',
      severity: incident.severity || 'MEDIUM',
      preferFree: process.env.PREFER_FREE_MODELS === 'true',
      messages: [{ role: 'user', content: userMessage }],
      systemPrompt,
      maxTokens: 1200,
      expectJson: true
    });

    const parsed = extractJson(response.text);
    agentRun.routingMeta = response.routingMeta;

    if (parsed.type === 'tool') {
      const step = {
        stepNumber,
        thought: parsed.thought || '',
        tool: parsed.tool,
        input: parsed.input || {},
        observation: null,
        routingMeta: response.routingMeta,
        createdAt: new Date().toISOString()
      };

      logAi('AGENT_TOOL', 'Agent selected tool', {
        incidentId: incident.id,
        service: incident.serviceName,
        step: stepNumber,
        tool: step.tool,
        thought: step.thought,
        input: summarizeValue(step.input)
      });

      let observation;
      try {
        observation = await executeTool(step.tool, step.input);
      } catch (toolError) {
        observation = { error: toolError.message };
        warnAi('AGENT_TOOL', 'Tool execution failed', {
          incidentId: incident.id,
          service: incident.serviceName,
          step: stepNumber,
          tool: step.tool,
          error: toolError.message
        });
      }
      step.observation = observation;
      agentRun.steps.push(step);
      agentRun.totalSteps = agentRun.steps.length;

      logAi('AGENT_OBSERVE', 'Tool observation received', {
        incidentId: incident.id,
        service: incident.serviceName,
        step: stepNumber,
        tool: step.tool,
        observation: summarizeObservation(observation)
      });

      pushEvent('AI', `Agent used ${step.tool} for ${incident.serviceName}`, incident.serviceName, {
        incidentId: incident.id,
        step: stepNumber,
        tool: step.tool
      });
      persistAgentRun(agentRun, 'agent-step');
      continue;
    }

    if (parsed.type === 'final') {
      agentRun.finalResult = normalizeFinalResult(parsed.result);
      agentRun.status = 'COMPLETE';
      agentRun.totalSteps = agentRun.steps.length;
      agentRun.completedAt = new Date().toISOString();

      logAi('AGENT_DONE', 'Agent investigation completed', {
        incidentId: incident.id,
        service: incident.serviceName,
        steps: agentRun.steps.length,
        action: agentRun.finalResult.recommendedAction,
        confidence: agentRun.finalResult.confidence,
        provider: agentRun.routingMeta?.selectedProvider,
        model: agentRun.routingMeta?.selectedModel
      });

      pushEvent('AI', `Agent investigation completed for ${incident.serviceName}`, incident.serviceName, {
        incidentId: incident.id,
        confidence: agentRun.finalResult.confidence,
        recommendedAction: agentRun.finalResult.recommendedAction
      });
      persistAgentRun(agentRun, 'agent-complete');
      return agentRun;
    }

    throw new Error('Agent returned an unknown response type');
  }

  agentRun.status = 'MAX_STEPS_REACHED';
  agentRun.completedAt = new Date().toISOString();
  agentRun.totalSteps = agentRun.steps.length;
  agentRun.finalResult = normalizeFinalResult({
    rootCause: 'Agent reached the investigation step limit before converging.',
    recommendedAction: 'ALERT_ONLY',
    actionReason: 'Manual investigation is safer when the agent cannot converge quickly.',
    confidence: 'LOW',
    humanSummary: 'Agent reached its step limit and is escalating for human review.',
    actionsTaken: [],
    recoveryVerified: false
  });

  warnAi('AGENT_MAX', 'Agent reached max investigation steps', {
    incidentId: incident.id,
    service: incident.serviceName,
    maxSteps: MAX_AGENT_STEPS
  });

  persistAgentRun(agentRun, 'agent-max-steps');
  return agentRun;
}
