package it.repository.model;

import java.util.List;

/** Come una collezione dello stato JSON diventa una tabella. subKey è usata solo da "repo" (procdb, funcdb...). */
public record TableSpec(String table, String key, String subKey, List<Col> cols, List<String> links, List<Child> children) { }
