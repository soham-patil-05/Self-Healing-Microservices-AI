async function execute(incident) {
  console.log(`[RECOVERY] Alert broadcast for ${incident.serviceName} — no automated action taken`);
  return {
    success: true,
    detail:  `Alert sent for ${incident.serviceName}. No automated recovery action taken.`,
  };
}

module.exports = { execute };
