'use strict';
/* ================= Persistenza su database locale (H2) via REST =================
   Il database è la fonte di verità. Il resto dell'app continua a modificare `state` e a chiamare commit():
   qui si confronta lo stato con l'ultimo salvato e si inviano al server solo le righe cambiate (POST /api/sync). */
const API = '/api';
const TOP_COLS = ['clienti', 'prodotti', 'dbms', 'anaProd', 'assoc', 'query', 'procedure', 'middleware', 'assocMw',
                  'utenti', 'attivita', 'falsiAllarmi', 'glossario', 'assocViste', 'testRep', 'testTpl']; // = Tables.java
const dbStat = {s: 'none', msg: ''};
let dbUnloading = false, dbVer = null;   // dbVer = versione dei dati letta dal server: serve a scoprire modifiche fatte da un'altra scheda
let appVer = '';
fetch(API + '/info').then(r => r.json()).then(j => { appVer = j.versione || ''; }).catch(() => {});
let dbSnap = null, dbReady = false, dbBusy = false, dbDirty = false, dbTimer, dbLast = 0;

const dbCols = () => TOP_COLS.map(k => ({c: k, arr: state[k]}))
  .concat(REPO_KEYS.map(k => ({c: 'repo.' + k, arr: (state.repo || {})[k]})));

/** Ogni elemento deve avere un id univoco nella sua collezione (assoc, attivita... non lo avevano). */
function ensureIds(){
  let n = 0;
  const seenBy = {};   // le collezioni repo.* condividono la stessa tabella (repo_oggetto): l'id deve essere univoco tra tutte
  dbCols().forEach(({c, arr}) => {
    const seen = seenBy[c.startsWith('repo.') ? 'repo' : c] ||= new Set();
    (arr || []).forEach(el => {
      if(!el || typeof el !== 'object') return;
      if(!el.id || seen.has(String(el.id))){ el.id = uid(); n++; }
      seen.add(String(el.id));
    });
  });
  return n;
}
function snapshot(){
  const cols = {}, kv = new Map();
  dbCols().forEach(({c, arr}) => {
    const m = new Map();
    (arr || []).forEach((el, i) => { if(el && typeof el === 'object') m.set(String(el.id), i + '|' + JSON.stringify(el)); });
    cols[c] = m;
  });
  Object.keys(state).forEach(k => { if(k !== 'repo' && !TOP_COLS.includes(k)) kv.set(k, JSON.stringify(state[k])); });
  Object.keys(state.repo || {}).forEach(k => { if(!REPO_KEYS.includes(k)) kv.set('repo.' + k, JSON.stringify(state.repo[k])); });
  return {cols, kv};
}
function diff(prev, cur){
  const upserts = [], deletes = [], kv = {};
  Object.keys(cur.cols).forEach(c => {
    const m = cur.cols[c], pm = prev.cols[c] || new Map();
    const arr = c.startsWith('repo.') ? state.repo[c.slice(5)] : state[c];
    m.forEach((sig, id) => { if(pm.get(id) !== sig){ const i = parseInt(sig, 10); upserts.push({c, id, pos: i, doc: arr[i]}); } });
    pm.forEach((sig, id) => { if(!m.has(id)) deletes.push({c, id}); });
  });
  cur.kv.forEach((j, k) => { if(prev.kv.get(k) !== j) kv[k] = JSON.parse(j); });
  return {upserts, deletes, kv};
}
async function dbCall(method, path, body){
  const r = await fetch(API + path, {method, cache: 'no-store', keepalive: dbUnloading && body !== undefined && JSON.stringify(body).length < 60000, headers: body === undefined ? {} : {'Content-Type': 'application/json'}, body: body === undefined ? undefined : JSON.stringify(body)});
  if(!r.ok && r.status !== 204) throw new Error('HTTP ' + r.status);
  return r;
}
const putFull = async () => { const r = await dbCall('PUT', '/state', state); dbVer = r.headers.get('X-Repo-Version') || dbVer; };

