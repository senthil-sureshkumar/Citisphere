package com.citisphere.core.common;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.postgresql.util.PGobject;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Thin SQL helper for the read side and for multi-table writes. Column names in the Prisma-owned schema are
 * already the JSON keys the web expects ("firstName", "createdAt"), so rows map straight to response objects.
 * Every query must carry its own "organizationId" predicate: raw SQL bypasses the Hibernate tenant filter.
 */
@Component
public class Db {

    private final NamedParameterJdbcTemplate jdbc;
    private final ObjectMapper mapper;

    public Db(NamedParameterJdbcTemplate jdbc, ObjectMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    public static MapSqlParameterSource params(Object... keyValues) {
        MapSqlParameterSource p = new MapSqlParameterSource();
        for (int i = 0; i + 1 < keyValues.length; i += 2) {
            Object v = keyValues[i + 1];
            if (v instanceof Instant instant) v = Timestamp.from(instant);
            if (v instanceof LocalDate date) v = java.sql.Date.valueOf(date);
            p.addValue((String) keyValues[i], v);
        }
        return p;
    }

    /** Mutable parameter bag for queries whose predicate is assembled step by step. */
    public static final class Params {
        private final MapSqlParameterSource source = new MapSqlParameterSource();

        public Params put(String key, Object value) {
            if (value instanceof Instant instant) value = Timestamp.from(instant);
            if (value instanceof LocalDate date) value = java.sql.Date.valueOf(date);
            source.addValue(key, value);
            return this;
        }

        public MapSqlParameterSource source() {
            return source;
        }
    }

    public List<Map<String, Object>> rows(String sql, MapSqlParameterSource p) {
        return jdbc.query(sql, p, (rs, n) -> row(rs));
    }

    public Optional<Map<String, Object>> one(String sql, MapSqlParameterSource p) {
        List<Map<String, Object>> list = rows(sql, p);
        return list.isEmpty() ? Optional.empty() : Optional.of(list.get(0));
    }

    /** One row by primary key; the caller already knows the row exists. */
    public Map<String, Object> byId(String table, String id) {
        return one("SELECT * FROM \"" + table + "\" WHERE \"id\" = :id", params("id", id)).orElseThrow();
    }

    public long count(String sql, MapSqlParameterSource p) {
        Long n = jdbc.queryForObject(sql, p, Long.class);
        return n == null ? 0 : n;
    }

    public int update(String sql, MapSqlParameterSource p) {
        return jdbc.update(sql, p);
    }

    public NamedParameterJdbcTemplate jdbc() {
        return jdbc;
    }

    /** Column "a" or "a" + dot-path: keeps flat rows; nested objects are assembled by callers. */
    private Map<String, Object> row(ResultSet rs) throws SQLException {
        ResultSetMetaData md = rs.getMetaData();
        Map<String, Object> out = new LinkedHashMap<>();
        for (int i = 1; i <= md.getColumnCount(); i++) {
            out.put(md.getColumnLabel(i), convert(rs.getObject(i)));
        }
        return out;
    }

    private Object convert(Object value) {
        if (value == null) return null;
        if (value instanceof Timestamp ts) return ts.toInstant();
        if (value instanceof java.sql.Date d) return d.toLocalDate().atStartOfDay().toInstant(java.time.ZoneOffset.UTC);
        if (value instanceof java.time.OffsetDateTime odt) return odt.toInstant();
        if (value instanceof PGobject pg) {
            String type = pg.getType();
            if (("json".equals(type) || "jsonb".equals(type)) && pg.getValue() != null) {
                try {
                    return mapper.readTree(pg.getValue());
                } catch (Exception e) {
                    return pg.getValue();
                }
            }
            return pg.getValue();
        }
        if (value instanceof java.math.BigDecimal bd) return bd;
        return value;
    }

    public static Map<String, Object> row(Object... keyValues) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i + 1 < keyValues.length; i += 2) m.put((String) keyValues[i], keyValues[i + 1]);
        return m;
    }

    /** Marker for a column that should be set with the database clock. */
    public static final Object NOW = new Object();

    /** INSERT one row. "id" defaults to a new id; values equal to NOW become now(); null values are written as NULL. */
    public String insert(String table, Map<String, Object> values) {
        Map<String, Object> row = new LinkedHashMap<>(values);
        row.putIfAbsent("id", Ids.newId());
        StringBuilder cols = new StringBuilder();
        StringBuilder vals = new StringBuilder();
        MapSqlParameterSource p = new MapSqlParameterSource();
        int i = 0;
        for (var e : row.entrySet()) {
            if (i > 0) {
                cols.append(',');
                vals.append(',');
            }
            cols.append('"').append(e.getKey()).append('"');
            if (e.getValue() == NOW) {
                vals.append("now()");
            } else {
                String name = "p" + i;
                vals.append(':').append(name);
                Object v = e.getValue();
                if (v instanceof Instant instant) v = Timestamp.from(instant);
                if (v instanceof LocalDate date) v = java.sql.Date.valueOf(date);
                if (v instanceof Enum<?> en) v = en.name();
                if (v instanceof JsonNode node) v = node.toString();
                p.addValue(name, v);
            }
            i++;
        }
        jdbc.update("INSERT INTO \"" + table + "\" (" + cols + ") VALUES (" + vals + ")", p);
        return (String) row.get("id");
    }

    public JsonNode json(Object value) {
        return mapper.valueToTree(value);
    }

    /** JSON parameter for a jsonb column: pass with CAST(:p AS jsonb) in the SQL. */
    public String jsonText(Object value) {
        try {
            return value == null ? null : mapper.writeValueAsString(value);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
