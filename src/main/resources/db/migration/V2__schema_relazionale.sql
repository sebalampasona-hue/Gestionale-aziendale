-- Fase 2: schema relazionale. 'payload' resta il documento completo (fonte di verità);
-- le altre colonne sono la proiezione interrogabile con SQL. Nessuna FK di proposito (i dati storici possono avere riferimenti orfani).

CREATE TABLE cliente (
    id VARCHAR(200) PRIMARY KEY,
    pos INT NOT NULL,
    nome VARCHAR(1000),
    payload CLOB NOT NULL
);
CREATE TABLE dbms (
    id VARCHAR(200) PRIMARY KEY,
    pos INT NOT NULL,
    nome VARCHAR(1000),
    payload CLOB NOT NULL
);
CREATE TABLE modulo (
    id VARCHAR(200) PRIMARY KEY,
    pos INT NOT NULL,
    nome VARCHAR(1000),
    descrizione CLOB,
    phase_out BOOLEAN,
    sistema BOOLEAN,
    payload CLOB NOT NULL
);
CREATE TABLE prodotto (
    id VARCHAR(200) PRIMARY KEY,
    pos INT NOT NULL,
    nome VARCHAR(1000),
    padre_id VARCHAR(1000),
    phase_out BOOLEAN,
    payload CLOB NOT NULL
);
CREATE INDEX ix_prodotto_padre_id ON prodotto(padre_id);
CREATE TABLE prodotto_versione (
    prodotto_id VARCHAR(200) NOT NULL,
    pos INT NOT NULL,
    ver_id VARCHAR(1000),
    nome VARCHAR(1000),
    data VARCHAR(1000),
    stato VARCHAR(1000),
    note CLOB,
    PRIMARY KEY (prodotto_id, pos)
);
CREATE TABLE assoc_prodotto_cliente (
    id VARCHAR(200) PRIMARY KEY,
    pos INT NOT NULL,
    prodotto_id VARCHAR(1000),
    cliente_id VARCHAR(1000),
    versione_id VARCHAR(1000),
    cam BOOLEAN,
    note CLOB,
    payload CLOB NOT NULL
);
CREATE INDEX ix_assoc_prodotto_cliente_prodotto_id ON assoc_prodotto_cliente(prodotto_id);
CREATE INDEX ix_assoc_prodotto_cliente_cliente_id ON assoc_prodotto_cliente(cliente_id);
CREATE INDEX ix_assoc_prodotto_cliente_versione_id ON assoc_prodotto_cliente(versione_id);
CREATE TABLE query (
    id VARCHAR(200) PRIMARY KEY,
    pos INT NOT NULL,
    titolo VARCHAR(1000),
    base_id VARCHAR(1000),
    author VARCHAR(1000),
    origine VARCHAR(1000),
    creata BIGINT,
    aggiornata BIGINT,
    payload CLOB NOT NULL
);
CREATE INDEX ix_query_base_id ON query(base_id);
CREATE TABLE query_revisione (
    query_id VARCHAR(200) NOT NULL,
    pos INT NOT NULL,
    n BIGINT,
    testo_sql CLOB,
    note CLOB,
    data BIGINT,
    is_default BOOLEAN,
    autore VARCHAR(1000),
    PRIMARY KEY (query_id, pos)
);
CREATE TABLE procedura (
    id VARCHAR(200) PRIMARY KEY,
    pos INT NOT NULL,
    titolo VARCHAR(1000),
    descrizione CLOB,
    creata BIGINT,
    aggiornata BIGINT,
    payload CLOB NOT NULL
);
CREATE TABLE repo_oggetto (
    id VARCHAR(200) PRIMARY KEY,
    pos INT NOT NULL,
    tipo VARCHAR(1000),
    titolo VARCHAR(1000),
    dbms_id VARCHAR(1000),
    prodotto_id VARCHAR(1000),
    cliente_id VARCHAR(1000),
    versione_id VARCHAR(1000),
    autore VARCHAR(1000),
    payload CLOB NOT NULL
);
CREATE INDEX ix_repo_oggetto_tipo ON repo_oggetto(tipo);
CREATE INDEX ix_repo_oggetto_dbms_id ON repo_oggetto(dbms_id);
CREATE INDEX ix_repo_oggetto_prodotto_id ON repo_oggetto(prodotto_id);
CREATE INDEX ix_repo_oggetto_cliente_id ON repo_oggetto(cliente_id);
CREATE INDEX ix_repo_oggetto_versione_id ON repo_oggetto(versione_id);
CREATE TABLE middleware (
    id VARCHAR(200) PRIMARY KEY,
    pos INT NOT NULL,
    nome VARCHAR(1000),
    descrizione CLOB,
    payload CLOB NOT NULL
);
CREATE TABLE middleware_versione (
    middleware_id VARCHAR(200) NOT NULL,
    pos INT NOT NULL,
    ver_id VARCHAR(1000),
    nome VARCHAR(1000),
    data VARCHAR(1000),
    stato VARCHAR(1000),
    note CLOB,
    PRIMARY KEY (middleware_id, pos)
);
CREATE TABLE assoc_middleware (
    id VARCHAR(200) PRIMARY KEY,
    pos INT NOT NULL,
    prodotto_id VARCHAR(1000),
    cliente_id VARCHAR(1000),
    versione_id VARCHAR(1000),
    host VARCHAR(1000),
    note CLOB,
    payload CLOB NOT NULL
);
CREATE INDEX ix_assoc_middleware_prodotto_id ON assoc_middleware(prodotto_id);
CREATE INDEX ix_assoc_middleware_cliente_id ON assoc_middleware(cliente_id);
CREATE INDEX ix_assoc_middleware_versione_id ON assoc_middleware(versione_id);
CREATE TABLE utente (
    id VARCHAR(200) PRIMARY KEY,
    pos INT NOT NULL,
    nome VARCHAR(1000),
    is_author BOOLEAN,
    is_user BOOLEAN,
    payload CLOB NOT NULL
);
CREATE TABLE attivita (
    id VARCHAR(200) PRIMARY KEY,
    pos INT NOT NULL,
    quando BIGINT,
    ico VARCHAR(1000),
    txt CLOB,
    who VARCHAR(1000),
    cat VARCHAR(1000),
    ref VARCHAR(1000),
    payload CLOB NOT NULL
);
CREATE TABLE falso_allarme (
    id VARCHAR(200) PRIMARY KEY,
    pos INT NOT NULL,
    query_id VARCHAR(1000),
    chiave VARCHAR(1000),
    code VARCHAR(1000),
    titolo VARCHAR(1000),
    quando BIGINT,
    payload CLOB NOT NULL
);
CREATE INDEX ix_falso_allarme_query_id ON falso_allarme(query_id);
CREATE TABLE glossario (
    id VARCHAR(200) PRIMARY KEY,
    pos INT NOT NULL,
    nome VARCHAR(1000),
    tabella VARCHAR(1000),
    significato CLOB,
    note CLOB,
    creata BIGINT,
    aggiornata BIGINT,
    payload CLOB NOT NULL
);
CREATE TABLE assoc_vista (
    id VARCHAR(200) PRIMARY KEY,
    pos INT NOT NULL,
    nome VARCHAR(1000),
    payload CLOB NOT NULL
);
CREATE TABLE test_report (
    id VARCHAR(200) PRIMARY KEY,
    pos INT NOT NULL,
    titolo VARCHAR(1000),
    tipo VARCHAR(1000),
    data VARCHAR(1000),
    cliente_id VARCHAR(1000),
    prodotto_id VARCHAR(1000),
    versione_id VARCHAR(1000),
    esecutore VARCHAR(1000),
    ambiente VARCHAR(1000),
    payload CLOB NOT NULL
);
CREATE INDEX ix_test_report_tipo ON test_report(tipo);
CREATE INDEX ix_test_report_cliente_id ON test_report(cliente_id);
CREATE INDEX ix_test_report_prodotto_id ON test_report(prodotto_id);
CREATE INDEX ix_test_report_versione_id ON test_report(versione_id);
CREATE TABLE test_template (
    id VARCHAR(200) PRIMARY KEY,
    pos INT NOT NULL,
    nome VARCHAR(1000),
    tipo VARCHAR(1000),
    prodotto_id VARCHAR(1000),
    payload CLOB NOT NULL
);
CREATE INDEX ix_test_template_tipo ON test_template(tipo);
CREATE INDEX ix_test_template_prodotto_id ON test_template(prodotto_id);
CREATE TABLE legame (
    owner_tab VARCHAR(100) NOT NULL,
    owner_id  VARCHAR(200) NOT NULL,
    campo     VARCHAR(100) NOT NULL,
    pos       INT NOT NULL,
    ref_id    VARCHAR(200),
    ref2_id   VARCHAR(200)
);
CREATE INDEX ix_legame_owner ON legame(owner_tab, owner_id, campo);
CREATE INDEX ix_legame_ref ON legame(ref_id);
CREATE INDEX ix_legame_ref2 ON legame(ref2_id);

CREATE TABLE kv_state (
    k       VARCHAR(200) PRIMARY KEY,
    payload CLOB NOT NULL
);
