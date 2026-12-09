package it.repository.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import it.repository.service.AppShutdown;

@RestController
@RequestMapping("/api")
public class ControlController {

    private final AppShutdown shutdown;

    public ControlController(AppShutdown shutdown) {
        this.shutdown = shutdown;
    }

    @PostMapping("/shutdown")
    public ResponseEntity<Void> shutdown(@RequestHeader(value = "X-Repository-Action", required = false) String azione) {
        if (!"shutdown".equals(azione)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        shutdown.exitAsync();
        return ResponseEntity.noContent().build();
    }
}
