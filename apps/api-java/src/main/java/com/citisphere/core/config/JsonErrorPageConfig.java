package com.citisphere.core.config;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.apache.catalina.connector.Request;
import org.apache.catalina.connector.Response;
import org.apache.catalina.core.StandardHost;
import org.apache.catalina.valves.ErrorReportValve;
import org.springframework.boot.web.embedded.tomcat.TomcatServletWebServerFactory;
import org.springframework.boot.web.server.WebServerFactoryCustomizer;
import org.springframework.context.annotation.Configuration;

/**
 * Errors raised by Tomcat before Spring sees the request (for example a path with a malformed
 * escape such as %2f..%2f) used to come back as Tomcat's HTML report, which names the server
 * product. This replaces that report with the same small JSON body the rest of the API uses and
 * discloses no server details.
 */
@Configuration
public class JsonErrorPageConfig implements WebServerFactoryCustomizer<TomcatServletWebServerFactory> {

    @Override
    public void customize(TomcatServletWebServerFactory factory) {
        factory.addContextCustomizers(context -> {
            if (context.getParent() instanceof StandardHost host) {
                host.setErrorReportValveClass(JsonErrorReportValve.class.getName());
            }
        });
    }

    /** Public and no-arg so Tomcat can create it by class name. */
    public static class JsonErrorReportValve extends ErrorReportValve {

        public JsonErrorReportValve() {
            setShowReport(false);
            setShowServerInfo(false);
        }

        @Override
        protected void report(Request request, Response response, Throwable throwable) {
            int status = response.getStatus();
            if (status < 400 || response.getContentWritten() > 0 || !response.isError()) {
                return;
            }
            String message = switch (status) {
                case 400 -> "Bad Request";
                case 404 -> "Not Found";
                case 405 -> "Method Not Allowed";
                case 413 -> "Payload Too Large";
                case 414 -> "URI Too Long";
                default -> status >= 500 ? "Internal Server Error" : "Request could not be processed";
            };
            String body = "{\"statusCode\":" + status + ",\"message\":\"" + message + "\"}";
            try {
                response.setContentType("application/json");
                response.setCharacterEncoding(StandardCharsets.UTF_8.name());
                response.getWriter().write(body);
            } catch (IOException ignored) {
                // The client has gone away; nothing more to report.
            }
        }
    }
}
