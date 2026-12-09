package it.repository.service;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.stream.Stream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/**
 * Copie di sicurezza del database in {data-dir}/backup (file zip di H2):
 * <ul>
 *   <li>{@code giornaliero-AAAAMMGG.zip}: la prima copia di ogni giorno, mai sovrascritta (ne restano 30);</li>
 *   <li>{@code ultimo.zip}: copia aggiornata ogni 6 ore;</li>
 *   <li>{@code prima-import-AAAAMMGG-HHMMSS.zip}: copia fatta subito prima di sostituire tutti i dati (ne restano 10).</li>
 * </ul>
 */
@Service
public class BackupService {

    private static final Logger LOG = LoggerFactory.getLogger(BackupService.class);
    private static final DateTimeFormatter GIORNO = DateTimeFormatter.ofPattern("yyyyMMdd");
    private static final DateTimeFormatter ISTANTE = DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss");

    private final JdbcTemplate jdbc;

    @Value("${repository.data-dir}")
    private String dataDir;

    @Value("${repository.backup.enabled:true}")
    private boolean enabled;

    public BackupService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Parte 5 secondi dopo l'avvio e poi ogni 6 ore. */
    @Scheduled(initialDelay = 5000, fixedDelay = 6 * 60 * 60 * 1000L)
    public void periodico() {
        salva("giornaliero-" + LocalDate.now().format(GIORNO) + ".zip", false);
        pulisci("giornaliero-", 30);
        salva("ultimo.zip", true);
    }

    /** Copia prima di un'operazione che sostituisce tutti i dati. Non blocca mai l'operazione. */
    public void primaDi(String motivo) {
        if (salva("prima-" + motivo + "-" + LocalDateTime.now().format(ISTANTE) + ".zip", false)) {
            pulisci("prima-" + motivo + "-", 10);
        }
    }

    private boolean salva(String nome, boolean sovrascrivi) {
        if (!enabled) {
            return false;
        }
        try {
            Path dir = Path.of(dataDir, "backup");
            Files.createDirectories(dir);
            Path dest = dir.resolve(nome);
            if (!sovrascrivi && Files.exists(dest)) {
                return true;
            }
            Path tmp = dir.resolve(nome + ".tmp");
            Files.deleteIfExists(tmp);
            jdbc.execute("BACKUP TO '" + tmp.toString().replace("'", "''") + "'");
            Files.move(tmp, dest, StandardCopyOption.REPLACE_EXISTING);
            return true;
        } catch (Exception e) {
            LOG.warn("Backup {} non riuscito: {}", nome, e.getMessage());
            return false;
        }
    }

    private void pulisci(String prefisso, int tieni) {
        try (Stream<Path> s = Files.list(Path.of(dataDir, "backup"))) {
            List<Path> tutti = s.filter(p -> p.getFileName().toString().startsWith(prefisso)
                    && p.getFileName().toString().endsWith(".zip")).sorted().toList();
            for (int i = 0; i < tutti.size() - tieni; i++) {
                Files.deleteIfExists(tutti.get(i));
            }
        } catch (Exception e) {
            LOG.warn("Pulizia backup non riuscita: {}", e.getMessage());
        }
    }
}
