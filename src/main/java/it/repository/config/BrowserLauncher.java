package it.repository.config;

import java.awt.Desktop;
import java.awt.GraphicsEnvironment;
import java.net.URI;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

@Component
public class BrowserLauncher {

    @Value("${server.port:8080}")
    private int port;

    @Value("${repository.open-browser:true}")
    private boolean enabled;

    @EventListener(ApplicationReadyEvent.class)
    public void openBrowser() {
        if (!enabled || GraphicsEnvironment.isHeadless() || !Desktop.isDesktopSupported()
                || !Desktop.getDesktop().isSupported(Desktop.Action.BROWSE)) {
            return;
        }
        try {
            Desktop.getDesktop().browse(URI.create("http://localhost:" + port));
        } catch (Exception ignored) {
            // se non si apre da solo, basta collegarsi a mano
        }
    }
}
