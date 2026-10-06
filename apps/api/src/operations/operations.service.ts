import { Injectable } from '@nestjs/common';

type RequestMetric = { count: number; durationMs: number };

function label(value: string) {
  return value.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('\n', '\\n');
}

@Injectable()
export class OperationsService {
  private readonly startedAt = Date.now();
  private readonly requests = new Map<string, RequestMetric>();
  private readonly dependencies = new Map<string, boolean>([['database', false]]);

  recordRequest(method: string, route: string, status: number, durationMs: number) {
    const normalizedRoute = route.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, ':id').replace(/\/\d+(?=\/|$)/g, '/:id');
    const key = `${method.toUpperCase()}\t${normalizedRoute}\t${status}`;
    const current = this.requests.get(key) ?? { count: 0, durationMs: 0 };
    current.count += 1;
    current.durationMs += durationMs;
    this.requests.set(key, current);
  }

  setDependency(name: string, available: boolean) {
    this.dependencies.set(name, available);
  }

  prometheus() {
    const lines = [
      '# HELP citisphere_process_uptime_seconds Time the API process has been running.',
      '# TYPE citisphere_process_uptime_seconds gauge',
      `citisphere_process_uptime_seconds ${Math.floor((Date.now() - this.startedAt) / 1000)}`,
      '# HELP citisphere_process_resident_memory_bytes Resident memory used by the API process.',
      '# TYPE citisphere_process_resident_memory_bytes gauge',
      `citisphere_process_resident_memory_bytes ${process.memoryUsage().rss}`,
      '# HELP citisphere_dependency_up Whether a required dependency passed its latest readiness check.',
      '# TYPE citisphere_dependency_up gauge',
      ...[...this.dependencies.entries()].map(
        ([name, available]) => `citisphere_dependency_up{name="${label(name)}"} ${available ? 1 : 0}`,
      ),
      '# HELP citisphere_http_requests_total Total completed HTTP requests.',
      '# TYPE citisphere_http_requests_total counter',
      ...[...this.requests.entries()].map(([key, metric]) => {
        const [method, route, status] = key.split('\t');
        return `citisphere_http_requests_total{method="${label(method)}",route="${label(route)}",status="${label(status)}"} ${metric.count}`;
      }),
      '# HELP citisphere_http_request_duration_milliseconds_total Total elapsed request time in milliseconds.',
      '# TYPE citisphere_http_request_duration_milliseconds_total counter',
      ...[...this.requests.entries()].map(([key, metric]) => {
        const [method, route, status] = key.split('\t');
        return `citisphere_http_request_duration_milliseconds_total{method="${label(method)}",route="${label(route)}",status="${label(status)}"} ${metric.durationMs.toFixed(3)}`;
      }),
    ];
    return `${lines.join('\n')}\n`;
  }
}
