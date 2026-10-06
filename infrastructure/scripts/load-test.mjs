import { performance } from 'node:perf_hooks';

const args = Object.fromEntries(
  process.argv.slice(2).map((item) => {
    const [key, ...value] = item.replace(/^--/, '').split('=');
    return [key, value.join('=')];
  }),
);
const url = args.url || process.env.CITISPHERE_LOAD_URL || 'http://localhost:4000/api/v1/ready';
const durationSeconds = Math.max(1, Number(args.duration || 15));
const concurrency = Math.max(1, Math.min(200, Number(args.concurrency || 20)));
const maximumRequests = Math.max(concurrency, Number(args.requests || 2_000));
const maximumP95 = Math.max(1, Number(args['max-p95'] || 750));
const maximumErrorRate = Math.max(0, Number(args['max-error-rate'] || 0.01));
const deadline = Date.now() + durationSeconds * 1_000;
const timings = [];
let requests = 0;
let failures = 0;

async function client() {
  while (Date.now() < deadline && requests < maximumRequests) {
    const requestNumber = requests;
    requests += 1;
    if (requestNumber >= maximumRequests) break;
    const started = performance.now();
    try {
      const response = await fetch(url, { headers: { 'user-agent': 'citisphere-alpha-load-test/1.0' } });
      await response.arrayBuffer();
      if (!response.ok) failures += 1;
    } catch {
      failures += 1;
    } finally {
      timings.push(performance.now() - started);
    }
  }
}

await Promise.all(Array.from({ length: concurrency }, () => client()));
timings.sort((a, b) => a - b);
const percentile = (value) => timings[Math.min(timings.length - 1, Math.floor(timings.length * value))] ?? 0;
const result = {
  url,
  durationSeconds,
  concurrency,
  maximumRequests,
  requests,
  requestsPerSecond: Number((requests / durationSeconds).toFixed(1)),
  failures,
  errorRate: Number((failures / Math.max(1, requests)).toFixed(5)),
  latencyMs: {
    p50: Number(percentile(0.5).toFixed(1)),
    p95: Number(percentile(0.95).toFixed(1)),
    p99: Number(percentile(0.99).toFixed(1)),
  },
  thresholds: { maximumP95, maximumErrorRate },
};
console.log(JSON.stringify(result, null, 2));
if (result.errorRate > maximumErrorRate || result.latencyMs.p95 > maximumP95) process.exitCode = 1;
