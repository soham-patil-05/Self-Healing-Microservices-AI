/**
 * Safe JSON parsing of LLM output.
 * Strips markdown code fences and attempts JSON.parse.
 */
function parseAIResponse(raw) {
  try {
    const cleaned = raw
      .replace(/```json/g, '')
      .replace(/```/g, '')
      .trim();
    return { success: true, data: JSON.parse(cleaned) };
  } catch (err) {
    return { success: false, error: err.message, raw };
  }
}

module.exports = { parseAIResponse };
