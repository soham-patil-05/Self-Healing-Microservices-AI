import dotenv from 'dotenv';
import { callLLM } from '../providers/unifiedClient.js';
import { getModel } from '../providers/registry.js';
import { recordCall, isRateLimited } from './rateTracker.js';
import { isHealthy, recordFailure, recordSuccess } from './providerHealth.js';
import { recordLLMCall } from '../../store.js';
import { errorAi, logAi, warnAi } from '../logger.js';

dotenv.config();

export const ROUTING_PROFILES = {
  react_agent: {
    CRITICAL: [
      { provider: 'anthropic', model: 'claude-sonnet-4-5' },
      { provider: 'openai', model: 'gpt-4o' },
      { provider: 'gemini', model: 'gemini-2.5-pro' },
      { provider: 'groq', model: 'llama-3.3-70b-versatile' },
      { provider: 'openrouter', model: 'deepseek/deepseek-chat' }
    ],
    HIGH: [
      { provider: 'groq', model: 'llama-3.3-70b-versatile' },
      { provider: 'gemini', model: 'gemini-2.0-flash' },
      { provider: 'anthropic', model: 'claude-haiku-3-5' },
      { provider: 'openai', model: 'gpt-4o-mini' },
      { provider: 'openrouter', model: 'deepseek/deepseek-chat' }
    ],
    MEDIUM: [
      { provider: 'gemini', model: 'gemini-2.0-flash' },
      { provider: 'groq', model: 'llama-3.3-70b-versatile' },
      { provider: 'openrouter', model: 'google/gemma-3-27b-it:free' }
    ],
    LOW: [
      { provider: 'groq', model: 'qwen/qwen3-32b' },
      { provider: 'gemini', model: 'gemini-2.0-flash' },
      { provider: 'openrouter', model: 'meta-llama/llama-3.2-3b-instruct:free' }
    ]
  },
  quick_classify: {
    any: [
      { provider: 'groq', model: 'qwen/qwen3-32b' },
      { provider: 'gemini', model: 'gemini-2.0-flash' },
      { provider: 'groq', model: 'llama-3.3-70b-versatile' },
      { provider: 'groq', model: 'openai/gpt-oss-120b' },
      { provider: 'openrouter', model: 'meta-llama/llama-3.2-3b-instruct:free' },
      { provider: 'anthropic', model: 'claude-haiku-3-5' },
      { provider: 'openai', model: 'gpt-4o-mini' }
    ]
  },
  deep_analysis: {
    any: [
      { provider: 'gemini', model: 'gemini-2.5-pro' },
      { provider: 'anthropic', model: 'claude-sonnet-4-5' },
      { provider: 'openai', model: 'gpt-4o' },
      { provider: 'groq', model: 'openai/gpt-oss-120b' },
      { provider: 'groq', model: 'llama-3.3-70b-versatile' },
      { provider: 'groq', model: 'qwen/qwen3-32b' },
      { provider: 'openrouter', model: 'deepseek/deepseek-chat' }
    ]
  },
  summarize: {
    any: [
      { provider: 'groq', model: 'qwen/qwen3-32b' },
      { provider: 'groq', model: 'llama-3.3-70b-versatile' },
      { provider: 'groq', model: 'openai/gpt-oss-120b' },
      { provider: 'gemini', model: 'gemini-2.0-flash' },
      { provider: 'openrouter', model: 'google/gemma-3-27b-it:free' },
      { provider: 'anthropic', model: 'claude-haiku-3-5' }
    ]
  },
  consensus: {
    any: [
      { provider: 'groq', model: 'llama-3.3-70b-versatile' },
      { provider: 'gemini', model: 'gemini-2.0-flash' },
      { provider: 'openrouter', model: 'google/gemma-3-27b-it:free' }
    ]
  }
};

function getProfileCandidates(task, severity) {
  const profile = ROUTING_PROFILES[task] || ROUTING_PROFILES.quick_classify;
  return profile[severity] || profile.any || profile.MEDIUM || [];
}

