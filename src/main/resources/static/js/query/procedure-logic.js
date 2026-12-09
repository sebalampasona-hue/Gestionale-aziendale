'use strict';
/* ================= Logica procedure ================= */
function newProc(){
  return {id: uid(), titolo: '', descrizione: '', passi: '', note: '', prodotti: [], clienti: [], queryIds: [], creata: Date.now(), aggiornata: Date.now()};
}
function openPDraft(p, isNew){
  ui.pdraft = {p, isNew, selP: ''};
  ui.view = 'procdetail'; render(); window.scrollTo(0, 0);
}
function syncProc(){
  const f = $('#pform'); if(!f || !ui.pdraft) return; const p = ui.pdraft.p, el = f.elements;
  ['titolo', 'descrizione', 'passi', 'note'].forEach(n => { p[n] = el[n].value; });
}
function saveProc(){
  syncProc(); const d = ui.pdraft, p = d.p;
  if(!p.titolo.trim()){ toast('Il titolo è obbligatorio'); return; }
  p.aggiornata = Date.now();
  const copy = JSON.parse(JSON.stringify(p)), i = state.procedure.findIndex(x => x.id === p.id);
  if(i >= 0) state.procedure[i] = copy; else state.procedure.push(copy);
  logAct(d.isNew ? '📋' : '✏️', d.isNew ? 'Nuova procedura «' + p.titolo + '»' : 'Modificata la procedura «' + p.titolo + '»', '', 'procedure', p.id);
  d.isNew = false; commit(); render(); toast('Procedura salvata');
}

