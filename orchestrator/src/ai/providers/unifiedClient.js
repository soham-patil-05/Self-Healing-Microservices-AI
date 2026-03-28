import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';
import { getProvider } from './registry.js';

const geminiClients = new Map();

function getGeminiClient(apiKey) {
  if (!geminiClients.has(apiKey)) {
    geminiClients.set(apiKey, new GoogleGenerativeAI(apiKey));
  }

  return geminiClients.get(apiKey);
}

function normalizeMessages(messages = [], systemPrompt = null) {
  const normalized = [];

  if (systemPrompt) {
    normalized.push({ role: 'system', content: systemPrompt });
  }

  for (const message of messages) {
    if (!message?.content) {
      continue;
    }

    normalized.push({
      role: message.role || 'user',
      content: String(message.content)
    });
  }

  return normalized;
}

function toAnthropicMessages(messages) {
  return messages
    .filter((message) => message.role !== 'system')
    .map((message) => ({
      role: message.role === 'assistant' ? 'assistant' : 'user',
      content: [{ type: 'text', text: message.content }]
    }));
}

function toOpenAIMessages(messages) {
  return messages.map((message) => ({
    role: message.role === 'system' ? 'system' : message.role === 'assistant' ? 'assistant' : 'user',
    content: message.content
  }));
}

function buildGeminiSchema(responseSchema = null) {
  if (!responseSchema) {
    return undefined;
  }

  const typeMap = {
    object: SchemaType.OBJECT,
    string: SchemaType.STRING,
    number: SchemaType.NUMBER,
    integer: SchemaType.INTEGER,
    boolean: SchemaType.BOOLEAN,
    array: SchemaType.ARRAY
  };

  const convertNode = (node) => {
    if (!node || typeof node !== 'object') {
      return node;
    }

    const converted = { ...node };
    if (typeof converted.type === 'string') {
      converted.type = typeMap[converted.type.toLowerCase()] || converted.type;
    }

    if (converted.properties) {
      converted.properties = Object.fromEntries(
        Object.entries(converted.properties).map(([key, value]) => [key, convertNode(value)])
      );
    }

    if (converted.items) {
      converted.items = convertNode(converted.items);
    }

    return converted;
  };

  if (responseSchema.type && responseSchema.properties) {
    return convertNode(responseSchema);
  }

  return {
    type: SchemaType.OBJECT,
    properties: {}
  };
}

function toGeminiContents(messages) {
  return messages
    .filter((message) => message.role !== 'system')
    .map((message) => ({
      role: message.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: message.content }]
    }));
}

async function parseJson(response) {
  const data = await response.json();
  if (!response.ok || data.error) {
    const errorMessage = data.error?.message || data.error || response.statusText || 'Request failed';
    throw new Error(errorMessage);
  }

  return data;
}

async function callAnthropic(options) {
  const startedAt = Date.now();
  const providerConfig = getProvider('anthropic');
  const messages = normalizeMessages(options.messages, options.systemPrompt);
  const systemMessage = messages.find((message) => message.role === 'system')?.content || undefined;

  const response = await fetch(providerConfig.baseURL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': providerConfig.apiKey,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model: options.model,
      max_tokens: options.maxTokens || 1024,
      temperature: options.temperature ?? 0.1,
      ...(systemMessage ? { system: systemMessage } : {}),
      messages: toAnthropicMessages(messages)
    })
  });

  const data = await parseJson(response);
  const text = (data.content || [])
    .filter((part) => part.type === 'text')
    .map((part) => part.text)
    .join('\n')
    .trim();

  return {
    text,
    toolCalls: null,
    stopReason: data.stop_reason === 'max_tokens' ? 'max_tokens' : 'end_turn',
    usage: {
      inputTokens: data.usage?.input_tokens || 0,
      outputTokens: data.usage?.output_tokens || 0
    },
    provider: 'anthropic',
    model: options.model,
    latencyMs: Date.now() - startedAt
  };
}

async function callOpenAICompatible(provider, extraHeaders = {}, options) {
  const startedAt = Date.now();
  const providerConfig = getProvider(provider);
  const messages = normalizeMessages(options.messages, options.systemPrompt);

  const response = await fetch(providerConfig.baseURL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${providerConfig.apiKey}`,
      ...extraHeaders
    },
    body: JSON.stringify({
      model: options.model,
      temperature: options.temperature ?? 0.1,
      max_tokens: options.maxTokens || 1024,
      messages: toOpenAIMessages(messages)
    })
  });

  const data = await parseJson(response);
  const choice = data.choices?.[0] || {};
  const message = choice.message || {};

  return {
    text: message.content || '',
    toolCalls: null,
    stopReason: choice.finish_reason === 'length' ? 'max_tokens' : 'end_turn',
    usage: {
      inputTokens: data.usage?.prompt_tokens || 0,
      outputTokens: data.usage?.completion_tokens || 0
    },
    provider,
    model: options.model,
    latencyMs: Date.now() - startedAt
  };
}

async function callGemini(options) {
  const startedAt = Date.now();
  const providerConfig = getProvider('gemini');
  const client = getGeminiClient(providerConfig.apiKey);
  const messages = normalizeMessages(options.messages, options.systemPrompt);
  const systemInstruction = messages.find((message) => message.role === 'system')?.content || null;

  const model = client.getGenerativeModel({
    model: options.model,
    generationConfig: {
      maxOutputTokens: options.maxTokens || 1024,
      temperature: options.temperature ?? 0.1,
      ...(options.expectJson ? { responseMimeType: 'application/json' } : {}),
      ...(options.responseSchema ? { responseSchema: buildGeminiSchema(options.responseSchema) } : {})
    }
  });

  const result = await model.generateContent({
    contents: toGeminiContents(messages),
    ...(systemInstruction ? {
      systemInstruction: {
        parts: [{ text: systemInstruction }]
      }
    } : {})
  });

  const response = await result.response;
  const text = String(response.text() || '').trim();
  const candidate = response.candidates?.[0] || {};

  return {
    text,
    toolCalls: null,
    stopReason: candidate.finishReason === 'MAX_TOKENS' ? 'max_tokens' : 'end_turn',
    usage: {
      inputTokens: response.usageMetadata?.promptTokenCount || 0,
      outputTokens: response.usageMetadata?.candidatesTokenCount || 0
    },
    provider: 'gemini',
    model: options.model,
    latencyMs: Date.now() - startedAt
  };
}

export async function callLLM({
  provider,
  model,
  messages = [],
  systemPrompt = null,
  maxTokens = 1024,
  temperature = 0.1,
  expectJson = false,
  responseSchema = null
}) {
  const providerConfig = getProvider(provider);
  if (!providerConfig) {
    throw new Error(`Unknown provider: ${provider}`);
  }

  if (!providerConfig.apiKey) {
    throw new Error(`Missing API key for ${provider}`);
  }

  const options = {
    provider,
    model,
    messages,
    systemPrompt,
    maxTokens,
    temperature,
    expectJson,
    responseSchema
  };

  switch (provider) {
    case 'anthropic':
      return callAnthropic(options);
    case 'openai':
      return callOpenAICompatible('openai', {}, options);
    case 'groq':
      return callOpenAICompatible('groq', {}, options);
    case 'openrouter':
      return callOpenAICompatible('openrouter', {
        'HTTP-Referer': process.env.OPENROUTER_REFERER || 'https://self-healing-microservices.local',
        'X-Title': process.env.OPENROUTER_TITLE || 'Self-Healing Microservices'
      }, options);
    case 'gemini':
      return callGemini(options);
    default:
      throw new Error(`No handler configured for provider: ${provider}`);
  }
}
