import dotenv from 'dotenv';

dotenv.config();

export const PROVIDERS = {
  anthropic: {
    name: 'Anthropic',
    provider: 'anthropic',
    apiKey: process.env.ANTHROPIC_API_KEY || '',
    baseURL: 'https://api.anthropic.com/v1/messages',
    models: {
      'claude-sonnet-4-5': {
        costTier: 'premium',
        contextWindow: 200000,
        tokensPerSec: 120,
        strengths: ['deep_reasoning', 'structured_output', 'tool_use'],
        maxTokens: 2048,
        supportsTools: true
      },
      'claude-haiku-3-5': {
        costTier: 'low',
        contextWindow: 200000,
        tokensPerSec: 300,
        strengths: ['speed', 'summaries', 'simple_tasks'],
        maxTokens: 1024,
        supportsTools: true
      }
    }
  },
  openai: {
    name: 'OpenAI',
    provider: 'openai',
    apiKey: process.env.OPENAI_API_KEY || '',
    baseURL: 'https://api.openai.com/v1/chat/completions',
    models: {
      'gpt-4o': {
        costTier: 'premium',
        contextWindow: 128000,
        tokensPerSec: 100,
        strengths: ['reasoning', 'structured_output', 'tool_use'],
        maxTokens: 4096,
        supportsTools: true
      },
      'gpt-4o-mini': {
        costTier: 'low',
        contextWindow: 128000,
        tokensPerSec: 200,
        strengths: ['speed', 'cost_effective', 'tool_use'],
        maxTokens: 2048,
        supportsTools: true
      }
    }
  },
  gemini: {
    name: 'Google Gemini',
    provider: 'gemini',
    apiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '',
    baseURL: 'https://generativelanguage.googleapis.com/v1beta/models',
    models: {
      'gemini-2.5-flash': {
        costTier: 'free',
        contextWindow: 1000000,
        tokensPerSec: 500,
        strengths: ['speed', 'long_context', 'free'],
        maxTokens: 2048,
        supportsTools: true,
        rateLimit: { requestsPerMinute: 15 }
      },
      'gemini-2.5-pro': {
        costTier: 'mid',
        contextWindow: 2000000,
        tokensPerSec: 150,
        strengths: ['deep_reasoning', 'complex_analysis', 'long_context'],
        maxTokens: 4096,
        supportsTools: true
      }
    }
  },
  groq: {
    name: 'Groq',
    provider: 'groq',
    apiKey: process.env.GROQ_API_KEY || '',
    baseURL: 'https://api.groq.com/openai/v1/chat/completions',
    models: {
      'openai/gpt-oss-120b': {
        costTier: 'free',
        contextWindow: 131072,
        tokensPerSec: 450,
        strengths: ['reasoning', 'free', 'deep_analysis'],
        maxTokens: 2048,
        supportsTools: false,
        rateLimit: { requestsPerMinute: 30 }
      },
      'llama-3.3-70b-versatile': {
        costTier: 'free',
        contextWindow: 128000,
        tokensPerSec: 800,
        strengths: ['speed', 'free', 'reasoning'],
        maxTokens: 2048,
        supportsTools: true,
        rateLimit: { requestsPerMinute: 30 }
      },
      'qwen/qwen3-32b': {
        costTier: 'free',
        contextWindow: 128000,
        tokensPerSec: 650,
        strengths: ['speed', 'free', 'balanced_reasoning'],
        maxTokens: 2048,
        supportsTools: false,
        rateLimit: { requestsPerMinute: 30 }
      }
    }
  },
  openrouter: {
    name: 'OpenRouter',
    provider: 'openrouter',
    apiKey: process.env.OPENROUTER_API_KEY || '',
    baseURL: 'https://openrouter.ai/api/v1/chat/completions',
    models: {
      'meta-llama/llama-3.2-3b-instruct:free': {
        costTier: 'free',
        contextWindow: 131072,
        tokensPerSec: 400,
        strengths: ['free', 'speed'],
        maxTokens: 1024,
        supportsTools: false
      },
      'google/gemma-3-27b-it:free': {
        costTier: 'free',
        contextWindow: 8192,
        tokensPerSec: 350,
        strengths: ['free', 'reasoning'],
        maxTokens: 1024,
        supportsTools: false
      },
      'deepseek/deepseek-chat': {
        costTier: 'low',
        contextWindow: 64000,
        tokensPerSec: 200,
        strengths: ['reasoning', 'cost_effective', 'coding'],
        maxTokens: 2048,
        supportsTools: true
      }
    }
  }
};

export function getProvider(provider) {
  return PROVIDERS[provider] || null;
}

export function getModel(provider, modelId) {
  const providerConfig = getProvider(provider);
  const model = providerConfig?.models?.[modelId];
  if (!providerConfig || !model) {
    return null;
  }

  return {
    ...model,
    provider,
    modelId,
    apiKey: providerConfig.apiKey,
    baseURL: providerConfig.baseURL,
    providerName: providerConfig.name
  };
}

export function isProviderConfigured(provider) {
  return Boolean(getProvider(provider)?.apiKey);
}

export function getAvailableModels() {
  return Object.entries(PROVIDERS).flatMap(([provider, config]) =>
    Object.keys(config.models).map((modelId) => getModel(provider, modelId))
  );
}

export function getFreeModels() {
  return getAvailableModels().filter((model) => model?.costTier === 'free');
}

export function getProviderSnapshot() {
  return Object.fromEntries(
    Object.entries(PROVIDERS).map(([provider, config]) => [
      provider,
      {
        provider,
        name: config.name,
        configured: Boolean(config.apiKey),
        models: Object.entries(config.models).map(([modelId, model]) => ({
          modelId,
          costTier: model.costTier,
          strengths: model.strengths,
          supportsTools: model.supportsTools
        }))
      }
    ])
  );
}