async function loadFromServer(){
  try{
    const r = await dbCall('GET', '/state');
    if(r.status === 204){ state = defaultState(); ensureIds(); await putFull(); }      // primo avvio: DB vuoto
    else { dbVer = r.headers.get('X-Repo-Version'); state = normalize(await r.json()); if(ensureIds()) await putFull(); }
    dbSnap = snapshot(); dbReady = true; dbStat.s = 'ok'; dbLast = Date.now();
  }catch(e){ dbReady = false; dbStat.s = 'err'; dbStat.msg = e.message; console.error('Database locale non raggiungibile', e); }
  renderBanner();
}
function scheduleSync(){ clearTimeout(dbTimer); dbTimer = setTimeout(flushSync, 400); }
async function flushSync(){
  if(!dbReady) return;                         // mai scrivere se il caricamento non è riuscito: si rischia di svuotare il DB
  if(dbBusy){ dbDirty = true; return; }
  dbBusy = true; dbDirty = false;
  try{
    ensureIds();
    const cur = snapshot(), d = diff(dbSnap, cur);
    if(d.upserts.length || d.deletes.length || Object.keys(d.kv).length){
      const r = await dbCall('POST', '/sync', Object.assign({}, d, {baseVersion: dbVer}));
      dbVer = r.headers.get('X-Repo-Version') || dbVer;
    }
    dbSnap = cur; dbStat.s = 'ok'; dbLast = Date.now();
  }catch(e){
    if(e.message === 'HTTP 409'){            // un'altra scheda/finestra ha salvato nel frattempo: si smette di scrivere per non sovrascrivere
      dbStat.s = 'conflict'; dbReady = false; dbDirty = false; clearTimeout(dbTimer);
    }else{ dbStat.s = 'err'; dbStat.msg = e.message; console.error('Salvataggio fallito', e); }
  }
  finally{ dbBusy = false; if(dbDirty || dbStat.s === 'err') scheduleSyncLater(); renderBanner(); }
}
function scheduleSyncLater(){ clearTimeout(dbTimer); dbTimer = setTimeout(flushSync, dbStat.s === 'err' ? 5000 : 400); }
async function dbRetry(){ if(!dbReady){ await loadFromServer(); render(); } else await flushSync(); }

// alla chiusura/ricarico della pagina invia subito le modifiche in attesa (altrimenti si perderebbe l'ultima, per via dei 400 ms di attesa)
addEventListener('pagehide', () => { dbUnloading = true; clearTimeout(dbTimer); flushSync(); try{ navigator.sendBeacon(API + '/session/bye?id=' + tabId); }catch(e){} });

/* Segnali di vita della scheda: quando il server non ne ha più di aperte (ultima scheda chiusa) si spegne da solo dopo pochi secondi,
   così il processo Java non resta attivo. Id nuovo a ogni caricamento: una ricarica saluta la vecchia pagina e annuncia la nuova. */
const tabId = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
const sessPing = () => fetch(API + '/session/ping?id=' + tabId, {method: 'POST', keepalive: true}).catch(() => {});
sessPing(); setInterval(sessPing, 15000);
addEventListener('pageshow', e => { if(e.persisted) sessPing(); });

/* Uscita: il pulsante «Chiudi l'applicazione» (Home) è il modo previsto. Il browser non permette di impedire la chiusura di una
   scheda, ma ogni tentativo (X, Ctrl+W, ricarica, indietro) apre la conferma del browser; si disattiva solo per l'uscita voluta.
   Se la scheda si chiude comunque, ci pensa il server (SessionWatchdog) a fermare il processo Java. */
let unloadOk = false;
addEventListener('beforeunload', e => { if(unloadOk) return; e.preventDefault(); e.returnValue = ''; });

/* Chiusura dell'applicazione (gira senza finestra): prima salva quanto in attesa, poi ferma il server. */
async function appExit(){
  if(!confirm('Chiudere l\'applicazione? Le modifiche vengono salvate prima di uscire. Per riaprirla avvia di nuovo Repository.')) return;
  clearTimeout(dbTimer);
  for(let i = 0; i < 50 && dbBusy; i++) await new Promise(r => setTimeout(r, 100));
  if(dbReady) await flushSync();
  if(dbReady && dbStat.s !== 'ok' && !confirm('L\'ultimo salvataggio non è riuscito. Uscire comunque perdendo le ultime modifiche?')) return;
  try{ await fetch(API + '/shutdown', {method: 'POST', headers: {'X-Repository-Action': 'shutdown'}}); }catch(e){}
  unloadOk = true;      // l'applicazione è chiusa: da qui la scheda si può chiudere senza avvisi
  document.body.innerHTML = '<div style="font:16px system-ui,sans-serif;max-width:460px;margin:18vh auto;text-align:center"><h2>Repository chiuso</h2><p>Puoi chiudere questa scheda. Per riaprire l\'applicazione avvia di nuovo Repository.</p></div>';
  setTimeout(() => window.close(), 300);
}
