import * as dockerClient from './src/monitor/dockerClient.js';

async function test() {
    console.log('Testing Docker client...\n');

    // Test connection
    await dockerClient.testConnection();

    // List containers
    console.log('\n1. Listing service containers:');
    const containers = await dockerClient.listServiceContainers();
    console.log(JSON.stringify(containers, null, 2));

    // Get logs
    if (containers.length > 0) {
        console.log('\n2. Getting logs for first container:');
        const logs = await dockerClient.getContainerLogs(containers[0].name, 10);
        console.log(logs.slice(0, 5)); // Show first 5 lines

        // Get stats
        console.log('\n3. Getting container stats:');
        const stats = await dockerClient.getContainerStats(containers[0].name);
        console.log(stats);
    }
}

test().catch(console.error);