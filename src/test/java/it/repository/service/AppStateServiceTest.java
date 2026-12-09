package it.repository.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;

import it.repository.dto.SyncRequest;

/**
 * Test della persistenza su H2 in memoria (stesso schema Flyway di produzione).
 * Ogni test riparte da save(), che sostituisce tutto il contenuto del database.
 */
@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:repotest;DB_CLOSE_DELAY=-1",
        "repository.data-dir=target/test-data",
        "repository.open-browser=false",
        "repository.backup.enabled=false"
})
class AppStateServiceTest {

    private static final String DOC = """
        {
          "meta": {"schema": 1, "savedAt": 1, "lastExport": 0},
          "clienti": [{"id": "c1", "nome": "Cliente Uno"}],
          "prodotti": [{"id": "p1", "nome": "Prodotto A", "padreId": "nd", "phaseOut": false,
                        "versioni": [{"id": "v1", "nome": "1.0", "data": "", "stato": "attiva", "note": ""}]}],
          "dbms": [{"id": "d1", "nome": "Oracle"}],
          "assoc": [{"id": "a1", "p": "p1", "c": "c1", "versioneId": "v1", "note": "", "cam": true}],
          "query": [{"id": "q1", "titolo": "Prima query", "baseId": null, "author": "io", "origine": "",
                     "creata": 1, "aggiornata": 2, "tags": ["x"], "prodotti": ["p1"],
                     "clienti": [{"p": "p1", "c": "c1"}],
                     "revisioni": [
                       {"n": 1, "sql": "select 1", "note": "", "data": 1, "isDefault": true, "autore": "io"},
                       {"n": 2, "sql": "select 2", "note": "", "data": 2, "isDefault": false, "autore": "io"}]}],
          "procedure": [],
          "repo": {"procdb": [{"id": "o1", "titolo": "Proc", "prodotti": [], "clienti": [], "versioni": []}],
                   "funcdb": [], "trigdb": [], "stili": [], "js": [], "job": [], "analisi": [], "canali": []},
          "anaProd": [{"id": "nd", "nome": "Modulo non definito", "descrizione": "", "phaseOut": false, "sistema": true}],
          "oggettiDb": {"chiave": 1},
          "chiaviDb": {},
          "settings": {"lockOnSave": true}
        }
        """;

    @Autowired
    AppStateService service;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    ObjectMapper mapper;

    private JsonNode loaded() throws Exception {
        return mapper.readTree(service.load().orElseThrow());
    }

    @Test
    void salvataggioCompletoERilettura_nonPerdeCampi() throws Exception {
        service.save(DOC);
        JsonNode originale = mapper.readTree(DOC);
        JsonNode letto = loaded();
        for (String k : List.of("clienti", "prodotti", "dbms", "assoc", "query", "anaProd", "oggettiDb", "settings")) {
            assertEquals(originale.get(k), letto.get(k), "collezione " + k);
        }
        assertEquals(originale.get("repo").get("procdb"), letto.get("repo").get("procdb"));
    }

    @Test
    void proiezioneSql_coloneETabelleFiglie() throws Exception {
        service.save(DOC);
        assertEquals("Prima query", jdbc.queryForObject("SELECT titolo FROM query WHERE id = 'q1'", String.class));
        assertEquals(2, jdbc.queryForObject("SELECT COUNT(*) FROM query_revisione WHERE query_id = 'q1'", Integer.class));
        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM legame WHERE owner_tab = 'query' AND owner_id = 'q1' AND campo = 'clienti'", Integer.class));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM prodotto_versione WHERE prodotto_id = 'p1'", Integer.class));
    }

    @Test
    void syncIncrementale_modificaECancellazione() throws Exception {
        service.save(DOC);
        ObjectNode q = (ObjectNode) mapper.readTree(DOC).get("query").get(0).deepCopy();
        q.put("titolo", "Modificata");
        SyncRequest req = new SyncRequest(
                List.of(new SyncRequest.Upsert("query", "q1", 0, q)),
                List.of(new SyncRequest.Ref("clienti", "c1")),
                Map.of(), null);
        service.apply(req);

        JsonNode letto = loaded();
        assertEquals("Modificata", letto.get("query").get(0).get("titolo").asText());
        assertEquals(0, letto.get("clienti").size());
        assertEquals("Modificata", jdbc.queryForObject("SELECT titolo FROM query WHERE id = 'q1'", String.class));
        assertEquals(2, jdbc.queryForObject("SELECT COUNT(*) FROM query_revisione WHERE query_id = 'q1'", Integer.class));
    }

    @Test
    void syncConVersioneVecchia_rispondeConflitto() {
        String v1 = service.save(DOC);

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> service.apply(new SyncRequest(List.of(), List.of(), Map.of(), "versione-sbagliata")));
        assertEquals(409, ex.getStatusCode().value());

        String v2 = service.apply(new SyncRequest(List.of(), List.of(), Map.of(), v1));
        assertNotEquals(v1, v2);
        assertEquals(v2, service.version());
    }

    @Test
    void idUgualiInSezioniDiverseDelRepository_nonRompono() throws Exception {
        ObjectNode doc = (ObjectNode) mapper.readTree(DOC);
        ObjectNode repo = (ObjectNode) doc.get("repo");
        repo.putArray("funcdb").addObject().put("id", "o1").put("titolo", "Funzione con lo stesso id");
        service.save(doc.toString());

        JsonNode letto = loaded();
        assertEquals(1, letto.get("repo").get("procdb").size());
        assertEquals(1, letto.get("repo").get("funcdb").size());
        assertEquals("Funzione con lo stesso id", letto.get("repo").get("funcdb").get(0).get("titolo").asText());
    }

    @Test
    void salvataggioCompleto_sostituisceTuttoIlContenuto() throws Exception {
        service.save(DOC);
        service.save("{\"clienti\": [], \"query\": []}");
        JsonNode letto = loaded();
        assertEquals(0, letto.get("query").size());
        assertEquals(0, letto.get("clienti").size());
        assertTrue(service.hasData());
    }
}
