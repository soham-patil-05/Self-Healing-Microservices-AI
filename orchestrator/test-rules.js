import * as rules from './src/detector/ruleEngine.js';

// Test cases
console.log('Test 1: High error rate');
const failures1 = rules.analyzeMetrics('test-service', {
    errorRate: 35,
    avgLatency: 500,
    cpuPercent: 45,
    memoryPercent: 60
}, 'healthy');
console.log(failures1);

console.log('\nTest 2: Crashed service');
const failures2 = rules.analyzeMetrics('test-service', null, 'unhealthy');
console.log(failures2);

console.log('\nTest 3: Multiple issues');
const failures3 = rules.analyzeMetrics('test-service', {
    errorRate: 55,
    avgLatency: 3000,
    cpuPercent: 92,
    memoryPercent: 94
}, 'healthy');
console.log(failures3);
console.log('Severity:', rules.calculateSeverity(failures3));
console.log('Requires AI:', rules.requiresAIAnalysis(failures3));