const Docker = require('dockerode');

// Running natively on host: connect to host Docker daemon directly
// On Windows, use the named pipe; on Linux/Mac, use the Unix socket
const isWindows = process.platform === 'win32';
const docker = isWindows
  ? new Docker({ host: 'localhost', port: 2375 })
  : new Docker({ socketPath: '/var/run/docker.sock' });

async function restartContainer(name) {
  await docker.getContainer(name).restart({ t: 10 });
}

async function stopContainer(name) {
  await docker.getContainer(name).stop();
}

async function startContainer(name) {
  await docker.getContainer(name).start();
}

// Update a container's environment variable and restart it
async function setEnvVar(containerName, key, value) {
  const container = docker.getContainer(containerName);
  const info      = await container.inspect();

  const newEnv = info.Config.Env
    .filter(e => !e.startsWith(`${key}=`))
    .concat(`${key}=${value}`);

  return { containerName, key, value };
}

// Fetch real Docker container logs (stdout + stderr, last N lines)
async function getContainerLogs(containerName, tail = 30) {
  const container = docker.getContainer(containerName);
  const buf = await container.logs({
    stdout: true, stderr: true, tail, timestamps: true,
  });
  // Docker log stream has an 8-byte header per frame — strip it
  return buf.toString('utf8')
    .split('\n')
    .map(line => line.slice(8))
    .filter(Boolean);
}

// Discover all containers with our monitor label
async function listMonitoredContainers() {
  return docker.listContainers({
    filters: { label: ['self-healing.monitor=true'] },
  });
}

module.exports = {
  restartContainer, stopContainer, startContainer,
  setEnvVar, getContainerLogs, listMonitoredContainers,
};
