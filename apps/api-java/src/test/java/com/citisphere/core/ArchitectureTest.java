package com.citisphere.core;

import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

/**
 * Keeps the layering honest as the code grows. A controller handles HTTP only; rules and queries live in the service
 * of the same feature. These checks read the source files, so they need no extra libraries and fail with the file name.
 */
class ArchitectureTest {

    private static final Path SOURCES = Path.of("src/main/java/com/citisphere/core");
    private static final List<String> FORBIDDEN_IN_CONTROLLERS = List.of(
            "import com.citisphere.core.common.Db;",
            "import com.citisphere.core.common.AuditWriter;",
            "import com.citisphere.core.common.Notifier;",
            "import com.citisphere.core.common.Outbox;",
            "import com.citisphere.core.storage.");
    private static final Pattern SQL = Pattern.compile("\\b(SELECT\\s.+\\sFROM|INSERT\\s+INTO|DELETE\\s+FROM|UPDATE\\s+\"?\\w+\"?\\s+SET)\\b", Pattern.CASE_INSENSITIVE | Pattern.DOTALL);
    private static final Pattern MAPPING = Pattern.compile("@(Get|Post|Put|Patch|Delete|Request)Mapping\\b");

    private static List<Path> javaFiles(String suffix) throws IOException {
        try (Stream<Path> files = Files.walk(SOURCES)) {
            return files.filter(p -> p.getFileName().toString().endsWith(suffix)).toList();
        }
    }

    @Test
    void controllersDoNotTouchTheDatabaseAuditStorageOrOutbox() throws IOException {
        for (Path file : javaFiles("Controller.java")) {
            String source = Files.readString(file);
            for (String forbidden : FORBIDDEN_IN_CONTROLLERS) {
                assertTrue(!source.contains(forbidden), file.getFileName() + " must call its service instead of using: " + forbidden);
            }
            assertTrue(!SQL.matcher(source).find(), file.getFileName() + " contains SQL; move it to the service");
        }
    }

    @Test
    void servicesDoNotDeclareHttpRoutes() throws IOException {
        for (Path file : javaFiles("Service.java")) {
            assertTrue(!MAPPING.matcher(Files.readString(file)).find(), file.getFileName() + " declares an HTTP route; routes belong in the controller");
        }
    }
}
