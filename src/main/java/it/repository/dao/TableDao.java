package it.repository.dao;

import java.util.List;
import java.util.Map;
import java.util.LinkedHashMap;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** Accesso SQL generico. I nomi di tabella e colonna arrivano solo dal registro {@code Tables}, mai dall'utente. */
@Repository
public class TableDao {

    private final JdbcTemplate jdbc;

    public TableDao(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public void deleteAll(String table) {
        jdbc.update("DELETE FROM " + table);
    }

    public void insert(String table, List<String> cols, List<Object[]> rows) {
        if (rows.isEmpty()) {
            return;
        }
        String marks = String.join(",", cols.stream().map(c -> "?").toList());
        jdbc.batchUpdate("INSERT INTO " + table + " (" + String.join(",", cols) + ") VALUES (" + marks + ")", rows);
    }

    /** Payload JSON delle righe in ordine originale; con filtro opzionale colonna = valore. */
    public List<String> payloads(String table, String filterCol, String filterVal) {
        if (filterCol == null) {
            return jdbc.queryForList("SELECT payload FROM " + table + " ORDER BY pos", String.class);
        }
        return jdbc.queryForList("SELECT payload FROM " + table + " WHERE " + filterCol + " = ? ORDER BY pos",
                String.class, filterVal);
    }

    public List<String> payloadById(String table, String id) {
        return jdbc.queryForList("SELECT payload FROM " + table + " WHERE id = ?", String.class, id);
    }

    public Map<String, String> kv() {
        Map<String, String> m = new LinkedHashMap<>();
        jdbc.query("SELECT k, payload FROM kv_state", rs -> { m.put(rs.getString(1), rs.getString(2)); });
        return m;
    }

    public String kvGet(String k) {
        List<String> r = jdbc.queryForList("SELECT payload FROM kv_state WHERE k = ?", String.class, k);
        return r.isEmpty() ? null : r.get(0);
    }

    public boolean hasData() {
        Integer n = jdbc.queryForObject("SELECT COUNT(*) FROM kv_state", Integer.class);
        return n != null && n > 0;
    }

    public void deleteWhere(String table, String col, String val) {
        jdbc.update("DELETE FROM " + table + " WHERE " + col + " = ?", val);
    }

    public void deleteLegame(String ownerTab, String ownerId) {
        jdbc.update("DELETE FROM legame WHERE owner_tab = ? AND owner_id = ?", ownerTab, ownerId);
    }
}
