const dockerClient = require('./dockerClient');

async function getRecentLogs(serviceName, lines = 25) {
  try {
    return await dockerClient.getContainerLogs(serviceName, lines);
  } catch (err) {
    return [`[ERROR] Could not fetch Docker logs for ${serviceName}: ${err.message}`];
  }
}

module.exports = { getRecentLogs };
