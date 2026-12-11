package com.citisphere.core.common;

import java.util.UUID;

/** Generates ids compatible with the existing TEXT primary keys (32 hex chars). */
public final class Ids {

    private Ids() {
    }

    public static String newId() {
        return UUID.randomUUID().toString().replace("-", "");
    }
}
