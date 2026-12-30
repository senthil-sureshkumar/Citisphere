package com.citisphere.core.common;

import com.fasterxml.jackson.databind.JsonNode;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.regex.Pattern;

/**
 * Request body reader that tells an absent field from an explicit null from a value, which PATCH routes rely on
 * (class-validator @IsOptional). Failures become 400s with the field name in the message.
 */
public final class Body {

    private static final Pattern EMAIL = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");
    private static final Pattern PHONE = Pattern.compile("^(?=(?:\\D*\\d){6})[0-9+() .-]+$");
    private final JsonNode node;

    private Body(JsonNode node) {
        if (node == null || !node.isObject()) throw ApiException.badRequest("Request body must be a JSON object");
        this.node = node;
    }

    public static Body of(JsonNode node) {
        return new Body(node);
    }

    public boolean has(String key) {
        return node.has(key);
    }

    public boolean isNull(String key) {
        return node.has(key) && node.get(key).isNull();
    }

    public JsonNode raw(String key) {
        JsonNode v = node.get(key);
        return v == null || v.isNull() ? null : v;
    }

    public String str(String key) {
        JsonNode v = raw(key);
        if (v == null) return null;
        if (!v.isTextual()) throw ApiException.badRequest(key + " must be a string");
        return v.asText();
    }

    public String req(String key, int max) {
        String v = str(key);
        if (v == null || v.isBlank()) throw ApiException.badRequest(key + " should not be empty");
        if (v.length() > max) throw ApiException.badRequest(key + " must be shorter than or equal to " + max + " characters");
        return v;
    }

    public String opt(String key, int max) {
        String v = str(key);
        if (v != null && v.length() > max) {
            throw ApiException.badRequest(key + " must be shorter than or equal to " + max + " characters");
        }
        return v;
    }

    public String optNonEmpty(String key, int max) {
        String v = opt(key, max);
        if (v != null && v.isBlank()) throw ApiException.badRequest(key + " should not be empty");
        return v;
    }

    public String pattern(String key, String regex, boolean required) {
        String v = str(key);
        if (v == null) {
            if (required) throw ApiException.badRequest(key + " is required");
            return null;
        }
        if (!Pattern.matches(regex, v)) throw ApiException.badRequest(key + " must match " + regex);
        return v;
    }

    /** Optional phone number; blank clears the field. Needs 6+ digits and only digits, spaces and + - ( ) . */
    public String phone(String key) {
        String v = opt(key, 40);
        if (v != null && !v.isBlank() && !PHONE.matcher(v.trim()).matches()) {
            throw ApiException.badRequest(key + " must be a phone number with at least 6 digits");
        }
        return v;
    }

    public String email(String key, boolean required) {
        String v = str(key);
        if (v == null) {
            if (required) throw ApiException.badRequest(key + " must be an email");
            return null;
        }
        if (!EMAIL.matcher(v.trim()).matches()) throw ApiException.badRequest(key + " must be an email");
        return v;
    }

    public String oneOf(String key, boolean required, String... allowed) {
        String v = str(key);
        if (v == null) {
            if (required) throw ApiException.badRequest(key + " must be one of: " + String.join(", ", allowed));
            return null;
        }
        for (String a : allowed) if (a.equals(v)) return v;
        throw ApiException.badRequest(key + " must be one of: " + String.join(", ", allowed));
    }

    public <E extends Enum<E>> E enumVal(String key, Class<E> type, boolean required) {
        String v = str(key);
        if (v == null) {
            if (required) throw ApiException.badRequest(key + " must be a valid enum value");
            return null;
        }
        try {
            return Enum.valueOf(type, v);
        } catch (IllegalArgumentException e) {
            throw ApiException.badRequest(key + " must be a valid enum value");
        }
    }

    public Boolean bool(String key) {
        JsonNode v = raw(key);
        if (v == null) return null;
        if (!v.isBoolean()) throw ApiException.badRequest(key + " must be a boolean value");
        return v.asBoolean();
    }

    public Integer integer(String key) {
        JsonNode v = raw(key);
        if (v == null) return null;
        if (!v.isIntegralNumber()) throw ApiException.badRequest(key + " must be an integer number");
        return v.asInt();
    }

    public BigDecimal decimal(String key) {
        JsonNode v = raw(key);
        if (v == null) return null;
        if (!v.isNumber()) throw ApiException.badRequest(key + " must be a number");
        return v.decimalValue();
    }

    /** ISO date (2026-12-07) or date-time; date-only is read as UTC midnight. */
    public Instant date(String key, boolean required) {
        String v = str(key);
        if (v == null) {
            if (required) throw ApiException.badRequest(key + " must be a valid ISO 8601 date string");
            return null;
        }
        return Dates.parse(v, key);
    }

    public LocalDate localDate(String key, boolean required) {
        Instant i = date(key, required);
        return i == null ? null : i.atZone(java.time.ZoneOffset.UTC).toLocalDate();
    }

    public static final class Dates {
        private Dates() {
        }

        public static Instant parse(String v, String key) {
            try {
                if (v.length() <= 10) return LocalDate.parse(v).atStartOfDay().toInstant(java.time.ZoneOffset.UTC);
                return OffsetDateTime.parse(v).toInstant();
            } catch (Exception e) {
                try {
                    return Instant.parse(v);
                } catch (Exception ignored) {
                    throw ApiException.badRequest(key + " must be a valid ISO 8601 date string");
                }
            }
        }
    }
}
