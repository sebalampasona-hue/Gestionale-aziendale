-- Fase 1: l'intero repository come unico documento JSON.
-- Le tabelle relazionali (clienti, prodotti, query...) arriveranno con le migrazioni V2, V3, ...
CREATE TABLE app_state (
    id       INT       PRIMARY KEY,
    saved_at BIGINT    NOT NULL,
    payload  CLOB      NOT NULL
);
