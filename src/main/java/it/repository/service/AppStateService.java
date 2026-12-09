package it.repository.service;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import it.repository.dao.AppStateDao;
import it.repository.dao.TableDao;
import it.repository.dto.SyncRequest;
import it.repository.model.Child;
import it.repository.model.Col;
import it.repository.model.TableSpec;
import it.repository.model.Tables;

/**
 * Salva lo stato del front-end in tabelle SQL e lo ricompone.
 * Ogni riga conserva il documento completo in {@code payload} (nessuna perdita di campi);
 * le colonne e la tabella {@code legame} sono la proiezione interrogabile.
 */
@Service
public class AppStateService {

    private static final int LEGACY_ID = 1;
    private static final int MAX_S = 1000;
    private static final List<String> LEGAME_COLS = List.of("owner_tab", "owner_id", "campo", "pos", "ref_id", "ref2_id");
    private static final List<String> KV_COLS = List.of("k", "payload");

    private final TableDao dao;
    private final AppStateDao legacy;
    private final ObjectMapper mapper;

    public AppStateService(TableDao dao, AppStateDao legacy, ObjectMapper mapper) {
        this.dao = dao;
        this.legacy = legacy;
        this.mapper = mapper;
    }

    /** Righe da inserire, raggruppate per tabella (un solo batch per tabella). */
    private static final class Acc {
        final Map<String, List<String>> cols = new LinkedHashMap<>();
        final Map<String, List<Object[]>> rows = new LinkedHashMap<>();

        void add(String table, List<String> c, Object[] row) {
            cols.putIfAbsent(table, c);
            rows.computeIfAbsent(table, k -> new ArrayList<>()).add(row);
        }
    }

    // ---------------------------------------------------------------- lettura

    @Transactional
    public Optional<String> load() {
        if (!dao.hasData()) {
            // primo avvio dopo l'aggiornamento: importa il vecchio documento unico (tabella app_state)
            legacy.findById(LEGACY_ID).ifPresent(a -> store(parse(a.getPayload())));
        }
        if (!dao.hasData()) {
            return Optional.empty();
        }
        return Optional.of(compose().toString());
    }

    /** Versione corrente dei dati (cambia a ogni scrittura): serve a rilevare modifiche fatte da un'altra scheda. */
    @Transactional(readOnly = true)
    public String version() {
        String v = dao.kvGet("_marker");
        return v == null ? "0" : v;
    }

    @Transactional(readOnly = true)
    public boolean hasData() {
        return dao.hasData();
    }

    @Transactional(readOnly = true)
    public List<String> tableNames() {
        return Tables.ALL.stream().map(TableSpec::table).distinct().toList();
    }

    @Transactional(readOnly = true)
    public String list(String table) {
        requireTable(table);
        return "[" + String.join(",", dao.payloads(table, null, null)) + "]";
    }

    @Transactional(readOnly = true)
    public String get(String table, String id) {
        requireTable(table);
        List<String> r = dao.payloadById(table, id);
        if (r.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Elemento non trovato");
        }
        return r.get(0);
    }

