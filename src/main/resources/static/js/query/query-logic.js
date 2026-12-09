'use strict';
/* ================= Logica query ================= */
function newQuery(){
  return {id: uid(), titolo: '', dbmsId: (state.dbms[0] || {}).id || '', baseId: null, utilizzo: '', funzionalita: '', tabelle: '', viste: '',
    lock: Object.assign({}, state.settings.lockDefault), prodotti: [], clienti: [], revisioni: [], tags: [], author: (activeUser() && activeUser().author) ? activeUser().nome : '', origine: '', creata: Date.now(), aggiornata: Date.now()};
}
function openDraft(q, isNew, seed){
  const last = q.revisioni.find(r => r.n === maxRev(q));
  ui.draft = {q, isNew, viewRev: last ? last.n : null,
    sql: seed ? seed.sql : (last ? last.sql : ''),
    note: last ? last.note : '',
    verProdIds: seed ? (seed.verProdIds || []) : (last ? (last.verProdIds || []) : [])};
  ui.view = 'detail'; render(); window.scrollTo(0, 0);
}
function syncDraft(){
  const f = $('#qform'); if(!f || !ui.draft) return; const d = ui.draft, q = d.q, el = f.elements;
  ['titolo', 'utilizzo', 'funzionalita', 'tabelle', 'viste'].forEach(n => { q[n] = el[n].value; });
  q.dbmsId = el.dbmsId.value; if(!el.baseId.disabled) q.baseId = el.baseId.value || null;
  q.author = el.author.value.trim(); q.origine = el.origine.value;
  d.sql = el.sql.value; d.note = el.note.value;
  const D = intDerive(d.sql); if(D){ q.tabelle = D.tabelle; q.viste = D.viste; }   // Tabelle/Viste sono derivate dal SQL e dalla classificazione
}
function saveQuery(newRev){
  syncDraft(); const d = ui.draft, q = d.q;
  if(!q.titolo.trim()){ toast('Il titolo è obbligatorio'); return; }
  if(d.isNew && !q.author && authorSel().length){ toast('Indica l\'Author che inserisce la query'); return; }
  const latest = maxRev(q), now = Date.now();
  const data = {sql: d.sql, note: d.note, verProdIds: d.verProdIds || [], data: now};
  if(!q.revisioni.length || newRev){
    const isFirst = !q.revisioni.length;
    q.revisioni.push(Object.assign({n: latest + 1, isDefault: isFirst}, data));
    d.viewRev = latest + 1;
    d.cmpA = d.cmpB = null; // il confronto riparte dalle ultime due versioni
  }
  else if(d.viewRev === latest){ const rv = q.revisioni.find(r => r.n === latest); if(rv.autore && rv.sql !== d.sql) rv.autore = ''; Object.assign(rv, data); }
  if(state.settings.lockOnSave) LOCKABLE_FIELDS.forEach(([f]) => { q.lock[f] = true; });
  q.aggiornata = now;
  const i = state.query.findIndex(x => x.id === q.id);
  if(i >= 0) state.query[i] = q; else state.query.push(q);
  if(d.isNew) logAct(q.baseId ? '🆕' : '🆕', (q.baseId ? 'Nuova variante «' : 'Nuova query «') + q.titolo + '»', '', 'query', q.id);
  else logAct(newRev ? '📝' : '✏️', newRev ? 'Versione v' + d.viewRev + ' di «' + q.titolo + '»' : 'Modificata «' + q.titolo + '»', '', 'query', q.id);
  d.isNew = false; commit(); render(); toast('Query salvata');
}

