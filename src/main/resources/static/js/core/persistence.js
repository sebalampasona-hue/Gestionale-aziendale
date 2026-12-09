'use strict';
/* ================= Persistenza: database locale H2 (vedi api.js) ================= */
const supportsFS = false;     // il vecchio collegamento a un file JSON è sostituito dal database locale
let fileHandle = null, fileStatus = 'none', lastFile = 0;

function commit(){
  state.meta.savedAt = Date.now();
  scheduleSync();
  renderBanner();
}
async function init(){
  await loadFromServer();
  if(dbReady && intSyncAll()) commit();
  render();
}
function exportJson(){
  const blob = new Blob([JSON.stringify(state, null, 2)], {type:'application/json'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = 'repository-query-sql-' + new Date().toISOString().slice(0,10) + '.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  state.meta.lastExport = Date.now(); logAct('⬇️', 'Backup JSON esportato', '', 'dati'); commit(); render();
}
/** Import JSON: sostituisce tutti i dati con PUT /api/state (transazione unica sul server), poi rilegge dal database per verifica. */
async function importJson(file){
  let o;
  try{ o = JSON.parse(await file.text()); }catch(e){ toast('File non valido: ' + e.message); return; }
  if(!o || typeof o !== 'object' || !Array.isArray(o.query)){ toast('File non valido: formato non riconosciuto'); return; }
  if(!dbReady){ toast('Database locale non raggiungibile: import annullato'); return; }
  const cnt = a => Array.isArray(a) ? a.length : 0;
  const nRepo = REPO_KEYS.reduce((n, k) => n + cnt((o.repo || {})[k]), 0);
  const riep = cnt(o.query) + ' query, ' + cnt(o.procedure) + ' procedure, ' + cnt(o.clienti) + ' clienti, ' + cnt(o.prodotti) + ' prodotti, ' + nRepo + ' oggetti repository';
  if(cnt(o.query) + cnt(o.procedure) + cnt(o.clienti) + cnt(o.prodotti) + nRepo === 0
     && !confirm('ATTENZIONE: il file NON contiene dati (nessuna query, procedura, cliente, prodotto o oggetto).\nImportarlo cancellerebbe tutti i dati attuali. Continuare?')) return;
  if(!confirm('Sostituire tutti i dati attuali con quelli del file?\n\nIl file contiene: ' + riep + '.')) return;
  while(dbBusy) await new Promise(r => setTimeout(r, 50));
  const prev = state, prevSnap = dbSnap;
  dbReady = false; clearTimeout(dbTimer);            // blocca il sync incrementale durante l'import
  try{
    state = normalize(o); ensureIds();
    logAct('📥', 'Dati importati da file JSON', '', 'dati');
    state.meta.savedAt = Date.now(); state.meta.lastExport = Date.now();
    await putFull();                                  // scrittura completa e atomica
    const r = await dbCall('GET', '/state');          // verifica: si lavora su ciò che il database ha davvero salvato
    dbVer = r.headers.get('X-Repo-Version') || dbVer;
    state = normalize(await r.json()); ensureIds();
    dbSnap = snapshot(); dbStat.s = 'ok'; dbLast = Date.now();
    ui.view = 'query'; ui.draft = null; render(); toast('Dati importati: ' + riep);
  }catch(e){
    state = prev; dbSnap = prevSnap; dbStat.s = 'err'; dbStat.msg = e.message;
    render(); toast('Import NON riuscito (dati precedenti mantenuti): ' + e.message);
  }finally{ dbReady = true; renderBanner(); }
}
