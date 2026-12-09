package it.repository.service;

import java.util.concurrent.atomic.AtomicBoolean;

import org.springframework.boot.ExitCodeGenerator;
import org.springframework.boot.SpringApplication;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.stereotype.Component;

/** Arresto ordinato dell'applicazione (chiude contesto Spring e database, poi la JVM). Condiviso da pulsante e controllo schede. */
@Component
public class AppShutdown {

    private final ConfigurableApplicationContext context;
    private final AtomicBoolean avviato = new AtomicBoolean();

    public AppShutdown(ConfigurableApplicationContext context) {
        this.context = context;
    }

    /** Risponde subito e ferma il processo dopo mezzo secondo (il tempo di inviare la risposta al browser). */
    public void exitAsync() {
        if (!avviato.compareAndSet(false, true)) {
            return;
        }
        Thread t = new Thread(() -> {
            try {
                Thread.sleep(500L);
            } catch (InterruptedException ignored) {
                Thread.currentThread().interrupt();
            }
            System.exit(SpringApplication.exit(context, (ExitCodeGenerator) () -> 0));
        }, "repository-shutdown");
        t.start();
    }
}
