package it.repository.controller;

import java.util.regex.Pattern;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import it.repository.service.SessionWatchdog;

/** Segnali delle schede del browser: POST /api/session/ping?id=… (ogni 15 s) e /api/session/bye?id=… (alla chiusura, via sendBeacon). */
@RestController
@RequestMapping("/api/session")
public class SessionController {

    private static final Pattern ID = Pattern.compile("[A-Za-z0-9]{8,64}");

    private final SessionWatchdog watchdog;

    public SessionController(SessionWatchdog watchdog) {
        this.watchdog = watchdog;
    }

    @PostMapping("/ping")
    public ResponseEntity<Void> ping(@RequestParam("id") String id) {
        if (!ID.matcher(id).matches()) {
            return ResponseEntity.badRequest().build();
        }
        watchdog.ping(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/bye")
    public ResponseEntity<Void> bye(@RequestParam("id") String id) {
        if (!ID.matcher(id).matches()) {
            return ResponseEntity.badRequest().build();
        }
        watchdog.bye(id);
        return ResponseEntity.noContent().build();
    }
}
