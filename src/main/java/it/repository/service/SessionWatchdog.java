package it.repository.service;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/**
 * Chiusura automatica quando non resta nessuna scheda del browser aperta (il processo Java non deve restare attivo).
 * <p>
 * Ogni scheda si annuncia con un id casuale (/api/session/ping, ripetuto ogni 15 s) e, chiudendosi, manda /api/session/bye.
 * Quando non ci sono più schede da {@code grace} secondi l'applicazione si ferma (il periodo di tolleranza serve a ricaricare
 * la pagina o riaprirla subito senza spegnere nulla). Se una scheda sparisce senza salutare (crash del browser) la si considera
 * chiusa dopo {@code timeout} secondi senza segnali. Finché nessuna scheda si è mai annunciata (avvio da IntelliJ senza browser,
 * test) non si spegne niente. Disattivabile con {@code repository.auto-shutdown=false}.
 */
@Service
public class SessionWatchdog {

    private static final Logger LOG = LoggerFactory.getLogger(SessionWatchdog.class);
    private static final int MAX_SCHEDE = 200;

    private final Map<String, Long> schede = new ConcurrentHashMap<>();   // id -> ultimo segnale (nanoTime)
    private final AppShutdown shutdown;
    private final boolean attivo;
    private final long graceNs;
    private final long timeoutNs;
    private volatile boolean viste;       // almeno una scheda si è annunciata
    private volatile long vuotaDa;        // nanoTime da cui non ci sono schede (0 = ce n'è almeno una)

    public SessionWatchdog(AppShutdown shutdown,
                           @Value("${repository.auto-shutdown:true}") boolean attivo,
                           @Value("${repository.auto-shutdown-grace-seconds:10}") long graceSecondi,
                           @Value("${repository.auto-shutdown-timeout-seconds:600}") long timeoutSecondi) {
        this.shutdown = shutdown;
        this.attivo = attivo;
        this.graceNs = TimeUnit.SECONDS.toNanos(Math.max(1, graceSecondi));
        this.timeoutNs = TimeUnit.SECONDS.toNanos(Math.max(5, timeoutSecondi));
    }

    public void ping(String id) {
        if (schede.size() >= MAX_SCHEDE && !schede.containsKey(id)) {
            return;
        }
        schede.put(id, System.nanoTime());
        viste = true;
        vuotaDa = 0;
    }

    public void bye(String id) {
        if (schede.remove(id) != null && schede.isEmpty()) {
            vuotaDa = System.nanoTime();
        }
    }

    @Scheduled(fixedDelay = 2000, initialDelay = 5000)
    void controlla() {
        controlla(System.nanoTime());
    }

    /** Separato per poterlo provare con un orologio finto. */
    void controlla(long adesso) {
        if (!attivo || !viste) {
            return;
        }
        if (schede.entrySet().removeIf(e -> adesso - e.getValue() > timeoutNs) && schede.isEmpty()) {
            vuotaDa = adesso;
        }
        if (schede.isEmpty()) {
            if (vuotaDa == 0) {
                vuotaDa = adesso;
            } else if (adesso - vuotaDa > graceNs) {
                LOG.info("Nessuna scheda del browser aperta: chiusura automatica dell'applicazione.");
                shutdown.exitAsync();
            }
        }
    }
}
