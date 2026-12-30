package com.citisphere.core.common;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

class BodyPhoneTest {

    private static Body phone(String value) {
        return Body.of(new ObjectMapper().createObjectNode().put("phone", value));
    }

    @Test
    void refusesTextThatIsNotAPhoneNumber() {
        for (String bad : new String[] {"abc!!!", "x", "12345", "------"}) {
            assertThrows(ApiException.class, () -> phone(bad).phone("phone"), bad);
        }
    }

    @Test
    void acceptsRealFormatsAndAnEmptyField() {
        for (String good : new String[] {"+91 90000 00103", "(080) 2345-6789", "9000000000", "", "  "}) {
            assertEquals(good, phone(good).phone("phone"));
        }
    }
}