function reorderForFree(candidates) {
  const free = [];
  const paid = [];

  for (const candidate of candidates) {
    const model = getModel(candidate.provider, candidate.model);
    if (!model) {
      continue;
    }

    if (model.costTier === 'free') {
      free.push(candidate);
    } else {
      paid.push(candidate);
    }
  }

  return [...free, ...paid];
}

function buildResponseSchema() {
  return {
    type: 'object',
    properties: {
      rootCause: { type: 'string' },
      recommendedAction: { type: 'string' },
      actionReason: { type: 'string' },
      confidence: { type: 'string' },
      humanSummary: { type: 'string' }
    }
  };
}

export async function routedCall({
  task = 'quick_classify',
  severity = 'MEDIUM',
  preferFree = false,
  requiresTools = false,
  responseSchema = null,
  ...callArgs
}) {
  let candidates = [...getProfileCandidates(task, severity)];
  const errors = [];

  if (preferFree) {
    candidates = reorderForFree(candidates);
  }

  if (requiresTools) {
    candidates = candidates.filter((candidate) => getModel(candidate.provider, candidate.model)?.supportsTools);
  }

  logAi('ROUTER_START', 'Routing LLM request', {
    task,
    severity,
    preferFree,
    requiresTools,
    candidates: candidates.map((candidate) => `${candidate.provider}/${candidate.model}`).join(',')
  });

  for (const candidate of candidates) {
    const model = getModel(candidate.provider, candidate.model);
    if (!model?.apiKey) {
      continue;
    }

    if (isRateLimited(candidate.provider, candidate.model)) {
      warnAi('ROUTER_SKIP', 'Skipping rate-limited model', {
        task,
        severity,
        provider: candidate.provider,
        model: candidate.model
      });
      continue;
    }

    if (!isHealthy(candidate.provider)) {
      warnAi('ROUTER_SKIP', 'Skipping unhealthy provider', {
        task,
        severity,
        provider: candidate.provider,
        model: candidate.model
      });
      continue;
    }

    try {
      logAi('ROUTER_TRY', 'Trying model', {
        task,
        severity,
        provider: candidate.provider,
        model: candidate.model,
        attempt: errors.length + 1
      });
      const result = await callLLM({
        provider: candidate.provider,
        model: candidate.model,
        maxTokens: model.maxTokens,
        responseSchema: responseSchema || (callArgs.expectJson ? buildResponseSchema() : null),
        ...callArgs
      });

      recordCall(candidate.provider, candidate.model);
      recordSuccess(candidate.provider);

      const routingMeta = {
        task,
        severity,
        selectedProvider: candidate.provider,
        selectedModel: candidate.model,
        costTier: model.costTier,
        preferFree,
        requiresTools,
        candidatesTried: errors.length + 1
      };

      recordLLMCall({
        provider: candidate.provider,
        model: candidate.model,
        task,
        severity,
        costTier: model.costTier,
        latencyMs: result.latencyMs,
        success: true
      });

      logAi('ROUTER_OK', 'Model completed request', {
        task,
        severity,
        provider: candidate.provider,
        model: candidate.model,
        latencyMs: result.latencyMs,
        stopReason: result.stopReason
      });

      return {
        ...result,
        routingMeta
      };
    } catch (error) {
      errors.push({
        candidate,
        error: error.message
      });
      recordFailure(candidate.provider);
      recordLLMCall({
        provider: candidate.provider,
        model: candidate.model,
        task,
        severity,
        costTier: model?.costTier || 'unknown',
        latencyMs: null,
        success: false,
        error: error.message
      });

      warnAi('ROUTER_FAIL', 'Model request failed', {
        task,
        severity,
        provider: candidate.provider,
        model: candidate.model,
        error: error.message
      });
    }
  }

  const details = errors.map((entry) => `${entry.candidate.provider}/${entry.candidate.model}: ${entry.error}`).join('; ');
  errorAi('ROUTER_EXHAUSTED', 'All candidate models failed', {
    task,
    severity,
    details
  });
  throw new Error(details || `No configured providers available for task=${task}`);
}
