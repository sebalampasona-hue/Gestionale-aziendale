# Repository (Spring Boot + H2)

## Sviluppo
- **IntelliJ**: File > Open > `pom.xml`, Run su `RepositoryApplication` (si apre il browser su http://localhost:8090).
- **Maven**: `mvn spring-boot:run`

## Pacchetto per gli utenti
`mvn package` produce:
- `target/repository.jar` — jar eseguibile (Tomcat + H2 incorporati);
- `target/repository-pacchetto.zip` — cartella `Repository/` con jar, `avvia-repository.bat`/`.sh` e `LEGGIMI.txt`: l'utente la scompatta e avvia (serve Java 17+).
- Opzionale: `scripts/crea-installer-windows.bat` crea un installer `.exe` con Java incluso (JDK 17+ e WiX 3).

Al primo avvio di ogni utente Flyway crea il database in `~/.repository` con tutte le tabelle; negli aggiornamenti applica le nuove migrazioni. Backup automatici in `~/.repository/backup`: `giornaliero-AAAAMMGG.zip` (prima copia del giorno, 30 conservati), `ultimo.zip` (ogni 6 ore) e `prima-import-*.zip` (prima di ogni sostituzione completa, 10 conservati).

## Struttura
- `controller/` REST · `service/` logica · `dao/` accesso DB · `model/` entità · `dto/` oggetti di scambio · `config/` configurazione
- `resources/static/` front-end: `index.html`, `css/`, `js/` (un file per sezione), `images/`
- `resources/db/migration/` schema versionato (Flyway)
- `legacy/` il file originale Repository_1_18.html

## Database
Console SQL integrata (disattivata di default: avvia con la variabile d'ambiente `H2_CONSOLE=true`): http://localhost:8090/h2-console — JDBC URL `jdbc:h2:file:~/.repository/repository`, utente `sa`, password vuota.

Tabelle (schema in `db/migration/V2__schema_relazionale.sql`): cliente, prodotto (+prodotto_versione), modulo, dbms,
assoc_prodotto_cliente, query (+query_revisione), procedura, repo_oggetto (tipo = procdb, funcdb, trigdb, stili, js, job, analisi, canali, mirth),
middleware (+middleware_versione), assoc_middleware, utente, attivita, falso_allarme, glossario, assoc_vista, test_report, test_template,
`legame` (relazioni query/procedure/oggetti ↔ prodotti/clienti/versioni) e `kv_state` (meta, settings, ecc.).

Esempio:
```sql
SELECT q.titolo, p.nome AS prodotto, c.nome AS cliente
FROM query q
JOIN legame l ON l.owner_tab = 'query' AND l.owner_id = q.id AND l.campo = 'clienti'
JOIN prodotto p ON p.id = l.ref_id
JOIN cliente c ON c.id = l.ref2_id
ORDER BY c.nome, q.titolo;
```

API in lettura: `GET /api/tabelle`, `/api/tabelle/{tabella}`, `/api/tabelle/{tabella}/{id}`.

## Stato della migrazione
Fase 3 (attuale): il database è la fonte di verità. Il front-end carica con `GET /api/state` e, a ogni modifica, confronta lo stato con l'ultimo salvato
e invia solo le righe cambiate con `POST /api/sync` (`js/core/api.js`). `PUT /api/state` serve solo per primo avvio e import.
localStorage e file JSON collegato non sono più usati per i dati (restano export/import JSON come backup e scambio).
Sotto il cofano (ex fase 2): ogni salvataggio scrive le tabelle SQL; la colonna `payload` di ogni riga conserva il documento completo
(fonte di verità), le altre colonne sono la proiezione per interrogare. `PUT /api/state` salva tutto, `GET /api/state` ricompone.
Al primo avvio il vecchio documento unico (`app_state`) viene importato da solo.
Fase 3: sezione per sezione il front-end passa a REST per entità e le tabelle diventano la fonte di verità (via `payload`).

## Test
`mvn test` (in IntelliJ: Maven > Lifecycle > test) esegue `AppStateServiceTest` su H2 in memoria: salvataggio/rilettura senza perdita di campi, proiezione SQL,
sync incrementale, conflitto di versione (409), id duplicati tra sezioni del repository. Nel `pom.xml` `testFailureIgnore` è `true` finché i test non sono stati
eseguiti a verde almeno una volta: poi va portato a `false`.

## Più schede / più finestre
Ogni scrittura cambia una versione (`kv_state._marker`, header `X-Repo-Version`). Il front-end la rimanda in `baseVersion`: se un'altra scheda ha salvato, `POST /api/sync` risponde 409
e il front-end mostra un banner e smette di scrivere (nessuna sovrascrittura).

## Struttura del front-end
`index.html` + `css/app.css` + `js/<area>/<file>.js` (script classici, condividono lo scope globale: l'ordine in `index.html` conta).
`intsql.js` è stato diviso in `sql/intsql-analisi.js`, `sql/intsql-ui.js`, `sql/intsql-compat.js`, `admin/changelog.js`, `admin/impostazioni.js` (contenuto identico, solo separato).

## Avvio senza finestra, chiusura, Saxon (v1.19)
- `avvia-repository.bat` avvia `javaw` (nessuna finestra) e si chiude da solo quando `/api/ping` risponde; `chiudi-repository.bat`/`.sh`
  o il pulsante Home > "Chiudi l'applicazione" (v1.20: spostato dalle Impostazioni) chiamano `POST /api/shutdown` (richiede l'intestazione `X-Repository-Action: shutdown`).
- Uscita (v1.20): un `beforeunload` globale (`core/api.js`) chiede conferma a ogni chiusura/ricarica della scheda; si disattiva (`unloadOk`)
  solo dopo l'arresto dal pulsante. Il browser non permette di bloccare davvero la chiusura di una scheda, quindi (v1.20.1) c'è anche la difesa lato
  server: `SessionWatchdog` + `SessionController`. Ogni scheda manda `POST /api/session/ping?id=` ogni 15 s e `POST /api/session/bye?id=` (sendBeacon)
  alla chiusura; senza schede da `repository.auto-shutdown-grace-seconds` (10) l'applicazione si ferma (`AppShutdown`). Una scheda muta per
  `repository.auto-shutdown-timeout-seconds` (600) si considera chiusa. Non scatta finché nessuna scheda si è mai annunciata (avvio senza browser,
  IntelliJ in debug). Disattivabile con `repository.auto-shutdown=false`.
- Gli errori vanno letti in `~/.repository/repository.log` (rotazione 5 x 5 MB).
- HL7 Studio usa Saxon-HE 12.10 integrato: `GET /api/xslt/info`, `POST /api/xslt/transform` `{xsl, xml}` (`XsltService`, `XsltController`).
  I fogli con `version >= 2.0` usano questo motore in automatico; il vecchio "ponte" esterno non serve più.

## HL7 Studio: messaggio pipe o XML (v1.20)
Il messaggio di prova può essere HL7 v2 (pipe, deve iniziare con `MSH`) o XML: il formato è riconosciuto da `h7Fmt()` e mostrato accanto al titolo.
Il pipe viene convertito in XML stile Mirth (`er7ToXml`) prima dell'XSLT; l'XML è usato così com'è. Il risultato appare nelle schede
Risultato / HL7 (pipe, solo se la radice è `HL7Message`) / Anteprima HTML / XML in ingresso. «⇄ Converti» trasforma il riquadro pipe ⇄ XML,
«⬇ Scarica» salva la scheda visibile.

## Novità v1.21
- **HL7 Studio › Convertitore pipe ⇄ XML**: scheda separata dal transformer (`h7ConvHtml`/`h7ConvTo` in `js/hl7/`), usa `er7ToXml`/`xmlToEr7` senza motore XSLT.
- **Barra laterale richiudibile**: pulsante «« / »» o Ctrl+\\ (`toggleNavMin` in `js/ui/render.js`, classe `#app.navmin`, preferenza in localStorage `repoQuerySQL.navMin`).
- **Repository integrazioni › Export canali Mirth**: nuova collezione `repo.mirth` (tabella `repo_oggetto`, `tipo = mirth`, nessuna migrazione necessaria).
  L'XML esportato da Mirth è conservato intatto in `payload.codice` e si riscarica da elenco o scheda (`js/repo/mirth.js`). Registrata in `REPO_KEYS` (`js/core/utils.js`) e in `Tables.java`.
