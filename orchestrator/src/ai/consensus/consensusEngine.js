import dotenv from 'dotenv';
import { callLLM } from '../providers/unifiedClient.js';
import { getModel } from '../providers/registry.js';
import { recordLLMCall } from '../../store.js';
import { parseAIResponse } from '../responseParser.js';
import { errorAi, logAi, warnAi } from '../logger.js';

dotenv.config();

const CONSENSUS_MODELS = [
  { provider: 'groq', model: 'llama-3.3-70b-versatile' },
  { provider: 'gemini', model: 'gemini-2.0-flash' },
  { provider: 'openrouter', model: 'google/gemma-3-27b-it:free' }
];

function countVotes(values) {
  return values.reduce((accumulator, value) => {
    accumulator[value] = (accumulator[value] || 0) + 1;
    return accumulator;
  }, {});
}

function normalizeConfidence(agreementPercent) {
  if (agreementPercent >= 100) {
    return 'HIGH';
  }
  if (agreementPercent >= 67) {
    return 'MEDIUM';
  }
  return 'LOW';
}

export async function getConsensusAnalysis(prompt) {
  const enabledModels = CONSENSUS_MODELS
    .map(({ provider, model }) => getModel(provider, model))
    .filter((model) => Boolean(model?.apiKey));

  if (enabledModels.length === 0) {
    errorAi('CONSENSUS_START', 'No configured models available for consensus');
    throw new Error('No configured models available for consensus');
  }

  logAi('CONSENSUS_START', 'Starting consensus analysis', {
    modelCount: enabledModels.length,
    models: enabledModels.map((model) => `${model.provider}/${model.modelId}`).join(',')
  });

  const responses = await Promise.allSettled(
    enabledModels.map(async (model) => {
      try {
        logAi('CONSENSUS_TRY', 'Calling consensus model', {
          provider: model.provider,
          model: model.modelId
        });

        const result = await callLLM({
          provider: model.provider,
          model: model.modelId,
          messages: [{ role: 'user', content: prompt }],
          systemPrompt: 'You are an expert SRE. Return compact JSON only.',
          maxTokens: Math.min(model.maxTokens, 900),
          expectJson: true
        });

        recordLLMCall({
          provider: model.provider,
          model: model.modelId,
          task: 'consensus',
          severity: 'CRITICAL',
          costTier: model.costTier,
          latencyMs: result.latencyMs,
          success: true
        });

        const parsed = parseAIResponse(result.text);
        if (!parsed.success) {
          throw new Error(parsed.error);
        }

        logAi('CONSENSUS_OK', 'Consensus model returned analysis', {
          provider: model.provider,
          model: model.modelId,
          latencyMs: result.latencyMs,
          action: parsed.data.recommendedAction,
          confidence: parsed.data.confidence
        });

        return {
          provider: model.provider,
          model: model.modelId,
          latencyMs: result.latencyMs,
          analysis: parsed.data
        };
      } catch (error) {
        warnAi('CONSENSUS_FAIL', 'Consensus model failed', {
          provider: model.provider,
          model: model.modelId,
          error: error.message
        });
        throw error;
      }
    })
  );

  const successful = responses
    .filter((response) => response.status === 'fulfilled')
    .map((response) => response.value);

  if (successful.length === 0) {
    errorAi('CONSENSUS_FAIL', 'All consensus models failed');
    throw new Error('All consensus models failed');
  }

  const actions = successful.map((response) => response.analysis.recommendedAction);
  const actionVotes = countVotes(actions);
  const [topAction, topCount] = Object.entries(actionVotes).sort((left, right) => right[1] - left[1])[0];
  const agreementPercent = Math.round((topCount / successful.length) * 100);
  const winner = successful.find((response) => response.analysis.recommendedAction === topAction);

  const consensusResult = {
    ...winner.analysis,
    confidence: normalizeConfidence(agreementPercent),
    agreementPercent,
    voteBreakdown: actionVotes,
    individualResponses: successful.map((response) => ({
      provider: response.provider,
      model: response.model,
      latencyMs: response.latencyMs,
      recommendedAction: response.analysis.recommendedAction,
      confidence: response.analysis.confidence,
      agreed: response.analysis.recommendedAction === topAction
    })),
    usedConsensus: true,
    routingMeta: {
      task: 'consensus',
      severity: 'CRITICAL',
      selectedProvider: 'consensus',
      selectedModel: topAction,
      costTier: 'free',
      preferFree: true,
      requiresTools: false,
      candidatesTried: successful.length
    }
  };

  recordLLMCall({
    provider: 'consensus',
    model: 'multi-provider-vote',
    task: 'consensus',
    severity: 'CRITICAL',
    costTier: 'free',
    latencyMs: Math.max(...successful.map((response) => response.latencyMs || 0)),
    success: true,
    usedConsensus: true,
    agreementPercent,
    individualResponses: consensusResult.individualResponses
  });

  logAi('CONSENSUS_DONE', 'Consensus analysis completed', {
    agreementPercent,
    recommendedAction: consensusResult.recommendedAction,
    confidence: consensusResult.confidence,
    voteBreakdown: actionVotes
  });

  return consensusResult;
}
