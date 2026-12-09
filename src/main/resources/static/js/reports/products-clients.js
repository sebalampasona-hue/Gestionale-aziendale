'use strict';
/* ================= v1.12: Prodotti ↔ Clienti ================= */
ui.af = {tp: '', tc: '', mod: '', hide: false, ver: false, regola: {p: '', op: 'has', v: ''}}; ui.adet = null; ui.undo = null; ui.avista = '';
const AOPS = [['has', 'è associato'], ['no', 'non è associato'], ['nover', 'è associato senza versione installata'], ['eq', 'ha la versione'], ['prec', 'ha una versione precedente a'], ['succ', 'ha una versione successiva a'], ['obs', 'ha una versione obsoleta']];
const aopVer = op => ['eq', 'prec', 'succ'].includes(op);
const getAssoc = (p, c) => state.assoc.find(a => a.p === p && a.c === c);
const verNome = a => { const pr = state.prodotti.find(x => x.id === a.p), v = pr && pr.versioni.find(x => x.id === a.versioneId); return v ? v.nome : ''; };
function verPos(prod, vid){   // posizione cronologica: per data di rilascio se presente su tutte le versioni, altrimenti ordine di inserimento
  const all = prod.versioni.every(v => v.data), arr = prod.versioni.map((v, i) => ({id: v.id, k: all ? v.data + '|' + String(i).padStart(4, '0') : String(i).padStart(4, '0')})).sort((a, b) => a.k < b.k ? -1 : 1);
  return arr.findIndex(x => x.id === vid);
}
function ruleMatch(r, cid){
  const prod = state.prodotti.find(x => x.id === r.p); if(!prod) return true;
  const a = getAssoc(r.p, cid);
  switch(r.op){
    case 'has': return !!a;
    case 'no': return !a;
    case 'nover': return !!a && !a.versioneId;
    case 'obs': { const v = a && prod.versioni.find(x => x.id === a.versioneId); return !!v && v.stato === 'obsoleta'; }
    case 'eq': return !!a && !!r.v && a.versioneId === r.v;
    case 'prec': case 'succ': { if(!a || !a.versioneId || !r.v) return false; const x = verPos(prod, a.versioneId), y = verPos(prod, r.v); return r.op === 'prec' ? x < y : x > y; }
  }
  return true;
}
function assocFilter(){
  const f = ui.af, tp = ukey(f.tp), tc = ukey(f.tc), r = f.regola;
  let pr = [...state.prodotti].sort((a, b) => a.nome.localeCompare(b.nome)), cl = [...state.clienti].sort((a, b) => a.nome.localeCompare(b.nome));
  if(tp) pr = pr.filter(p => ukey(modLbl(p.id)).includes(tp));
  if(f.mod) pr = pr.filter(p => (p.padreId || 'nd') === f.mod);
  if(tc) cl = cl.filter(c => ukey(c.nome).includes(tc));
  if(r && r.p) cl = cl.filter(c => ruleMatch(r, c.id));
  if(f.hide){
    const cs = new Set(cl.map(c => c.id)); pr = pr.filter(p => state.assoc.some(a => a.p === p.id && cs.has(a.c)));
    const ps = new Set(pr.map(p => p.id)); cl = cl.filter(c => state.assoc.some(a => a.c === c.id && ps.has(a.p)));
  }
  return {pr, cl};
}
function assocWarn(a){
  const prod = state.prodotti.find(x => x.id === a.p), w = [];
  if(prod && prod.phaseOut) w.push('prodotto in phase out');
  if(prod && prod.versioni.length && !a.versioneId) w.push('versione installata non indicata');
  const v = prod && prod.versioni.find(x => x.id === a.versioneId); if(v && v.stato === 'obsoleta') w.push('versione obsoleta in uso');
  return w;
}
function assocUsed(p, c){
  const f = x => x.clienti.some(y => y.p === p && y.c === c);
  return state.query.filter(f).length + state.procedure.filter(f).length + REPO_KEYS.reduce((n, k) => n + state.repo[k].filter(f).length, 0);
}
function assocSnap(){ return JSON.stringify({a: state.assoc, q: state.query.map(q => [q.id, q.clienti]), p: state.procedure.map(p => [p.id, p.clienti]), r: REPO_KEYS.map(k => [k, state.repo[k].map(o => [o.id, o.clienti])])}); }
function assocRestore(js){
  const o = JSON.parse(js); state.assoc = o.a;
  const mq = new Map(o.q), mp = new Map(o.p); state.query.forEach(q => { if(mq.has(q.id)) q.clienti = mq.get(q.id); }); state.procedure.forEach(p => { if(mp.has(p.id)) p.clienti = mp.get(p.id); });
  o.r.forEach(([k, l]) => { const m = new Map(l); state.repo[k].forEach(x => { if(m.has(x.id)) x.clienti = m.get(x.id); }); });
}
// applica una o più modifiche [{p, c, on}] con un'unica conferma, annullamento e voce di log; false se annullata o senza effetti
function assocApply(changes){
  const add = changes.filter(x => x.on && !getAssoc(x.p, x.c)), del = changes.filter(x => !x.on && getAssoc(x.p, x.c));
  if(!add.length && !del.length) return false;
  if(del.length){
    const conf = del.filter(x => { const a = getAssoc(x.p, x.c); return a.versioneId || a.note; }).length, used = del.reduce((n, x) => n + assocUsed(x.p, x.c), 0);
    if(del.length > 1 || conf || used){
      const m = [];
      if(conf) m.push(conf + ' con versione o note di configurazione');
      if(used) m.push('usate da ' + used + ' query, procedure o oggetti del repository (il collegamento verrà tolto)');
      if(!confirm('Verr' + (del.length === 1 ? 'à rimossa 1 associazione' : 'anno rimosse ' + del.length + ' associazioni') + (m.length ? ': ' + m.join('; ') : '') + '. Procedere? Subito dopo si potrà annullare.')) return false;
    }
  }
  const snap = del.length ? assocSnap() : null;
  add.forEach(x => state.assoc.push({p: x.p, c: x.c, versioneId: '', note: '', cam: true}));
  del.forEach(x => {
    state.assoc = state.assoc.filter(a => !(a.p === x.p && a.c === x.c));
    state.query.forEach(q => { q.clienti = q.clienti.filter(y => !(y.p === x.p && y.c === x.c)); });
    state.procedure.forEach(p => { p.clienti = p.clienti.filter(y => !(y.p === x.p && y.c === x.c)); });
    repoDropAssoc(x.p, x.c);
  });
  const one = (x, on) => (on ? 'Associato «' : 'Rimossa l\'associazione «') + nm('prodotti', x.p) + '» ' + (on ? 'a «' : '↔ «') + nm('clienti', x.c) + '»';
  if(add.length) logAct('🔗', add.length === 1 ? one(add[0], true) : 'Associati ' + add.length + ' prodotti (' + [...new Set(add.map(x => nm('clienti', x.c)))].slice(0, 3).join(', ') + ')', '', 'anagrafiche');
  if(del.length) logAct('🔗', del.length === 1 ? one(del[0], false) : 'Rimosse ' + del.length + ' associazioni prodotto ↔ cliente', '', 'anagrafiche');
  ui.undo = snap ? {snap, txt: del.length === 1 ? 'Rimossa l\'associazione «' + nm('prodotti', del[0].p) + '» ↔ «' + nm('clienti', del[0].c) + '»' : 'Rimosse ' + del.length + ' associazioni'} : null;
  commit(); return true;
}
function assocWarnings(){
  const ph = [], nv = [], ob = [];
  state.assoc.forEach(a => { const w = assocWarn(a), t = nm('prodotti', a.p) + ' @ ' + nm('clienti', a.c), it = {t, c: a.c};
    if(w.includes('prodotto in phase out')) ph.push(it); if(w.includes('versione installata non indicata')) nv.push(it); if(w.includes('versione obsoleta in uso')) ob.push(it); });
  const cs = state.clienti.filter(c => !state.assoc.some(a => a.c === c.id)), ps = state.prodotti.filter(p => !state.assoc.some(a => a.p === p.id));
  return [['Phase out ancora attivi presso clienti', ph.map(x => ['c', x.c, x.t])], ['Versione installata non indicata', nv.map(x => ['c', x.c, x.t])], ['Versioni obsolete in uso', ob.map(x => ['c', x.c, x.t])],
    ['Clienti senza prodotti', cs.map(c => ['c', c.id, c.nome])], ['Prodotti senza clienti', ps.map(p => ['p', p.id, modLbl(p.id)])]];
}
function assocDetail(){
  const d = ui.adet; if(!d) return '';
  const qb = l => l.length ? l.sort((a, b) => a.titolo.localeCompare(b.titolo)).map(q => `<span class="badge" data-act="openq" data-id="${q.id}" style="cursor:pointer">${esc(q.titolo)}</span>`).join('') : '<span class="muted">nessuna</span>';
  if(d.k === 'c'){
    const c = state.clienti.find(x => x.id === d.id); if(!c) return '';
    const as = state.assoc.filter(a => a.c === c.id).sort((a, b) => nm('prodotti', a.p).localeCompare(nm('prodotti', b.p)));
    return `<div class="card"><div class="bar" style="margin:0 0 8px"><b style="font-size:15px">🏢 ${esc(c.nome)}</b><span class="muted">${as.length} prodotti</span><button class="sm" data-aact="detx" style="margin-left:auto">Chiudi</button></div>
    <table><thead><tr><th>Prodotto</th><th>Versione installata</th><th>CAM</th><th>Note di configurazione</th><th>Segnalazioni</th></tr></thead><tbody>${as.map(a => `<tr><td>${esc(modLbl(a.p))}</td><td>${esc(verNome(a)) || '<span class="muted">—</span>'}</td><td>${a.cam ? 'Sì' : 'No'}</td><td>${esc(a.note)}</td><td>${assocWarn(a).map(w => `<span class="badge bd-w">${w}</span>`).join('')}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Nessun prodotto associato.</td></tr>'}</tbody></table>
    <p style="margin:8px 0 4px"><b>Query associate</b></p><div>${qb(state.query.filter(q => q.clienti.some(x => x.c === c.id)))}</div>
    <div class="bar" style="margin:10px 0 0"><button data-act="nav" data-v="config">Apri Configurazioni</button></div></div>`;
  }
  const p = state.prodotti.find(x => x.id === d.id); if(!p) return '';
  const as = state.assoc.filter(a => a.p === p.id).sort((a, b) => nm('clienti', a.c).localeCompare(nm('clienti', b.c)));
  return `<div class="card"><div class="bar" style="margin:0 0 8px"><b style="font-size:15px">📦 ${esc(modLbl(p.id))}</b><span class="muted">${as.length} clienti</span><button class="sm" data-aact="detx" style="margin-left:auto">Chiudi</button></div>
  <table><thead><tr><th>Cliente</th><th>Versione installata</th><th>CAM</th><th>Note di configurazione</th><th>Segnalazioni</th></tr></thead><tbody>${as.map(a => `<tr><td>${esc(nm('clienti', a.c))}</td><td>${esc(verNome(a)) || '<span class="muted">—</span>'}</td><td>${a.cam ? 'Sì' : 'No'}</td><td>${esc(a.note)}</td><td>${assocWarn(a).map(w => `<span class="badge bd-w">${w}</span>`).join('')}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Nessun cliente associato.</td></tr>'}</tbody></table>
  <p style="margin:8px 0 4px"><b>Query associate</b></p><div>${qb(state.query.filter(q => q.prodotti.includes(p.id)))}</div>
  <div class="bar" style="margin:10px 0 0"><button data-act="nav" data-v="config">Apri Configurazioni</button></div></div>`;
}
function assocBody(){
  const {pr, cl} = assocFilter(), f = ui.af, r = f.regola, n = state.assoc.filter(a => pr.some(p => p.id === a.p) && cl.some(c => c.id === a.c)).length;
  let rule = '';
  if(r.p){
    const prod = state.prodotti.find(x => x.id === r.p), vv = prod && prod.versioni.find(x => x.id === r.v);
    rule = `<div class="card"><b>Regola attiva</b>: clienti per cui «${esc(prod ? prod.nome : '')}» ${AOPS.find(x => x[0] === r.op)[1]}${aopVer(r.op) ? ' «' + esc(vv ? vv.nome : '…') + '»' : ''} · <b>${cl.length}</b> trovati`
      + (cl.length ? `<div style="margin-top:6px">${cl.map(c => { const a = getAssoc(r.p, c.id); return `<span class="badge" data-aact="det" data-k="c" data-id="${c.id}" style="cursor:pointer">${esc(c.nome)}${a && verNome(a) ? ' · ' + esc(verNome(a)) : ''}</span>`; }).join('')}</div>` : '') + '</div>';
  }
  const head = `<tr><th>Prodotto \\ Cliente</th>${cl.map(c => `<th><span data-aact="det" data-k="c" data-id="${c.id}" class="lnk" title="Dettaglio cliente">${esc(c.nome)}</span> <button class="sm ico" data-aact="col" data-c="${c.id}" title="Seleziona / deseleziona tutta la colonna (prodotti visibili)">☑</button></th>`).join('')}</tr>`;
  const body = pr.map(p => `<tr><td><span data-aact="det" data-k="p" data-id="${p.id}" class="lnk" title="Dettaglio prodotto">${esc(modLbl(p.id))}</span> <button class="sm ico" data-aact="row" data-p="${p.id}" title="Seleziona / deseleziona tutta la riga (clienti visibili)">☑</button></td>${cl.map(c => {
    const a = getAssoc(p.id, c.id), w = a ? assocWarn(a) : [], vn = a ? verNome(a) : '';
    return `<td ${w.length ? `class="aw" title="${esc(w.join(' · '))}"` : ''}><input type="checkbox" data-assoc data-p="${p.id}" data-c="${c.id}" ${a ? 'checked' : ''}>${a && f.ver && vn ? `<div class="avn">${esc(vn)}</div>` : ''}</td>`; }).join('')}</tr>`).join('');
  return `<div class="muted" style="margin:6px 0">Mostrati ${pr.length} prodotti × ${cl.length} clienti · ${n} associazioni${f.ver ? '' : ' · celle evidenziate: segnalazioni (passa il mouse)'}</div>${rule}
  ${pr.length && cl.length ? `<div class="stickywrap"><table class="matrix hov"><thead>${head}</thead><tbody>${body}</tbody></table></div>` : '<p class="muted">Nessun elemento con i filtri attivi.</p>'}${assocDetail()}`;
}
function viewAssoc(){
  if(!state.prodotti.length || !state.clienti.length) return `<h2>Prodotti ↔ Clienti</h2><p class="muted">Censisci almeno un prodotto e un cliente per poterli associare.</p>`;
  const f = ui.af, r = f.regola, prods = [...state.prodotti].sort((a, b) => a.nome.localeCompare(b.nome)), cls = [...state.clienti].sort((a, b) => a.nome.localeCompare(b.nome));
  const rp = state.prodotti.find(x => x.id === r.p), W = assocWarnings(), nw = W.reduce((n, x) => n + x[1].length, 0);
  const opt = (v, l, sel) => `<option value="${esc(v)}" ${sel ? 'selected' : ''}>${esc(l)}</option>`;
  return `<h2>Prodotti ↔ Clienti</h2><p class="muted">Spunta i prodotti in uso presso ciascun cliente. Clicca su un prodotto o un cliente per il dettaglio; per versione e note di configurazione usa la scheda <b>Configurazioni</b>.</p>
  ${ui.undo ? `<div class="banner warn"><span>${esc(ui.undo.txt)}.</span><button class="pri" data-aact="undo">↩ Annulla</button></div>` : ''}
  <div class="card"><div class="row" style="margin:0"><input data-af="tp" placeholder="🔎 Cerca prodotto" value="${esc(f.tp)}"><input data-af="tc" placeholder="🔎 Cerca cliente" value="${esc(f.tc)}">
    <select data-af="mod"><option value="">Tutti i moduli</option>${state.anaProd.map(a => opt(a.id, a.nome, f.mod === a.id)).join('')}</select>
    <label class="chk"><input type="checkbox" data-af="hide" ${f.hide ? 'checked' : ''}> Nascondi senza associazioni</label><label class="chk"><input type="checkbox" data-af="ver" ${f.ver ? 'checked' : ''}> Mostra versione installata</label><button class="sm" data-aact="reset">Azzera filtri</button></div>
  <div class="row" style="margin:8px 0 0"><b>Regola sui clienti:</b><select data-af="rp"><option value="">— nessuna —</option>${prods.map(p => opt(p.id, modLbl(p.id), r.p === p.id)).join('')}</select>
    <select data-af="rop" ${r.p ? '' : 'disabled'}>${AOPS.map(([k, l]) => opt(k, l, r.op === k)).join('')}</select>
    ${r.p && aopVer(r.op) ? `<select data-af="rv"><option value="">— versione —</option>${(rp ? rp.versioni : []).map(v => opt(v.id, v.nome, r.v === v.id)).join('')}</select>` : ''}</div>
  <div class="row" style="margin:8px 0 0"><b>Viste salvate:</b><select data-af="vista"><option value="">— scegli —</option>${state.assocViste.map(v => opt(v.id, v.nome, ui.avista === v.id)).join('')}</select><button class="sm" data-aact="vsave">Salva vista corrente…</button><button class="sm dng" data-aact="vdel" ${ui.avista ? '' : 'disabled'}>Elimina vista</button></div></div>
  <div class="card"><b>Operazioni in blocco</b> <span class="muted">(sul cliente scelto; le associazioni esistenti non vengono toccate)</span>
    <div class="row" style="margin:8px 0 0"><select id="bkdest"><option value="">Cliente destinazione…</option>${cls.map(c => opt(c.id, c.nome, false)).join('')}</select>
    <select id="bkfrom"><option value="">Copia le associazioni da…</option>${cls.map(c => opt(c.id, c.nome, false)).join('')}</select><button class="sm" data-aact="copy">Copia</button>
    <select id="bkmod"><option value="">Tutti i prodotti del modulo…</option>${state.anaProd.map(a => opt(a.id, a.nome, false)).join('')}</select><button class="sm" data-aact="modall">Associa</button></div></div>
  <details class="card" ${nw ? '' : ''}><summary style="cursor:pointer"><b>Segnalazioni</b> <span class="muted">· ${nw ? W.filter(x => x[1].length).map(x => x[0] + ': ' + x[1].length).join(' · ') : 'nessuna'}</span></summary>
    ${W.filter(x => x[1].length).map(([t, l]) => `<p style="margin:10px 0 4px"><b>${t}</b> (${l.length})</p><div>${l.slice(0, 60).map(([k, id, tx]) => `<span class="badge" data-aact="det" data-k="${k}" data-id="${id}" style="cursor:pointer">${esc(tx)}</span>`).join('')}${l.length > 60 ? ' <span class="muted">…</span>' : ''}</div>`).join('') || '<p class="muted">Nessuna anomalia rilevata.</p>'}</details>
  <div class="bar"><b>Esporta (secondo i filtri attivi):</b><button class="pri" data-aact="xlsx">⬇ Excel (.xlsx)</button><button data-aact="csv">⬇ CSV elenco</button><button data-aact="pdf">🖨 Stampa / PDF</button><span class="muted">Excel e PDF includono i totali per prodotto e per cliente.</span></div>
  <div id="abody">${assocBody()}</div>`;
}
const assocRefresh = () => { const b = $('#abody'); if(b) b.innerHTML = assocBody(); };
document.addEventListener('input', e => { const k = e.target.dataset && e.target.dataset.af; if(k === 'tp' || k === 'tc'){ ui.af[k] = e.target.value; assocRefresh(); } });
document.addEventListener('change', e => {
  const t = e.target, k = t.dataset && t.dataset.af; if(!k || k === 'tp' || k === 'tc') return;
  const f = ui.af, r = f.regola;
  if(k === 'mod') f.mod = t.value; else if(k === 'hide') f.hide = t.checked; else if(k === 'ver') f.ver = t.checked;
  else if(k === 'rp'){ r.p = t.value; r.v = ''; if(!r.p) r.op = 'has'; }
  else if(k === 'rop'){ r.op = t.value; if(!aopVer(r.op)) r.v = ''; } else if(k === 'rv') r.v = t.value;
  else if(k === 'vista'){ const v = state.assocViste.find(x => x.id === t.value); ui.avista = v ? v.id : ''; if(v) ui.af = JSON.parse(JSON.stringify(v.f)); }
  if(k !== 'vista') ui.avista = '';
  render();
});
function assocToggleMany(list, on){ return assocApply(list.map(x => ({p: x.p, c: x.c, on}))); }
document.addEventListener('click', e => {
  const b = e.target.closest('[data-aact]'); if(!b) return;
  const a = b.dataset.aact, ds = b.dataset, f = ui.af;
  if(a === 'det'){ ui.adet = {k: ds.k, id: ds.id}; if(ui.view !== 'assoc'){ return; } assocRefresh(); const d = $('#abody .card:last-child'); if(d) d.scrollIntoView({block: 'nearest'}); return; }
  if(a === 'detx'){ ui.adet = null; assocRefresh(); return; }
  if(a === 'reset'){ ui.af = {tp: '', tc: '', mod: '', hide: false, ver: false, regola: {p: '', op: 'has', v: ''}}; ui.avista = ''; render(); return; }
  if(a === 'undo'){ if(ui.undo){ assocRestore(ui.undo.snap); logAct('↩️', 'Annullata: ' + ui.undo.txt, '', 'anagrafiche'); ui.undo = null; commit(); render(); toast('Associazioni ripristinate'); } return; }
  if(a === 'row' || a === 'col'){
    const {pr, cl} = assocFilter(), pairs = a === 'row' ? cl.map(c => ({p: ds.p, c: c.id})) : pr.map(p => ({p: p.id, c: ds.c}));
    const all = pairs.length && pairs.every(x => getAssoc(x.p, x.c));
    if(assocToggleMany(pairs, !all)) render(); return;
  }
  if(a === 'copy' || a === 'modall'){
    const dest = $('#bkdest').value; if(!dest){ toast('Scegli il cliente destinazione'); return; }
    let pairs = [];
    if(a === 'copy'){ const from = $('#bkfrom').value; if(!from){ toast('Scegli il cliente da cui copiare'); return; } if(from === dest){ toast('Origine e destinazione coincidono'); return; } pairs = state.assoc.filter(x => x.c === from).map(x => ({p: x.p, c: dest})); }
    else { const m = $('#bkmod').value; if(!m){ toast('Scegli il modulo'); return; } pairs = state.prodotti.filter(p => (p.padreId || 'nd') === m).map(p => ({p: p.id, c: dest})); }
    const n = pairs.filter(x => !getAssoc(x.p, x.c)).length;
    if(!n){ toast('Nessuna nuova associazione da aggiungere'); return; }
    if(assocToggleMany(pairs, true)){ render(); toast(n + ' associazioni aggiunte a «' + nm('clienti', dest) + '»'); } return;
  }
  if(a === 'vsave'){
    const nome = (prompt('Nome della vista:', (state.assocViste.find(v => v.id === ui.avista) || {}).nome || '') || '').trim(); if(!nome) return;
    let v = state.assocViste.find(x => ukey(x.nome) === ukey(nome));
    if(v){ if(!confirm('Esiste già una vista «' + v.nome + '»: sostituirla?')) return; v.f = JSON.parse(JSON.stringify(f)); } else { v = {id: uid(), nome, f: JSON.parse(JSON.stringify(f))}; state.assocViste.push(v); }
    ui.avista = v.id; commit(); render(); toast('Vista salvata'); return;
  }
  if(a === 'vdel'){ const v = state.assocViste.find(x => x.id === ui.avista); if(!v || !confirm('Eliminare la vista «' + v.nome + '»?')) return; state.assocViste = state.assocViste.filter(x => x.id !== v.id); ui.avista = ''; commit(); render(); return; }
  if(a === 'xlsx') assocXlsx(); if(a === 'csv') assocCsv(); if(a === 'pdf') assocPrint();
});
document.addEventListener('mouseover', e => {   // evidenzia riga e colonna sotto il mouse
  const td = e.target.closest && e.target.closest('table.matrix.hov td, table.matrix.hov th'); const tb = td && td.closest('table');
  document.querySelectorAll('table.matrix.hov .hl').forEach(x => x.classList.remove('hl'));
  if(!td || !tb) return; const tr = td.parentElement, i = [...tr.children].indexOf(td);
  if(i > 0) tr.querySelectorAll('td,th').forEach(x => x.classList.add('hl'));
  if(i > 0) tb.querySelectorAll('tr').forEach(r => { const c = r.children[i]; if(c) c.classList.add('hl'); });
});

/* ---- Esportazioni: dati comuni ---- */
function assocExportData(){
  const {pr, cl} = assocFilter(), cell = (p, c) => { const a = getAssoc(p.id, c.id); return a ? (verNome(a) || '✓') : ''; };
  const pairs = []; pr.forEach(p => cl.forEach(c => { const a = getAssoc(p.id, c.id); if(a) pairs.push({p, c, a}); }));
  return {pr, cl, cell, pairs, modNome: p => (p.padreId && p.padreId !== 'nd') ? padreNm(p) : '', totP: p => cl.filter(c => getAssoc(p.id, c.id)).length, totC: c => pr.filter(p => getAssoc(p.id, c.id)).length};
}
function assocFiltriTxt(){
  const f = ui.af, r = f.regola, o = [], prod = state.prodotti.find(x => x.id === r.p);
  if(f.tp) o.push('prodotto contiene «' + f.tp + '»'); if(f.tc) o.push('cliente contiene «' + f.tc + '»');
  if(f.mod) o.push('modulo «' + nm('anaProd', f.mod) + '»'); if(f.hide) o.push('senza associazioni nascoste');
  if(prod){ const vv = prod.versioni.find(x => x.id === r.v); o.push('regola: «' + prod.nome + '» ' + AOPS.find(x => x[0] === r.op)[1] + (aopVer(r.op) ? ' «' + (vv ? vv.nome : '…') + '»' : '')); }
  return o.join(' · ') || 'nessun filtro';
}
function downloadBlob(blob, name){ const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1500); }
const stamp = () => new Date().toISOString().slice(0, 10);
function assocCsv(){
  const D = assocExportData(), q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const rows = [['Prodotto', 'Modulo', 'Cliente', 'Versione installata', 'CAM', 'Note di configurazione', 'Segnalazioni']].concat(D.pairs.map(x => [x.p.nome, D.modNome(x.p), x.c.nome, verNome(x.a), x.a.cam ? 'Sì' : 'No', x.a.note, assocWarn(x.a).join(' · ')]));
  downloadBlob(new Blob(['﻿' + rows.map(r => r.map(q).join(';')).join('\r\n')], {type: 'text/csv;charset=utf-8'}), 'prodotti-clienti-' + stamp() + '.csv');
}
function assocPrint(){
  const D = assocExportData(), x = esc;
  const html = `<!doctype html><html lang="it"><head><meta charset="utf-8"><title>Prodotti ↔ Clienti</title><style>@page{size:A4 landscape;margin:10mm}body{font:11px/1.35 Arial,sans-serif;color:#111}h1{font-size:16px;margin:0 0 2px}p{margin:2px 0 8px;color:#555}table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:3px 4px;text-align:center}th{background:#e8ecf4}td:first-child,th:first-child{text-align:left}tr{page-break-inside:avoid}.tot{background:#f0f0f0;font-weight:bold}.w{background:#fff0c2}</style></head><body>
  <h1>Prodotti ↔ Clienti</h1><p>Repository Personale v${x(CHANGELOG[0].v)} · ${x(new Date().toLocaleDateString('it-IT'))} · ${D.pr.length} prodotti × ${D.cl.length} clienti · ${D.pairs.length} associazioni · filtri: ${x(assocFiltriTxt())}</p>
  <table><thead><tr><th>Prodotto</th>${D.cl.map(c => `<th>${x(c.nome)}</th>`).join('')}<th>Tot. clienti</th></tr></thead><tbody>
  ${D.pr.map(p => `<tr><td>${x(modLbl(p.id))}</td>${D.cl.map(c => { const a = getAssoc(p.id, c.id); return `<td ${a && assocWarn(a).length ? 'class="w"' : ''}>${x(D.cell(p, c))}</td>`; }).join('')}<td class="tot">${D.totP(p)}</td></tr>`).join('')}
  <tr class="tot"><td>Tot. prodotti</td>${D.cl.map(c => `<td>${D.totC(c)}</td>`).join('')}<td>${D.pairs.length}</td></tr></tbody></table>
  <p style="margin-top:8px">✓ = associato senza versione indicata · cella gialla = segnalazione (phase out, versione mancante o obsoleta).</p></body></html>`;
  const fr = document.createElement('iframe'); fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; document.body.appendChild(fr);
  const d = fr.contentWindow.document; d.open(); d.write(html); d.close();
  setTimeout(() => { try{ fr.contentWindow.focus(); fr.contentWindow.print(); }catch(err){ toast('Stampa non disponibile'); } setTimeout(() => fr.remove(), 3000); }, 300);
}

/* ---- Esportazione Excel (.xlsx scritto direttamente: nessuna libreria) ---- */
const CRC_T = (() => { const t = new Uint32Array(256); for(let n = 0; n < 256; n++){ let c = n; for(let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = u => { let c = 0xFFFFFFFF; for(let i = 0; i < u.length; i++) c = CRC_T[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zipStore(files, mime){
  const enc = new TextEncoder(), parts = [], cd = []; let off = 0;
  files.forEach(f => {
    const nmb = enc.encode(f.name), data = enc.encode(f.text), crc = crc32(data), sz = data.length;
    const lh = new DataView(new ArrayBuffer(30)); lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(12, 0x21, true); lh.setUint32(14, crc, true); lh.setUint32(18, sz, true); lh.setUint32(22, sz, true); lh.setUint16(26, nmb.length, true);
    parts.push(new Uint8Array(lh.buffer), nmb, data);
    const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(14, 0x21, true); ch.setUint32(16, crc, true); ch.setUint32(20, sz, true); ch.setUint32(24, sz, true); ch.setUint16(28, nmb.length, true); ch.setUint32(42, off, true);
    cd.push(new Uint8Array(ch.buffer), nmb); off += 30 + nmb.length + sz;
  });
  const cdSize = cd.reduce((n, x) => n + x.length, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cdSize, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...cd, new Uint8Array(end.buffer)], {type: mime});
}
const xe = v => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const colL = i => { let s = '', n = i + 1; while(n > 0){ const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
// stili: 0 normale · 1 intestazione · 2 grassetto (totali) · 3 centrato · 4 testo a capo
function sheetXml(sh){
  const rows = sh.rows.map((r, ri) => `<row r="${ri + 1}">${r.map((c, ci) => {
    if(c == null || c === '') return ''; const o = typeof c === 'object' ? c : {v: c}, ref = colL(ci) + (ri + 1), st = o.s ? ` s="${o.s}"` : '';
    return typeof o.v === 'number' ? `<c r="${ref}"${st}><v>${o.v}</v></c>` : `<c r="${ref}"${st} t="inlineStr"><is><t xml:space="preserve">${xe(o.v)}</t></is></c>`; }).join('')}</row>`).join('');
  const dv = (sh.valid || []).length ? `<dataValidations count="${sh.valid.length}">${sh.valid.map(x => `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="Valore non valido" error="Scegli un valore dall'elenco" sqref="${x.sqref}"><formula1>${xe('"' + x.list.join(',') + '"')}</formula1></dataValidation>`).join('')}</dataValidations>` : '';
  const fz = sh.freeze ? `<pane ${sh.freeze[1] ? `xSplit="${sh.freeze[1]}" ` : ''}ySplit="${sh.freeze[0]}" topLeftCell="${colL(sh.freeze[1])}${sh.freeze[0] + 1}" activePane="${sh.freeze[1] ? 'bottomRight' : 'bottomLeft'}" state="frozen"/>` : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0">${fz}</sheetView></sheetViews><cols>${(sh.widths || []).map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"${(sh.hide || []).includes(i) ? ' hidden="1"' : ''}/>`).join('')}</cols><sheetData>${rows}</sheetData>${dv}</worksheet>`;
}
function xlsxBlob(sheets){
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', used = new Set();
  const names = sheets.map(s => { let n = s.name.replace(/[\[\]:*?\/\\]/g, ' ').slice(0, 31).trim() || 'Foglio', k = 2; while(used.has(n.toLowerCase())) n = n.slice(0, 28) + ' ' + k++; used.add(n.toLowerCase()); return n; });
  const files = [
    {name: '[Content_Types].xml', text: H + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '</Types>'},
    {name: '_rels/.rels', text: H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'},
    {name: 'xl/workbook.xml', text: H + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + names.map((n, i) => `<sheet name="${xe(n)}" sheetId="${i + 1}"${sheets[i].hidden ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>'},
    {name: 'xl/_rels/workbook.xml.rels', text: H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') + `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`},
    {name: 'xl/styles.xml', text: H + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDCE6F8"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFB0B7C3"/></left><right style="thin"><color rgb="FFB0B7C3"/></right><top style="thin"><color rgb="FFB0B7C3"/></top><bottom style="thin"><color rgb="FFB0B7C3"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'},
  ].concat(sheets.map((s, i) => ({name: `xl/worksheets/sheet${i + 1}.xml`, text: sheetXml(s)})));
  return zipStore(files, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}
function assocXlsx(){
  const D = assocExportData(), h = v => ({v, s: 1}), b = v => ({v, s: 2}), c3 = v => ({v, s: 3});
  const mat = [[h('Prodotto'), h('Modulo')].concat(D.cl.map(c => h(c.nome)), [h('Totale clienti')])]
    .concat(D.pr.map(p => [p.nome, D.modNome(p)].concat(D.cl.map(c => c3(D.cell(p, c))), [b(D.totP(p))])))
    .concat([[b('Totale prodotti'), ''].concat(D.cl.map(c => b(D.totC(c))), [b(D.pairs.length)])]);
  const ass = [['Prodotto', 'Modulo', 'Cliente', 'Versione installata', 'CAM', 'Note di configurazione', 'Segnalazioni'].map(h)].concat(D.pairs.map(x => [x.p.nome, D.modNome(x.p), x.c.nome, verNome(x.a), x.a.cam ? 'Sì' : 'No', {v: x.a.note, s: 4}, assocWarn(x.a).join(' · ')]));
  const perC = [['Cliente', 'N. prodotti', 'Prodotti (versione installata)'].map(h)].concat(D.cl.map(c => { const l = D.pairs.filter(x => x.c.id === c.id); return [c.nome, l.length, {v: l.map(x => x.p.nome + (verNome(x.a) ? ' (' + verNome(x.a) + ')' : '')).join('; '), s: 4}]; }));
  const perP = [['Prodotto', 'Modulo', 'N. clienti', 'Clienti (versione installata)'].map(h)].concat(D.pr.map(p => { const l = D.pairs.filter(x => x.p.id === p.id); return [p.nome, D.modNome(p), l.length, {v: l.map(x => x.c.nome + (verNome(x.a) ? ' (' + verNome(x.a) + ')' : '')).join('; '), s: 4}]; }));
  const info = [[b('Prodotti ↔ Clienti')], ['Repository Personale v' + CHANGELOG[0].v + ' · ' + new Date().toLocaleDateString('it-IT')], ['Filtri applicati: ' + assocFiltriTxt()], ['Nella matrice: versione installata, oppure ✓ se associato senza versione indicata.']];
  const blob = xlsxBlob([
    {name: 'Matrice', rows: mat, widths: [34, 20].concat(D.cl.map(() => 16), [14]), freeze: [1, 2]},
    {name: 'Associazioni', rows: ass, widths: [34, 20, 28, 20, 8, 50, 40], freeze: [1, 0]},
    {name: 'Per cliente', rows: perC, widths: [30, 12, 100], freeze: [1, 0]},
    {name: 'Per prodotto', rows: perP, widths: [34, 20, 12, 100], freeze: [1, 0]},
    {name: 'Info', rows: info, widths: [100]}]);
  downloadBlob(blob, 'prodotti-clienti-' + stamp() + '.xlsx'); toast('File Excel generato');
}

