import dotenv from 'dotenv';
import { routedCall } from './router/llmRouter.js';

dotenv.config();

export async function callLLM(prompt, maxTokens = 1200, options = {}) {
  const result = await routedCall({
    task: options.task || 'quick_classify',
    severity: options.severity || 'MEDIUM',
    preferFree: options.preferFree ?? (process.env.PREFER_FREE_MODELS === 'true'),
    systemPrompt: options.systemPrompt || null,
    messages: [{ role: 'user', content: prompt }],
    maxTokens,
    expectJson: options.expectJson ?? true
  });

  return result.text;
}

export async function callLLMWithRouting(prompt, maxTokens = 1200, options = {}) {
  return routedCall({
    task: options.task || 'quick_classify',
    severity: options.severity || 'MEDIUM',
    preferFree: options.preferFree ?? (process.env.PREFER_FREE_MODELS === 'true'),
    systemPrompt: options.systemPrompt || null,
    messages: [{ role: 'user', content: prompt }],
    maxTokens,
    expectJson: options.expectJson ?? true
  });
}

export async function testAIConnection() {
  try {
    await callLLM(
      'Return compact JSON with rootCause, recommendedAction, actionReason, confidence, and humanSummary.',
      150,
      {
        task: 'quick_classify',
        severity: 'LOW',
        expectJson: true
      }
    );
    return true;
  } catch (error) {
    console.error('AI connection test failed:', error.message);
    return false;
  }
}
