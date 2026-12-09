package it.repository.controller;

import java.util.Optional;

import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import it.repository.dto.SyncRequest;
import it.repository.service.AppStateService;
import it.repository.service.BackupService;

@RestController
@RequestMapping("/api")
public class StateController {

    static final String VERSION_HEADER = "X-Repo-Version";

    private final AppStateService service;
    private final BackupService backup;

    public StateController(AppStateService service, BackupService backup) {
        this.service = service;
        this.backup = backup;
    }

    /** 200 con lo stato ricomposto dalle tabelle (versione nell'header X-Repo-Version), 204 se il database è ancora vuoto. */
    @GetMapping(value = "/state", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<String> get() {
        Optional<String> stato = service.load();
        if (stato.isEmpty()) {
            return ResponseEntity.noContent().build();
        }
        return ResponseEntity.ok().header(VERSION_HEADER, service.version()).body(stato.get());
    }

    /** Sostituzione completa (primo avvio, import): prima di riscrivere le tabelle salva una copia di sicurezza. */
    @PutMapping(value = "/state", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Void> put(@RequestBody String body) {
        if (service.hasData()) {
            backup.primaDi("import");
        }
        String versione = service.save(body);
        return ResponseEntity.noContent().header(VERSION_HEADER, versione).build();
    }

    /** Salvataggio incrementale: solo le righe cambiate. 409 se i dati sono stati modificati da un'altra sessione. */
    @PostMapping(value = "/sync", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Void> sync(@RequestBody SyncRequest request) {
        String versione = service.apply(request);
        return ResponseEntity.noContent().header(VERSION_HEADER, versione).build();
    }
}
