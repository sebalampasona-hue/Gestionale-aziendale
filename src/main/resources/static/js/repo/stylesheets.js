'use strict';
/* ================= v1.14: versioni dei fogli di stile ================= */
/* dichiarazioni di funzione: servono già a normalize() durante il caricamento */
function svNorm(s){ return String(s || '').replace(/\r\n/g, '\n'); }
function svLatest(o){ return (o.revisioni || []).reduce((m, r) => !m || r.n > m.n ? r : m, null); }
function svNew(n, codice, extra){ return Object.assign({n, codice, note: '', verIds: [], data: Date.now(), autore: '', isDefault: false}, extra); }
/* dati precedenti: il codice diventa v1; se un file è stato modificato con una versione vecchia, la modifica diventa una nuova versione */
function svNormalize(o){
  o.msgProva = (Array.isArray(o.msgProva) ? o.msgProva : []).filter(m => m && typeof m === 'object').map(m => Object.assign({id: uid(), nome: '', msg: '', rif: null, creata: Date.now()}, m, {nome: String(m.nome || ''), msg: String(m.msg || '')}));
  o.revisioni = (Array.isArray(o.revisioni) ? o.revisioni : []).map(r => Object.assign(svNew(1, '', {data: 0}), r));
  const last = svLatest(o);
  if(!last){ if(o.codice) o.revisioni.push(svNew(1, o.codice, {data: o.aggiornata || 0, autore: o.autore, isDefault: true})); return; }
  if(o.codice && svNorm(o.codice) !== svNorm(last.codice)){ o.revisioni.push(svNew(last.n + 1, o.codice, {data: o.aggiornata || 0, autore: o.autore, note: 'Modifica fatta con una versione precedente del repository'})); }
  svSync(o);
}
/* codice e autore del foglio sono sempre quelli dell'ultima versione */
function svSync(o){
  const last = svLatest(o);
  if(last){ o.codice = last.codice; o.autore = last.autore; if(!o.revisioni.some(r => r.isDefault)) last.isDefault = true; }
}
function svVersLbl(o){ return (o.versioni || []).map(x => ({id: x.v, l: ow(REPO.stili).name(x.p) + ' – ' + verNm(ow(REPO.stili), x.p, x.v)})); }
function svAllLbl(id){ const m = state.middleware.find(m => m.versioni.some(v => v.id === id)); return m ? m.nome + ' – ' + m.versioni.find(v => v.id === id).nome : ''; }
function svOpenDraft(d){
  d.o.revisioni = d.o.revisioni || [];
  const r = svLatest(d.o); d.viewRev = r ? r.n : null; d.rnote = r ? r.note : ''; d.rver = r ? r.verIds.slice() : []; d.da = ''; d.db = 'editor';
}
function svSyncDraft(){
  const f = $('#rform'), d = ui.rdraft; if(!f || !d || d.t !== 'stili') return;
  if(f.elements.revNote) d.rnote = f.elements.revNote.value;
  const box = [...f.querySelectorAll('input[data-svver]')]; if(box.length) d.rver = box.filter(x => x.checked).map(x => x.value);
}
const svViewed = d => (d.o.revisioni || []).find(r => r.n === d.viewRev);
const svDirtyCode = d => { const r = svViewed(d); return r ? svNorm(r.codice) !== svNorm(d.o.codice) || r.note !== d.rnote : !!d.o.codice; };
function svCodeBox(){
  const d = ui.rdraft, last = svLatest(d.o), vs = svVersLbl(d.o);
  (d.rver || []).forEach(id => { if(!vs.some(x => x.id === id) && svAllLbl(id)) vs.push({id, l: svAllLbl(id)}); });
  return `<div class="card"><div class="fld"><label>Note della versione ${d.viewRev ? 'v' + d.viewRev : '(nuova)'}${last && d.viewRev !== last.n ? ' · versione non corrente' : ''}</label><input name="revNote" value="${esc(d.rnote)}" placeholder="Cosa cambia in questa versione"></div>
    <div style="margin-top:8px"><span class="muted">Versioni middleware di questa versione:</span> ${vs.map(v => `<label class="chk"><input type="checkbox" data-svver value="${v.id}" ${d.rver.includes(v.id) ? 'checked' : ''}> ${esc(v.l)}</label>`).join('') || '<span class="muted">associa prima middleware e versioni</span>'}</div></div>`;
}
function svButtons(){
  const d = ui.rdraft, last = svLatest(d.o);
  if(!last) return '<button class="pri" type="button" data-act="saver">Salva</button>';
  return `<button class="pri" type="button" data-act="saver">${d.viewRev === last.n ? 'Salva (aggiorna v' + last.n + ')' : 'Salva solo dati scheda'}</button><button type="button" data-act="svnew">Salva come nuova versione (v${last.n + 1})</button>`;
}
function svHistory(){
  const d = ui.rdraft, revs = (d.o.revisioni || []).slice().sort((a, b) => b.n - a.n), last = svLatest(d.o);
  if(!revs.length) return '';
  const opts = sel => revs.map(r => `<option value="${r.n}" ${String(r.n) === String(sel) ? 'selected' : ''}>v${r.n}</option>`).join('') + `<option value="editor" ${sel === 'editor' ? 'selected' : ''}>Testo nell'editor</option>`;
  const da = d.da || (revs[1] || revs[0]).n;
  return `<h3>Storico versioni</h3><div class="card mgt"><table><thead><tr><th>Ver.</th><th>Default</th><th>Data</th><th>Versioni middleware</th><th>Note</th><th></th></tr></thead><tbody>
    ${revs.map(r => `<tr style="${r.isDefault ? 'background:var(--ok-bg)' : ''}"><td><b>v${r.n}</b>${r.autore ? ` <span class="badge bd-w">autore: ${esc(r.autore)}</span>` : ''}${r === last ? ' <span class="badge">corrente</span>' : ''}${r.n === d.viewRev ? ' <span class="badge var">aperta</span>' : ''}</td>
    <td><button type="button" class="sm" data-act="svdef" data-n="${r.n}" title="Imposta come versione predefinita">${r.isDefault ? '⭐' : '☆'}</button></td><td>${fmt(r.data) || '—'}</td>
    <td>${r.verIds.map(svAllLbl).filter(Boolean).map(x => `<span class="badge">${esc(x)}</span>`).join(' ') || '—'}</td><td>${esc(r.note)}</td>
    <td><button type="button" class="sm" data-act="svload" data-n="${r.n}">Carica</button> <button type="button" class="sm" data-act="svdiff" data-n="${r.n}" title="Confronta con la versione precedente">Diff</button>${revs.length > 1 ? ` <button type="button" class="sm dng" data-act="svdel" data-n="${r.n}">Elimina</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
  <h3 id="svdiffh">Confronto versioni (diff)</h3><div class="card"><div class="row" style="margin-bottom:8px"><select data-sv="da" aria-label="Lato sinistro">${opts(da)}</select><span>→</span><select data-sv="db" aria-label="Lato destro">${opts(d.db)}</select>
    ${[['ws', 'Ignora spazi'], ['cs', 'Ignora maiuscole'], ['all', 'Mostra righe invariate']].map(([k, l]) => `<label class="chk"><input type="checkbox" data-svopt="${k}" ${ui.diffOpt[k] ? 'checked' : ''}> ${l}</label>`).join('')}</div>
    <div id="svsum" style="font-weight:600;margin-bottom:6px"></div><div id="svout" style="overflow:auto"></div></div>`;
}
function svDiff(){
  const d = ui.rdraft; if(!d || d.t !== 'stili' || !$('#svout')) return;
  const side = v => { if(v === 'editor') return $('#rform').elements.codice.value; const r = d.o.revisioni.find(x => String(x.n) === String(v)); return r ? r.codice : ''; };
  const r = buildDiff(side($('[data-sv=da]').value), side($('[data-sv=db]').value), ui.diffOpt);
  $('#svsum').innerHTML = r.summary; $('#svout').innerHTML = r.html;
}
/* salvataggio della scheda: aggiorna l'ultima versione, ne crea una nuova o salva solo i dati */
function svApply(asNew){
  svSyncDraft(); const d = ui.rdraft, o = d.o, last = svLatest(o), v = svViewed(d);
  if(!last){ if(o.codice.trim()){ o.revisioni = [svNew(1, o.codice, {note: d.rnote, verIds: d.rver.slice(), isDefault: true})]; } }
  else if(asNew){
    if(svNorm(o.codice) === svNorm(last.codice) && !confirm('Il codice è identico alla v' + last.n + '. Creare comunque una nuova versione?')) return false;
    o.revisioni.push(svNew(last.n + 1, o.codice, {note: v && d.rnote === v.note ? '' : d.rnote, verIds: d.rver.slice()}));
  } else if(v === last){
    if(svNorm(last.codice) !== svNorm(o.codice)){ last.autore = ''; last.data = Date.now(); }
    Object.assign(last, {codice: o.codice, note: d.rnote, verIds: d.rver.slice()});
  } else {
    if(v && svNorm(v.codice) !== svNorm(o.codice) && !confirm('Il codice modificato non viene salvato sulla vecchia versione: per conservarlo usa «Salva come nuova versione». Salvare solo i dati della scheda?')) return false;
    if(v) Object.assign(v, {note: d.rnote, verIds: d.rver.slice()});
  }
  svSync(o); return true;
}
function svPersist(){
  const d = ui.rdraft; if(d.isNew) return;
  const s = state.repo.stili.find(x => x.id === d.o.id); if(!s) return;
  s.revisioni = JSON.parse(JSON.stringify(d.o.revisioni)); s.aggiornata = Date.now(); svSync(s); commit();
}
function svAct(a, ds){
  const d = ui.rdraft; if(!d) return;
  if(a === 'svnew'){ saveRepo(true); return; }
  syncRepo(); svSyncDraft(); const r = d.o.revisioni.find(x => x.n === +ds.n); if(!r) return;
  const load = x => { d.viewRev = x.n; d.o.codice = x.codice; d.rnote = x.note; d.rver = x.verIds.slice(); };
  if(a === 'svload'){ if(svDirtyCode(d) && !confirm('Le modifiche non salvate a codice e note andranno perse. Continuare?')) return; load(r); render(); }
  if(a === 'svdef'){ d.o.revisioni.forEach(x => { x.isDefault = x === r; }); svPersist(); render(); }
  if(a === 'svdel'){
    if(d.o.revisioni.length < 2 || !confirm('Eliminare la versione v' + r.n + '?')) return;
    const open = d.viewRev === r.n; d.o.revisioni = d.o.revisioni.filter(x => x !== r);
    if(!d.o.revisioni.some(x => x.isDefault)) svLatest(d.o).isDefault = true;
    if(open) load(svLatest(d.o));
    svPersist(); logAct('🗑️', 'Foglio di stile «' + d.o.titolo + '»: eliminata v' + r.n, '', 'repo'); commit(); render();
  }
  if(a === 'svdiff'){
    const prev = d.o.revisioni.filter(x => x.n < r.n).sort((x, y) => y.n - x.n)[0];
    if(!prev){ toast('Non ci sono versioni precedenti'); return; }
    d.da = String(prev.n); d.db = String(r.n); render(); $('#svdiffh').scrollIntoView();
  }
}
document.addEventListener('change', e => {
  const t = e.target, d = ui.rdraft; if(ui.view !== 'rdetail' || !d || d.t !== 'stili') return;
  if(t.dataset.sv){ d[t.dataset.sv] = t.value; svDiff(); }
  if(t.dataset.svopt){ ui.diffOpt[t.dataset.svopt] = t.checked; svDiff(); }
});

