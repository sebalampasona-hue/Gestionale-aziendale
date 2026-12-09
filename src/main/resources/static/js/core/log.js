'use strict';
/* ================= v1.11.2: Log di sistema ================= */
const LOG_CATS = [['query','Query (nuove, versioni, modifiche, eliminazioni)'],['procedure','Procedure'],['repo','Oggetti DB, applicativo e integrazioni'],['anagrafiche','Anagrafiche (clienti, prodotti, moduli, DBMS, middleware)'],['utenti','Utenti'],['dati','Dati (import, export, cancellazione)']];
const logCatLbl = k => (LOG_CATS.find(x => x[0] === k) || ['', k])[1].replace(/ \(.*\)$/, '');
function inferCat(txt){
  const t = String(txt || '');
  if(/^(Nuovo utente|Utente )/.test(t)) return 'utenti';
  if(/^(Query |Nuova query|Nuova variante|Versione v|Modificata «)/.test(t)) return 'query';
  if(/^(Procedura |Nuova procedura|Modificata la procedura)/.test(t)) return 'procedure';
  if(/^(Dati importati|Backup|Tutti i dati)/.test(t)) return 'dati';
  if(/^(Trigger|Job applicativi|Procedure DB|Funzioni DB|JavaScript|Analisi codice|Fogli di stile|Canali): |foglio di stile/.test(t)) return 'repo';
  return 'anagrafiche';
}
const logOn = cat => !(state.settings.logCat && state.settings.logCat[cat] === false);

