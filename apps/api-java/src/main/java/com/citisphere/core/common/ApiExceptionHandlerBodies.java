package com.citisphere.core.common;

import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.HttpStatus;

/** Builds the JSON error body the web app parses (statusCode, message, error). */
public final class ApiExceptionHandlerBodies {

    private ApiExceptionHandlerBodies() {
    }

    public static Map<String, Object> of(HttpStatus status, String message) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("statusCode", status.value());
        body.put("message", message);
        body.put("error", status.getReasonPhrase());
        return body;
    }
}
