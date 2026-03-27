async function execute(incident) {
  console.log(`[RECOVERY] Scale-up requested for ${incident.serviceName}`);
  await new Promise(r => setTimeout(r, 2000)); // Simulate provisioning delay
  return {
    success: true,
    detail:  `Scale-up executed for ${incident.serviceName}. Additional replica provisioned (simulated).`,
  };
}

module.exports = { execute };
