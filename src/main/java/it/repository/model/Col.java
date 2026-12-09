package it.repository.model;

/** Colonna derivata da un campo JSON. type: s=testo, t=testo lungo, b=booleano, l=numero. Il campo "$tipo" vale la sotto-chiave. */
public record Col(String name, String field, char type) { }
