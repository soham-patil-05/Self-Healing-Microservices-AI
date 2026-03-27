import { FinishReason, GoogleGenerativeAI, SchemaType } from '@google/generative-ai';
import dotenv from 'dotenv';

dotenv.config();

const API_KEY = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
const MODEL = process.env.AI_MODEL || 'gemini-2.0-flash';

const RESPONSE_SCHEMA = {
  type: SchemaType.OBJECT,
  required: ['rootCause', 'recommendedAction', 'actionReason', 'confidence', 'humanSummary'],
  properties: {
    rootCause: {
      type: SchemaType.STRING,
      description: 'Short root cause explanation.'
    },
    recommendedAction: {
      type: SchemaType.STRING,
      enum: ['RESTART', 'ROLLBACK', 'SCALE_UP', 'INCREASE_TIMEOUT', 'ALERT_ONLY']
    },
    actionReason: {
      type: SchemaType.STRING,
      description: 'Short reason why the action is appropriate.'
    },
    confidence: {
      type: SchemaType.STRING,
      enum: ['HIGH', 'MEDIUM', 'LOW']
    },
    humanSummary: {
      type: SchemaType.STRING,
      description: 'One concise dashboard summary sentence.'
    }
  }
};

let genAI = null;

function getClient() {
  if (!API_KEY) {
    throw new Error('Missing GEMINI_API_KEY (or GOOGLE_API_KEY) in environment');
  }

  if (!genAI) {
    genAI = new GoogleGenerativeAI(API_KEY);
  }

  return genAI;
}

async function generateStructuredContent(prompt, maxTokens) {
  const client = getClient();
  const model = client.getGenerativeModel({
    model: MODEL,
    generationConfig: {
      maxOutputTokens: maxTokens,
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA
    }
  });

  const result = await model.generateContent(prompt);
  const response = await result.response;
  const text = response.text();
  const finishReason = response.candidates?.[0]?.finishReason;

  return {
    text,
    finishReason
  };
}

export async function callLLM(prompt, maxTokens = 1200) {
  try {
    console.log(`Calling Gemini (${MODEL})...`);

    const attempts = [
      {
        prompt,
        maxTokens
      },
      {
        prompt: `${prompt}\n\nIMPORTANT: Keep every string under 160 characters and return compact minified JSON only.`,
        maxTokens: Math.max(maxTokens * 2, 2000)
      }
    ];

    let lastText = '';
    let lastFinishReason = null;

    for (let index = 0; index < attempts.length; index += 1) {
      const attempt = attempts[index];
      const { text, finishReason } = await generateStructuredContent(attempt.prompt, attempt.maxTokens);
      const trimmed = String(text || '').trim();

      lastText = trimmed;
      lastFinishReason = finishReason;

      const looksComplete = trimmed.startsWith('{') && trimmed.endsWith('}');
      if (looksComplete && finishReason !== FinishReason.MAX_TOKENS) {
        console.log('Gemini response received');
        return trimmed;
      }

      console.warn(`Gemini returned incomplete JSON (finishReason=${finishReason || 'UNKNOWN'}) on attempt ${index + 1}`);
    }

    console.log('Gemini response received');
    return lastText;
  } catch (error) {
    console.error('Gemini API error:', error.message);
    throw error;
  }
}

export async function testAIConnection() {
  try {
    const response = await callLLM('Respond with a compact JSON object containing the required fields.', 100);
    console.log('Gemini connection test:', response);
    return true;
  } catch (error) {
    console.error('Gemini connection test failed:', error.message);
    return false;
  }
}
