package it.repository.controller;

import java.util.List;

import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import it.repository.service.AppStateService;

/** Lettura per tabella: /api/tabelle/query, /api/tabelle/cliente/{id}... (la scrittura passa ancora da /api/state). */
@RestController
@RequestMapping("/api/tabelle")
public class TableController {

    private final AppStateService service;

    public TableController(AppStateService service) {
        this.service = service;
    }

    @GetMapping
    public List<String> tabelle() {
        return service.tableNames();
    }

    @GetMapping(value = "/{nome}", produces = MediaType.APPLICATION_JSON_VALUE)
    public String elenco(@PathVariable String nome) {
        return service.list(nome);
    }

    @GetMapping(value = "/{nome}/{id}", produces = MediaType.APPLICATION_JSON_VALUE)
    public String elemento(@PathVariable String nome, @PathVariable String id) {
        return service.get(nome, id);
    }
}
