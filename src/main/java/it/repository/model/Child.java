package it.repository.model;

import java.util.List;

/** Array annidato (es. revisioni di una query) proiettato in una tabella figlia. */
public record Child(String field, String table, String ownerCol, List<Col> cols) { }
