package com.citisphere.core.common;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.stereotype.Component;

/** Turns an entity into an ordered map so a response can carry the extra keys Prisma's include/_count added. */
@Component
public class Rows {

    private final ObjectMapper mapper;

    public Rows(ObjectMapper mapper) {
        this.mapper = mapper;
    }

    /** Copy of a joined row without the columns that start with the prefix (the aliased columns of a joined table). */
    public static Map<String, Object> strip(Map<String, Object> row, String prefix) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (var e : row.entrySet()) if (!e.getKey().startsWith(prefix)) out.put(e.getKey(), e.getValue());
        return out;
    }

    /** The named columns of a joined row, read under a prefix (for example "e_firstName" as "firstName"). */
    public static Map<String, Object> pick(Map<String, Object> row, String prefix, String... columns) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (String c : columns) out.put(c, row.get(prefix + c));
        return out;
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> of(Object entity) {
        return new LinkedHashMap<>(mapper.convertValue(entity, Map.class));
    }

    public Map<String, Object> with(Object entity, String key, Object value) {
        Map<String, Object> map = of(entity);
        map.put(key, value);
        return map;
    }
}
