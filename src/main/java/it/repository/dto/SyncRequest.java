package it.repository.dto;

import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * Modifiche incrementali inviate dal front-end: righe da scrivere, da cancellare e chiavi "kv" (meta, settings...).
 * baseVersion = versione dei dati su cui il front-end ha lavorato: se nel frattempo un'altra scheda ha salvato, il server risponde 409.
 */
public record SyncRequest(List<Upsert> upserts, List<Ref> deletes, Map<String, JsonNode> kv, String baseVersion) {

    /** c = collezione ("clienti", "query", "repo.procdb"...), id = id dell'elemento, pos = posizione nell'array. */
    public record Upsert(String c, String id, int pos, JsonNode doc) { }

    public record Ref(String c, String id) { }
}
