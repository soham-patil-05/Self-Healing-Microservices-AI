const { buildPrompt }    = require('./promptBuilder');
const actionEngine       = require('../recovery/actionEngine');
const ws                 = require('../api/websocket');

async function analyzeIncident(incident) {
  incident.status = 'ANALYZING';
  ws.broadcast('incident_update', incident);

  let analysis;
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method:  'POST',
      headers: {
        'Content-Type':      'application/json',
        'x-api-key':         process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model:      'claude-haiku-4-5-20251001',
        max_tokens: 600,
        messages:   [{ role: 'user', content: buildPrompt(incident) }],
      }),
    });

    const data = await res.json();
    const raw  = data.content[0].text;
    analysis   = JSON.parse(raw.replace(/```json|```/g, '').trim());

  } catch (err) {
    console.warn('[AI] LLM call failed, using rule-based fallback:', err.message);
    analysis = fallback(incident);
  }

  incident.aiAnalysis = analysis;
  incident.status     = 'AWAITING_RECOVERY';
  ws.broadcast('ai_analysis', { incidentId: incident.id, analysis });

  // AUTO mode: apply immediately if confidence is HIGH
  if ((process.env.HEALING_MODE || 'SUGGEST') === 'AUTO' && analysis.confidence === 'HIGH') {
    await actionEngine.executeAction(incident, analysis);
  }
  // SUGGEST mode: frontend shows "Apply Fix" button — user triggers executeAction via REST
}

function fallback(incident) {
  const map = {
    CRASH:           { recommendedAction: 'RESTART',      confidence: 'HIGH' },
    HIGH_LATENCY:    { recommendedAction: 'SCALE_UP',     confidence: 'MEDIUM' },
    HIGH_ERROR_RATE: { recommendedAction: 'ROLLBACK',     confidence: 'MEDIUM' },
    CPU_SPIKE:       { recommendedAction: 'SCALE_UP',     confidence: 'HIGH' },
    MEMORY_PRESSURE: { recommendedAction: 'RESTART',      confidence: 'HIGH' },
  };
  const rec = map[incident.failureType] || { recommendedAction: 'ALERT_ONLY', confidence: 'LOW' };
  return {
    ...rec,
    rootCause:     `Rule-based diagnosis: ${incident.detail}`,
    actionReason:  'LLM unavailable — applied rule-based fallback.',
    humanSummary:  `${incident.failureType} on ${incident.serviceName}. Suggested: ${rec.recommendedAction}.`,
  };
}

module.exports = { analyzeIncident };
