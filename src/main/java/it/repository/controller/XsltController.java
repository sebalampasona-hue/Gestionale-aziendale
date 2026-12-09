package it.repository.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import it.repository.service.XsltService;
import it.repository.service.XsltService.XsltException;

/** HL7 Studio: GET /api/xslt/info (versione del motore), POST /api/xslt/transform {xsl, xml} -> testo del risultato. */
@RestController
@RequestMapping("/api/xslt")
public class XsltController {

    private static final String TESTO = "text/plain;charset=UTF-8";

    private final XsltService service;

    public XsltController(XsltService service) {
        this.service = service;
    }

    public record Richiesta(String xsl, String xml) { }

    @GetMapping(value = "/info", produces = TESTO)
    public String info() {
        return service.version();
    }

    @PostMapping(value = "/transform", consumes = "application/json", produces = TESTO)
    public ResponseEntity<String> transform(@RequestBody Richiesta richiesta) {
        if (richiesta == null || richiesta.xsl() == null || richiesta.xml() == null) {
            return ResponseEntity.badRequest().body("Servono sia il foglio XSLT sia il messaggio XML");
        }
        try {
            return ResponseEntity.ok(service.transform(richiesta.xsl(), richiesta.xml()));
        } catch (XsltException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }
}
