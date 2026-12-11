package com.citisphere.core.operations;

import com.citisphere.core.common.ApiException;
import com.citisphere.core.common.Db;
import java.lang.management.ManagementFactory;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;

/** /health, /ready and Prometheus /metrics. */
@Service
public class OperationsService {


    private static final long STARTED = System.currentTimeMillis();
    private final Db db;
    private final Map<String, Boolean> dependencies = new ConcurrentHashMap<>(Map.of("database", false));
    final Map<String, double[]> requests = new ConcurrentHashMap<>();

    public OperationsService(Db db) {
        this.db = db;
    }

    public void recordRequest(String method, String route, int status, double durationMs) {
        String normalized = route.replaceAll("(?i)[0-9a-f]{8}-[0-9a-f-]{27,}", ":id").replaceAll("/\\d+(?=/|$)", "/:id");
        requests.compute(method.toUpperCase() + "\t" + normalized + "\t" + status, (k, v) -> {
            double[] m = v == null ? new double[2] : v;
            m[0] += 1;
            m[1] += durationMs;
            return m;
        });
    }

    private static String env(String key, String fallback) {
        String v = System.getenv(key);
        return v == null || v.isEmpty() ? fallback : v;
    }

    private static String label(String v) {
        return v.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n");
    }
    public Map<String, Object> health() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("service", "citisphere-api");
        m.put("status", "ok");
        m.put("version", env("APP_VERSION", "0.2.0-alpha.1"));
        m.put("commit", env("APP_COMMIT", "development"));
        m.put("channel", env("APP_RELEASE_CHANNEL", "alpha"));
        m.put("uptimeSeconds", (System.currentTimeMillis() - STARTED) / 1000);
        m.put("timestamp", Instant.now().toString());
        return m;
    }

    public ResponseEntity<Map<String, Object>> ready() {
        String now = Instant.now().toString();
        try {
            db.count("SELECT 1", Db.params());
            dependencies.put("database", true);
            return ResponseEntity.ok(new LinkedHashMap<>(Map.of("service", "citisphere-api", "status", "ready", "checks", Map.of("database", "ok"), "timestamp", now)));
        } catch (Exception e) {
            dependencies.put("database", false);
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(new LinkedHashMap<>(
                    Map.of("service", "citisphere-api", "status", "not_ready", "checks", Map.of("database", "unavailable"), "timestamp", now)));
        }
    }

    public String metrics(String authorization) {
        String expected = env("METRICS_TOKEN", "").trim();
        if (!expected.isEmpty()) {
            String supplied = authorization == null ? "" : authorization.replaceFirst("(?i)^Bearer\\s+", "");
            if (!MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8), supplied.getBytes(StandardCharsets.UTF_8))) {
                throw ApiException.unauthorized("Metrics credentials are invalid");
            }
        }
        StringBuilder sb = new StringBuilder();
        sb.append("# HELP citisphere_process_uptime_seconds Time the API process has been running.\n# TYPE citisphere_process_uptime_seconds gauge\n");
        sb.append("citisphere_process_uptime_seconds ").append((System.currentTimeMillis() - STARTED) / 1000).append('\n');
        sb.append("# HELP citisphere_process_resident_memory_bytes Resident memory used by the API process.\n# TYPE citisphere_process_resident_memory_bytes gauge\n");
        sb.append("citisphere_process_resident_memory_bytes ").append(ManagementFactory.getMemoryMXBean().getHeapMemoryUsage().getUsed()).append('\n');
        sb.append("# HELP citisphere_dependency_up Whether a required dependency passed its latest readiness check.\n# TYPE citisphere_dependency_up gauge\n");
        dependencies.forEach((n, up) -> sb.append("citisphere_dependency_up{name=\"").append(label(n)).append("\"} ").append(up ? 1 : 0).append('\n'));
        sb.append("# HELP citisphere_http_requests_total Total completed HTTP requests.\n# TYPE citisphere_http_requests_total counter\n");
        requests.forEach((k, m) -> {
            String[] p = k.split("\t");
            sb.append("citisphere_http_requests_total{method=\"").append(label(p[0])).append("\",route=\"").append(label(p[1])).append("\",status=\"").append(label(p[2])).append("\"} ").append((long) m[0]).append('\n');
        });
        sb.append("# HELP citisphere_http_request_duration_milliseconds_total Total elapsed request time in milliseconds.\n# TYPE citisphere_http_request_duration_milliseconds_total counter\n");
        requests.forEach((k, m) -> {
            String[] p = k.split("\t");
            sb.append("citisphere_http_request_duration_milliseconds_total{method=\"").append(label(p[0])).append("\",route=\"").append(label(p[1])).append("\",status=\"").append(label(p[2])).append("\"} ").append(String.format("%.3f", m[1])).append('\n');
        });
        return sb.toString();
    }
}
