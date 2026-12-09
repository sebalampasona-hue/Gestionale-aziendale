package it.repository.controller;

import java.util.Map;

import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import it.repository.RepositoryApplication;

/** /api/ping serve a riconoscere un'altra istanza già in esecuzione (vedi RepositoryApplication); /api/info dà la versione. */
@RestController
public class PingController {

    @GetMapping(value = "/api/ping", produces = MediaType.TEXT_PLAIN_VALUE)
    public String ping() {
        return "repository";
    }

    @GetMapping(value = "/api/info", produces = MediaType.APPLICATION_JSON_VALUE)
    public Map<String, String> info() {
        String v = RepositoryApplication.class.getPackage().getImplementationVersion();
        return Map.of("versione", v == null ? "sviluppo" : v);
    }
}
