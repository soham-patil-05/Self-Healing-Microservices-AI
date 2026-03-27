import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';

dotenv.config();

const API_KEY = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
const MODEL = process.env.AI_MODEL || 'gemini-2.0-flash';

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

/**
 * Call Gemini API with incident data
 * @param {string} prompt - The complete prompt
 * @param {number} maxTokens - Max tokens for response (default: 1000)
 */
export async function callLLM(prompt, maxTokens = 1000) {
  try {
    console.log(`🤖 Calling Gemini (${MODEL})...`);

    const client = getClient();
    const model = client.getGenerativeModel({
      model: MODEL,
      generationConfig: {
        maxOutputTokens: maxTokens,
        temperature: 0.2,
        responseMimeType: "application/json",
      }
    });

    const result = await model.generateContent(prompt);
    const response = await result.response;
    const text = response.text();

    if (!text || !text.trim()) {
      throw new Error('No text content in Gemini response');
    }

    console.log('✅ Gemini response received');
    return text;
  } catch (error) {
    console.error('❌ Gemini API error:', error.message);
    throw error;
  }
}

/**
 * Test API connection
 */
export async function testAIConnection() {
  try {
    const response = await callLLM('Hello! Please respond with just "OK"', 10);
    console.log('Gemini connection test:', response);
    return true;
  } catch (error) {
    console.error('Gemini connection test failed:', error.message);
    return false;
  }
}