    private void requireTable(String table) {
        if (Tables.ALL.stream().noneMatch(s -> s.table().equals(table))) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Tabella sconosciuta");
        }
    }

    private ObjectNode compose() {
        ObjectNode root = mapper.createObjectNode();
        ObjectNode repo = root.putObject("repo");
        for (TableSpec s : Tables.ALL) {
            ArrayNode arr = s.subKey() == null ? root.putArray(s.key()) : repo.putArray(s.subKey());
            List<String> rows = s.subKey() == null
                    ? dao.payloads(s.table(), null, null)
                    : dao.payloads(s.table(), "tipo", s.subKey());
            for (String p : rows) {
                arr.add(read(p));
            }
        }
        dao.kv().forEach((k, v) -> {
            if (k.startsWith("_")) {
                return;                                   // marcatori interni
            }
            if (k.startsWith("repo.")) {
                repo.set(k.substring(5), read(v));
            } else {
                root.set(k, read(v));
            }
        });
        return root;
    }

    // -------------------------------------------------- scrittura incrementale

    @Transactional
    public String apply(SyncRequest req) {
        if (req.baseVersion() != null && !req.baseVersion().equals(version())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Dati modificati da un'altra sessione");
        }
        Acc acc = new Acc();
        if (req.deletes() != null) {
            for (SyncRequest.Ref d : req.deletes()) {
                removeElement(spec(d.c()), d.id());
            }
        }
        if (req.upserts() != null) {
            for (SyncRequest.Upsert u : req.upserts()) {
                TableSpec s = spec(u.c());
                if (u.id() == null || u.id().isBlank() || u.doc() == null) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Elemento senza id");
                }
                removeElement(s, u.id());
                addElement(acc, s, u.id(), u.pos(), u.doc());
            }
        }
        flush(acc);
        if (req.kv() != null) {
            req.kv().forEach((k, v) -> {
                dao.deleteWhere("kv_state", "k", k);
                dao.insert("kv_state", KV_COLS, List.<Object[]>of(new Object[] {k, v.toString()}));
            });
        }
        String nuova = UUID.randomUUID().toString();
        dao.deleteWhere("kv_state", "k", "_marker");
        dao.insert("kv_state", KV_COLS, List.<Object[]>of(new Object[] {"_marker", nuova}));
        return nuova;
    }

    private TableSpec spec(String c) {
        return Tables.ALL.stream()
                .filter(s -> (s.subKey() == null ? s.key() : s.key() + "." + s.subKey()).equals(c))
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Collezione sconosciuta: " + c));
    }

    private void removeElement(TableSpec s, String id) {
        dao.deleteWhere(s.table(), "id", id);
        for (Child ch : s.children()) {
            dao.deleteWhere(ch.table(), ch.ownerCol(), id);
        }
        dao.deleteLegame(s.table(), id);
    }

    // ------------------------------------------------- scrittura completa

    @Transactional
    public String save(String json) {
        return store(parse(json));
    }

    private String store(JsonNode root) {
        Set<String> tables = new LinkedHashSet<>();
        for (TableSpec s : Tables.ALL) {
            tables.add(s.table());
            s.children().forEach(c -> tables.add(c.table()));
        }
        tables.add("legame");
        tables.add("kv_state");
        tables.forEach(dao::deleteAll);

        Acc acc = new Acc();
        Map<String, Set<String>> used = new HashMap<>();
        Set<String> handled = new HashSet<>();
        Set<String> handledRepo = new HashSet<>();

        for (TableSpec s : Tables.ALL) {
            handled.add(s.key());
            if (s.subKey() != null) {
                handledRepo.add(s.subKey());
            }
            JsonNode arr = s.subKey() == null ? root.get(s.key()) : root.path(s.key()).get(s.subKey());
            if (arr == null || !arr.isArray()) {
                continue;
            }
            Set<String> ids = used.computeIfAbsent(s.table(), t -> new HashSet<>());
            int pos = 0;
            for (JsonNode el : arr) {
                String id = el.path("id").asText("");
                if (id.isEmpty()) {
                    id = "n" + pos;
                }
                if (!ids.add(id)) {
                    id = id + "#" + pos;
                    ids.add(id);
                }
                addElement(acc, s, id, pos, el);
                pos++;
            }
        }
        flush(acc);

        // tutto ciò che non è una collezione (meta, settings, oggettiDb, chiaviDb, chiavi future...)
        List<Object[]> kv = new ArrayList<>();
        String versione = UUID.randomUUID().toString();
        kv.add(new Object[] {"_marker", versione});
        for (Iterator<Map.Entry<String, JsonNode>> it = root.fields(); it.hasNext();) {
            Map.Entry<String, JsonNode> e = it.next();
            if (e.getKey().equals("repo")) {
                for (Iterator<Map.Entry<String, JsonNode>> r = e.getValue().fields(); r.hasNext();) {
                    Map.Entry<String, JsonNode> re = r.next();
                    if (!handledRepo.contains(re.getKey())) {
                        kv.add(new Object[] {"repo." + re.getKey(), re.getValue().toString()});
                    }
                }
            } else if (!handled.contains(e.getKey())) {
                kv.add(new Object[] {e.getKey(), e.getValue().toString()});
            }
        }
        dao.insert("kv_state", KV_COLS, kv);
        return versione;
    }

    // ------------------------------------------------------- proiezione

    private void flush(Acc acc) {
        acc.rows.forEach((table, rows) -> dao.insert(table, acc.cols.get(table), rows));
    }

    private void addElement(Acc acc, TableSpec s, String id, int pos, JsonNode el) {
        List<String> cols = new ArrayList<>(List.of("id", "pos"));
        s.cols().forEach(c -> cols.add(c.name()));
        cols.add("payload");
        Object[] row = new Object[s.cols().size() + 3];
        row[0] = id;
        row[1] = pos;
        for (int i = 0; i < s.cols().size(); i++) {
            row[i + 2] = value(el, s.cols().get(i), s.subKey());
        }
        row[row.length - 1] = el.toString();
        acc.add(s.table(), cols, row);

        for (String f : s.links()) {
            addLinks(acc, s.table(), id, f, el.get(f));
        }
        for (Child ch : s.children()) {
            JsonNode list = el.get(ch.field());
            if (list == null || !list.isArray()) {
                continue;
            }
            List<String> kc = new ArrayList<>(List.of(ch.ownerCol(), "pos"));
            ch.cols().forEach(c -> kc.add(c.name()));
            int j = 0;
            for (JsonNode k : list) {
                Object[] kr = new Object[ch.cols().size() + 2];
                kr[0] = id;
                kr[1] = j++;
                for (int i = 0; i < ch.cols().size(); i++) {
                    kr[i + 2] = value(k, ch.cols().get(i), null);
                }
                acc.add(ch.table(), kc, kr);
            }
        }
    }

    private void addLinks(Acc acc, String table, String id, String field, JsonNode list) {
        if (list == null || !list.isArray()) {
            return;
        }
        int i = 0;
        for (JsonNode x : list) {
            if (x.isTextual()) {
                acc.add("legame", LEGAME_COLS, new Object[] {table, id, field, i, x.asText(), null});
            } else if (x.isObject() && x.hasNonNull("p") && x.hasNonNull("c")) {
                acc.add("legame", LEGAME_COLS, new Object[] {table, id, field, i, x.get("p").asText(), x.get("c").asText()});
            }
            i++;
        }
    }

    private Object value(JsonNode el, Col c, String subKey) {
        if (c.field().equals("$tipo")) {
            return subKey;
        }
        JsonNode n = el.get(c.field());
        if (n == null || n.isNull()) {
            return null;
        }
        switch (c.type()) {
            case 'b':
                return n.isBoolean() ? n.asBoolean() : null;
            case 'l':
                return n.isNumber() ? n.asLong() : null;
            case 't':
                return n.isValueNode() ? n.asText() : n.toString();
            default:
                String t = n.isValueNode() ? n.asText() : n.toString();
                return t.length() > MAX_S ? t.substring(0, MAX_S) : t;
        }
    }

    private JsonNode parse(String json) {
        try {
            JsonNode n = mapper.readTree(json);
            if (n == null || !n.isObject()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Atteso un oggetto JSON");
            }
            return n;
        } catch (JsonProcessingException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "JSON non valido");
        }
    }

    private JsonNode read(String json) {
        try {
            return mapper.readTree(json);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Documento corrotto nel database", e);
        }
    }
}
