'use strict';
/* ================= v1.16: test funzionali e aggiornamenti ================= */
const TF_TIPI = ['Post aggiornamento', 'Post implementazione'];
const TF_ES = [['', 'Da eseguire'], ['ok', 'Superato'], ['pa', 'Parzialmente superato'], ['ko', 'Non superato'], ['na', 'Non applicabile']];
const tfEsLbl = k => (TF_ES.find(x => x[0] === (k || '')) || TF_ES[0])[1];
const tfD = d => d ? String(d).split('-').reverse().join('/') : '';
function tfVoce(v){ return Object.assign({id: uid(), area: '', descrizione: '', atteso: '', esito: '', note: ''}, v || {}); }
function tfRepBase(){ return {id: uid(), titolo: '', tipo: 'Post aggiornamento', data: new Date().toISOString().slice(0, 10), clienteId: '', prodottoId: '', versionePrecId: '', versioneId: '', ambiente: '', esecutore: '', impianto: '', tplId: '', tplNome: '', voci: [], conclusioni: '', note: '', creata: Date.now(), aggiornata: Date.now()}; }
function tfTplBase(){ return {id: uid(), nome: '', descrizione: '', tipo: '', prodottoId: '', voci: [], creata: Date.now(), aggiornata: Date.now()}; }
function tfNormalize(s){
  ['testRep', 'testTpl'].forEach(k => { if(!Array.isArray(s[k])) s[k] = []; });
  s.testRep = s.testRep.filter(r => r && typeof r === 'object').map(r => Object.assign(tfRepBase(), r, {voci: (Array.isArray(r.voci) ? r.voci : []).map(v => tfVoce(v))}));
  s.testTpl = s.testTpl.filter(r => r && typeof r === 'object').map(r => Object.assign(tfTplBase(), r, {voci: (Array.isArray(r.voci) ? r.voci : []).map(v => tfVoce(v))}));
}
function tfUse(k, id){
  if(k === 'clienti') return state.testRep.filter(r => r.clienteId === id).length;
  if(k === 'prodotti') return state.testRep.filter(r => r.prodottoId === id).length + state.testTpl.filter(r => r.prodottoId === id).length;
  return 0;
}
function tfStat(r){
  const n = {ok: 0, pa: 0, ko: 0, na: 0, da: 0}; r.voci.forEach(v => { n[v.esito in n ? (v.esito || 'da') : 'da']++; });
  const tot = r.voci.length, esito = !tot ? 'Nessun test' : n.ko ? 'Non superato' : n.da ? 'In corso' : n.pa ? 'Parzialmente superato' : 'Superato';
  return {n, tot, esito, cls: esito === 'Superato' ? 'bd-ok' : esito === 'In corso' || esito === 'Parzialmente superato' ? 'bd-w' : esito === 'Non superato' ? 'bd-e' : ''};
}
const tfSumHtml = r => { const S = tfStat(r); return `<span class="badge ${S.cls}">${esc(S.esito)}</span> <span class="muted">${S.n.ok} superati · ${S.n.pa} parziali · ${S.n.ko} non superati · ${S.n.na} n/a · ${S.n.da} da eseguire</span>`; };
/* fotografia dell'impianto: prodotto in verifica, altri prodotti e middleware installati presso il cliente */
function tfImpianto(cid, pid){
  if(!cid) return '';
  const L = [], as = state.assoc.filter(a => a.c === cid), vn = a => verNm(OW.prod, a.p, a.versioneId);
  const main = as.find(a => a.p === pid);
  if(main) L.push('Prodotto in verifica: ' + modLbl(pid) + (vn(main) ? ' · versione installata ' + vn(main) : ' · versione installata non indicata') + ' · CAM ' + (main.cam ? 'attivo' : 'non attivo') + (main.note ? '\nNote di configurazione: ' + main.note : ''));
  const altri = as.filter(a => a.p !== pid).map(a => modLbl(a.p) + (vn(a) ? ' ' + vn(a) : ''));
  if(altri.length) L.push('Altri prodotti installati: ' + altri.join('; '));
  const mw = state.assocMw.filter(a => a.c === cid).map(a => nm('middleware', a.p) + (verNm(OW.mw, a.p, a.versioneId) ? ' ' + verNm(OW.mw, a.p, a.versioneId) : '') + (a.host ? ' (' + a.host + ')' : ''));
  if(mw.length) L.push('Middleware: ' + mw.join('; '));
  return L.join('\n');
}
function tfHead(r, all){
  const pr = r.prodottoId ? modLbl(r.prodottoId) : '';
  return [['Tipo di rapporto', r.tipo], ['Data', tfD(r.data)], ['Cliente', r.clienteId ? nm('clienti', r.clienteId) : ''], ['Modulo › Prodotto', pr],
    ['Versione precedente', verNm(OW.prod, r.prodottoId, r.versionePrecId)], ['Versione di interesse', verNm(OW.prod, r.prodottoId, r.versioneId)],
    ['Ambiente', r.ambiente], ['Eseguito da', r.esecutore], ['Template', r.tplNome]].filter(x => all || x[1]);
}

/* ---- elenco ---- */
function tfFiltered(){
  const f = ui.tff, t = (f.text || '').trim().toLowerCase();
  return state.testRep.filter(r => {
    if(f.cliente && r.clienteId !== f.cliente) return false;
    if(f.prodotto && r.prodottoId !== f.prodotto) return false;
    if(f.tipo && r.tipo !== f.tipo) return false;
    if(f.esito && tfStat(r).esito !== f.esito) return false;
    if(t){ const hay = [r.titolo, r.ambiente, r.esecutore, r.impianto, r.conclusioni, r.note, r.clienteId ? nm('clienti', r.clienteId) : '', modLbl(r.prodottoId), r.voci.map(v => v.area + ' ' + v.descrizione + ' ' + v.note).join(' ')].join(' ').toLowerCase(); if(!hay.includes(t)) return false; }
    return true;
  }).sort((a, b) => (b.data || '').localeCompare(a.data || '') || b.creata - a.creata);
}
const tfLnk = (k, id, txt) => `<span class="tf-lnk" role="button" tabindex="0" data-act="tfopen" data-k="${k}" data-id="${id}">${esc(txt || '(senza titolo)')}</span>`;
function tfListHtml(){
  if((ui.tfTab || 'rep') === 'tpl'){
    const L = [...state.testTpl].sort((a, b) => a.nome.toLowerCase().localeCompare(b.nome.toLowerCase()));
    return `<table><thead><tr><th>Nome</th><th>Tipo</th><th>Prodotto</th><th>Test</th><th></th></tr></thead><tbody>${L.map(t => `<tr><td>${tfLnk('tpl', t.id, t.nome)}${t.descrizione ? `<div class="muted">${esc(t.descrizione)}</div>` : ''}</td><td>${esc(t.tipo) || '<span class="muted">qualsiasi</span>'}</td><td>${t.prodottoId ? esc(modLbl(t.prodottoId)) : '<span class="muted">qualsiasi</span>'}</td><td>${t.voci.length}</td><td style="white-space:nowrap"><button class="sm" data-act="tfdup" data-k="tpl" data-id="${t.id}">Duplica</button> <button class="sm dng" data-act="tfdel" data-k="tpl" data-id="${t.id}">Elimina</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">Nessun template. Creane uno, oppure salvane uno da un rapporto con «Salva come template».</td></tr>'}</tbody></table>`;
  }
  const L = tfFiltered();
  return `<table><thead><tr><th>Data</th><th>Rapporto</th><th>Cliente</th><th>Prodotto</th><th>Versione</th><th>Tipo</th><th>Esito</th><th></th></tr></thead><tbody>${L.map(r => `<tr><td style="white-space:nowrap">${esc(tfD(r.data))}</td><td>${tfLnk('rep', r.id, r.titolo)}</td><td>${esc(r.clienteId ? nm('clienti', r.clienteId) : '')}</td><td>${esc(modLbl(r.prodottoId))}</td><td>${esc(verNm(OW.prod, r.prodottoId, r.versioneId))}</td><td>${esc(r.tipo)}</td><td>${tfSumHtml(r)}</td><td style="white-space:nowrap"><button class="sm" data-act="tfxls" data-id="${r.id}">Excel</button> <button class="sm" data-act="tfpdf" data-id="${r.id}">PDF</button> <button class="sm" data-act="tfdup" data-k="rep" data-id="${r.id}">Duplica</button> <button class="sm dng" data-act="tfdel" data-k="rep" data-id="${r.id}">Elimina</button></td></tr>`).join('') || `<tr><td colspan="8" class="muted">${state.testRep.length ? 'Nessun rapporto con questi filtri.' : 'Nessun rapporto. Premi «＋ Nuovo rapporto».'}</td></tr>`}</tbody></table>`;
}
function viewTf(){
  ui.tff = ui.tff || {text: '', cliente: '', prodotto: '', tipo: '', esito: ''};
  const tab = ui.tfTab || 'rep', f = ui.tff, O = (v, l, s) => `<option value="${esc(v)}" ${s ? 'selected' : ''}>${esc(l)}</option>`;
  const cl = [...state.clienti].sort((a, b) => a.nome.localeCompare(b.nome)), pr = [...state.prodotti].sort((a, b) => modLbl(a.id).localeCompare(modLbl(b.id)));
  return `<h2>🧪 Test funzionali e aggiornamenti</h2>
  <p class="muted">Rapporti dei test funzionali eseguiti dopo un aggiornamento o un'implementazione. Cliente, prodotto, versione e impianto si precompilano dalle associazioni; i test si possono caricare da un template. Esportazione in Excel o in PDF (stampa → «Salva come PDF»).</p>
  <div class="row" style="margin:0 0 12px"><button class="${tab === 'rep' ? 'pri' : ''}" data-act="tftab" data-k="rep">Rapporti (${state.testRep.length})</button><button class="${tab === 'tpl' ? 'pri' : ''}" data-act="tftab" data-k="tpl">Template (${state.testTpl.length})</button><span class="sp" style="flex:1"></span>
    ${tab === 'rep' ? `<button data-act="tfxlsall">⬇ Elenco in Excel</button><button data-act="tfxlimp">⬆ Importa da Excel</button><button class="pri" data-act="tfnew" data-k="rep">＋ Nuovo rapporto</button>` : `<button class="pri" data-act="tfnew" data-k="tpl">＋ Nuovo template</button>`}</div>
  ${tab === 'rep' ? `<div class="row"><input data-tff="text" placeholder="Cerca in titolo, cliente, test, note…" value="${esc(f.text)}">
    <select data-tff="cliente"><option value="">Tutti i clienti</option>${cl.map(c => O(c.id, c.nome, f.cliente === c.id)).join('')}</select>
    <select data-tff="prodotto"><option value="">Tutti i prodotti</option>${pr.map(p => O(p.id, modLbl(p.id), f.prodotto === p.id)).join('')}</select>
    <select data-tff="tipo"><option value="">Tutti i tipi</option>${TF_TIPI.map(t => O(t, t, f.tipo === t)).join('')}</select>
    <select data-tff="esito"><option value="">Tutti gli esiti</option>${['Superato', 'Parzialmente superato', 'In corso', 'Non superato', 'Nessun test'].map(t => O(t, t, f.esito === t)).join('')}</select></div>` : ''}
  <div id="tflist">${tfListHtml()}</div>`;
}

/* ---- scheda rapporto / template ---- */
function tfNew(kind){
  const o = kind === 'rep' ? tfRepBase() : tfTplBase();
  if(kind === 'rep') o.esecutore = actorName();
  tfOpen(kind, o, true);
}
function tfOpen(kind, o, isNew){ ui.tdraft = {kind, o, isNew, snap: JSON.stringify(o), autoImp: ''}; ui.view = 'tfdetail'; render(); window.scrollTo(0, 0); }
function syncT(){
  const f = $('#tfform'); if(!f || !ui.tdraft) return; const d = ui.tdraft, o = d.o, el = f.elements;
  (d.kind === 'rep' ? ['titolo', 'tipo', 'data', 'clienteId', 'prodottoId', 'versionePrecId', 'versioneId', 'ambiente', 'esecutore', 'impianto', 'conclusioni', 'note'] : ['nome', 'descrizione', 'tipo', 'prodottoId']).forEach(n => { if(el[n]) o[n] = el[n].value; });
  o.voci.forEach((v, i) => { ['area', 'descrizione', 'atteso', 'esito', 'note'].forEach(k => { const e = el['v' + i + '_' + k]; if(e) v[k] = e.value; }); });
}
function tfDirty(){ syncT(); const d = ui.tdraft; return !!d && JSON.stringify(d.o) !== d.snap; }
const tfLeave = () => !tfDirty() || confirm('Uscire senza salvare le modifiche?');
const tfRerender = () => { const y = window.scrollY; render(); window.scrollTo(0, y); };
const tfCur = () => { syncT(); return ui.tdraft && ui.tdraft.kind === 'rep' ? ui.tdraft.o : null; };
/* precompilazione da cliente + prodotto: versione installata e fotografia dell'impianto */
function tfPrefill(){
  syncT(); const d = ui.tdraft; if(!d || d.kind !== 'rep') return; const o = d.o;
  const as = state.assoc.filter(a => a.c === o.clienteId);
  if(!o.prodottoId && as.length === 1) o.prodottoId = as[0].p;
  const prod = state.prodotti.find(p => p.id === o.prodottoId), vids = prod ? prod.versioni.map(v => v.id) : [];
  if(!vids.includes(o.versioneId)) o.versioneId = '';
  if(!vids.includes(o.versionePrecId)) o.versionePrecId = '';
  const a = as.find(x => x.p === o.prodottoId);
  if(a && !o.versioneId && vids.includes(a.versioneId)) o.versioneId = a.versioneId;
  const imp = tfImpianto(o.clienteId, o.prodottoId);
  if(!o.impianto.trim() || o.impianto === d.autoImp) o.impianto = imp;
  d.autoImp = imp; tfRerender();
}
function viewTfDetail(){
  const d = ui.tdraft; if(!d){ ui.view = 'tf'; return viewTf(); }
  const o = d.o, rep = d.kind === 'rep', O = (v, l, s) => `<option value="${esc(v)}" ${s ? 'selected' : ''}>${esc(l)}</option>`;
  const prod = state.prodotti.find(p => p.id === o.prodottoId), vers = prod ? prod.versioni : [];
  const instP = state.assoc.filter(a => a.c === o.clienteId).map(a => a.p);
  const pAll = [...state.prodotti].sort((a, b) => modLbl(a.id).localeCompare(modLbl(b.id))), pOpt = p => O(p.id, modLbl(p.id), p.id === o.prodottoId);
  const prodSel = `<option value="">${rep ? '— seleziona —' : '— qualsiasi prodotto —'}</option>` + ((rep && instP.length) ? `<optgroup label="Installati presso il cliente">${pAll.filter(p => instP.includes(p.id)).map(pOpt).join('')}</optgroup><optgroup label="Altri prodotti">${pAll.filter(p => !instP.includes(p.id)).map(pOpt).join('')}</optgroup>` : pAll.map(pOpt).join(''));
  const verSel = sel => `<option value="">— nessuna —</option>` + vers.map(v => O(v.id, v.nome, v.id === sel)).join('');
  const fld = (lbl, inner) => `<div class="fld"><label>${lbl}</label>${inner}</div>`;
  const areas = [...new Set(state.testTpl.concat(state.testRep).flatMap(x => x.voci.map(v => v.area)).concat(o.voci.map(v => v.area)).filter(Boolean))].sort();
  const vrow = (v, i) => `<tr><td>${i + 1}</td><td><input name="v${i}_area" list="tfareas" value="${esc(v.area)}"></td><td><textarea name="v${i}_descrizione" rows="2">${esc(v.descrizione)}</textarea></td><td><textarea name="v${i}_atteso" rows="2">${esc(v.atteso)}</textarea></td>${rep ? `<td><select name="v${i}_esito" data-es="${esc(v.esito)}">${TF_ES.map(e => O(e[0], e[1], e[0] === (v.esito || ''))).join('')}</select></td><td><textarea name="v${i}_note" rows="2">${esc(v.note)}</textarea></td>` : ''}<td style="white-space:nowrap"><button type="button" class="sm" data-act="tfmv" data-i="${i}" data-d="-1" title="Sposta su">↑</button><button type="button" class="sm" data-act="tfmv" data-i="${i}" data-d="1" title="Sposta giù">↓</button><button type="button" class="sm dng" data-act="tfdelv" data-i="${i}" title="Rimuovi">✕</button></td></tr>`;
  const tplMatch = t => (!t.prodottoId || t.prodottoId === o.prodottoId) && (!t.tipo || t.tipo === o.tipo);
  const tpls = [...state.testTpl].sort((a, b) => a.nome.localeCompare(b.nome));
  const tplBox = rep ? `<div class="card"><div class="row" style="margin:0"><select name="tplSel"><option value="">Carica i test da un template…</option>${tpls.some(tplMatch) ? `<optgroup label="Adatti a questo prodotto e tipo">${tpls.filter(tplMatch).map(t => O(t.id, t.nome + ' (' + t.voci.length + ' test)', false)).join('')}</optgroup>` : ''}${tpls.some(t => !tplMatch(t)) ? `<optgroup label="Altri template">${tpls.filter(t => !tplMatch(t)).map(t => O(t.id, t.nome + ' (' + t.voci.length + ' test)', false)).join('')}</optgroup>` : ''}</select><button type="button" data-act="tfapply">Applica template</button></div>${o.tplNome ? `<div class="muted" style="margin-top:6px">Ultimo template applicato: ${esc(o.tplNome)}</div>` : ''}</div>` : '';
  return `<h2>${rep ? '🧪 Rapporto di test funzionali' : '🗂️ Template di test'}${d.isNew ? ' <span class="badge">nuovo</span>' : ''}</h2>
  ${d.imp ? tfImpCard(d.imp) : ''}
  <form id="tfform" onsubmit="return false">
  <div class="card"><div class="tf-g">${rep ? `
    ${fld('Titolo <span class="muted" style="font-weight:400">(se vuoto: automatico)</span>', `<input name="titolo" value="${esc(o.titolo)}">`)}
    ${fld('Tipo di rapporto', `<select name="tipo">${TF_TIPI.map(t => O(t, t, o.tipo === t)).join('')}</select>`)}
    ${fld('Data', `<input type="date" name="data" value="${esc(o.data)}">`)}
    ${fld('Cliente *', `<select name="clienteId" data-tf="cliente"><option value="">— seleziona —</option>${[...state.clienti].sort((a, b) => a.nome.localeCompare(b.nome)).map(c => O(c.id, c.nome, c.id === o.clienteId)).join('')}</select>`)}
    ${fld('Modulo › Prodotto *', `<select name="prodottoId" data-tf="prodotto">${prodSel}</select>`)}
    ${fld('Versione precedente', `<select name="versionePrecId">${verSel(o.versionePrecId)}</select>`)}
    ${fld('Versione di interesse', `<select name="versioneId">${verSel(o.versioneId)}</select>`)}
    ${fld('Ambiente', `<input name="ambiente" value="${esc(o.ambiente)}" placeholder="es. collaudo, produzione">`)}
    ${fld('Eseguito da', `<input name="esecutore" value="${esc(o.esecutore)}">`)}` : `
    ${fld('Nome del template *', `<input name="nome" value="${esc(o.nome)}">`)}
    ${fld('Tipo di rapporto', `<select name="tipo"><option value="">— qualsiasi —</option>${TF_TIPI.map(t => O(t, t, o.tipo === t)).join('')}</select>`)}
    ${fld('Prodotto', `<select name="prodottoId">${prodSel}</select>`)}
    ${fld('Descrizione', `<input name="descrizione" value="${esc(o.descrizione)}">`)}`}</div></div>
  ${rep ? `<h3>Impianto del cliente <button type="button" class="sm" data-act="tfimp">Ricarica dall'impianto</button></h3><div class="card"><textarea name="impianto" rows="5" spellcheck="false">${esc(o.impianto)}</textarea><div class="muted" style="margin-top:6px">Precompilato con prodotti e middleware associati al cliente; si può modificare. Resta fotografato nel rapporto anche se l'impianto cambia in seguito.</div></div>` : ''}
  ${tplBox}
  <h3>Test ${rep ? `<span id="tfsum" class="tf-sum">${tfSumHtml(o)}</span>` : `<span class="badge">${o.voci.length}</span>`}</h3>
  <datalist id="tfareas">${areas.map(a => `<option value="${esc(a)}">`).join('')}</datalist>
  <div class="card" style="overflow:auto"><table class="tf-t"><colgroup><col style="width:34px"><col style="width:${rep ? 15 : 18}%"><col style="width:${rep ? 26 : 44}%"><col style="width:${rep ? 19 : 32}%">${rep ? '<col style="width:150px"><col style="width:20%">' : ''}<col style="width:112px"></colgroup>
    <thead><tr><th>#</th><th>Area</th><th>Test / verifica</th><th>Risultato atteso</th>${rep ? '<th>Esito</th><th>Note</th>' : ''}<th></th></tr></thead><tbody>
    ${o.voci.map(vrow).join('') || `<tr><td colspan="${rep ? 7 : 5}" class="muted">Nessun test: aggiungine uno${rep ? ' o carica un template' : ''}.</td></tr>`}</tbody></table>
    <div style="margin-top:8px"><button type="button" data-act="tfaddv">＋ Aggiungi test</button></div></div>
  ${rep ? `<div class="card"><div class="fld"><label>Conclusioni</label><textarea name="conclusioni" rows="3">${esc(o.conclusioni)}</textarea></div><div class="fld" style="margin-top:10px"><label>Note</label><textarea name="note" rows="3">${esc(o.note)}</textarea></div></div>` : ''}
  <div class="bar"><button type="button" class="pri" data-act="tfsave">Salva</button>${rep ? `<button type="button" data-act="tfxls">⬇ Excel</button><button type="button" data-act="tfpdf">🖨 PDF</button><button type="button" data-act="tfxlimp">⬆ Importa da Excel</button><button type="button" data-act="tfmktpl">Salva come template</button>` : ''}<span class="sp"></span>${d.isNew ? '' : `<button type="button" class="dng" data-act="tfdeld">Elimina</button>`}<button type="button" data-act="tfback">← Elenco</button></div>
  </form>`;
}
function tfSave(){
  syncT(); const d = ui.tdraft; if(!d) return false; const o = d.o;
  if(d.kind === 'rep'){
    if(!o.clienteId || !o.prodottoId){ toast('Cliente e prodotto sono obbligatori'); return false; }
    if(!o.titolo.trim()) o.titolo = [o.tipo, nm('clienti', o.clienteId), modLbl(o.prodottoId).replace(' (phase out)', ''), verNm(OW.prod, o.prodottoId, o.versioneId)].filter(Boolean).join(' · ');
  } else if(!o.nome.trim()){ toast('Il nome del template è obbligatorio'); return false; }
  o.aggiornata = Date.now();
  const L = d.kind === 'rep' ? state.testRep : state.testTpl, i = L.findIndex(x => x.id === o.id), cp = JSON.parse(JSON.stringify(o));
  if(i >= 0) L[i] = cp; else L.push(cp);
  logAct(d.kind === 'rep' ? '🧪' : '🗂️', 'Test funzionali: ' + (d.kind === 'rep' ? (d.isNew ? 'nuovo rapporto «' : 'modificato rapporto «') + o.titolo : (d.isNew ? 'nuovo template «' : 'modificato template «') + o.nome) + '»', '', 'repo', o.id);
  d.isNew = false; d.imp = null; d.snap = JSON.stringify(o); commit(); toast('Salvato'); tfRerender(); return true;
}
function tfRemove(kind, id){
  const L = kind === 'rep' ? state.testRep : state.testTpl, o = L.find(x => x.id === id); if(!o || !confirm('Eliminare «' + (o.titolo || o.nome) + '»?')) return false;
  logAct('🗑️', 'Test funzionali: eliminato ' + (kind === 'rep' ? 'rapporto «' + o.titolo : 'template «' + o.nome) + '»', '', 'repo');
  L.splice(L.indexOf(o), 1); commit(); return true;
}
function tfAct(a, ds){
  const d = ui.tdraft;
  switch(a){
    case 'tftab': ui.tfTab = ds.k; render(); break;
    case 'tfnew': tfNew(ds.k); break;
    case 'tfopen': { const o = (ds.k === 'rep' ? state.testRep : state.testTpl).find(x => x.id === ds.id); if(o) tfOpen(ds.k, JSON.parse(JSON.stringify(o)), false); break; }
    case 'tfback': { if(!tfLeave()) return; ui.tfTab = d.kind; ui.tdraft = null; ui.view = 'tf'; render(); window.scrollTo(0, 0); break; }
    case 'tfsave': tfSave(); break;
    case 'tfdel': if(tfRemove(ds.k, ds.id)) render(); break;
    case 'tfdeld': if(tfRemove(d.kind, d.o.id)){ ui.tfTab = d.kind; ui.tdraft = null; ui.view = 'tf'; render(); window.scrollTo(0, 0); } break;
    case 'tfdup': {
      const src = (ds.k === 'rep' ? state.testRep : state.testTpl).find(x => x.id === ds.id); if(!src) break;
      const c = JSON.parse(JSON.stringify(src)); c.id = uid(); c.creata = c.aggiornata = Date.now();
      if(ds.k === 'rep'){ c.titolo += ' (copia)'; c.data = new Date().toISOString().slice(0, 10); c.conclusioni = ''; c.voci = c.voci.map(v => tfVoce({area: v.area, descrizione: v.descrizione, atteso: v.atteso})); }
      else { c.nome += ' (copia)'; c.voci = c.voci.map(v => tfVoce(v)); }
      tfOpen(ds.k, c, true); break;
    }
    case 'tfaddv': syncT(); d.o.voci.push(tfVoce()); tfRerender(); break;
    case 'tfdelv': syncT(); d.o.voci.splice(+ds.i, 1); tfRerender(); break;
    case 'tfmv': { syncT(); const i = +ds.i, j = i + +ds.d, V = d.o.voci; if(j < 0 || j >= V.length) break; [V[i], V[j]] = [V[j], V[i]]; tfRerender(); break; }
    case 'tfapply': {
      syncT(); const id = $('#tfform').elements.tplSel.value, t = state.testTpl.find(x => x.id === id); if(!t){ toast('Scegli un template'); break; }
      if(d.o.voci.length && !confirm('Sostituire i test già presenti con quelli del template «' + t.nome + '»?')) break;
      d.o.voci = t.voci.map(v => tfVoce({area: v.area, descrizione: v.descrizione, atteso: v.atteso})); d.o.tplId = t.id; d.o.tplNome = t.nome; tfRerender(); break;
    }
    case 'tfimp': {
      syncT(); if(!d.o.clienteId){ toast('Scegli prima il cliente'); break; }
      if(d.o.impianto.trim() && d.o.impianto !== d.autoImp && !confirm('Il testo è stato modificato: sostituirlo con quello ricavato dall\'impianto?')) break;
      d.autoImp = d.o.impianto = tfImpianto(d.o.clienteId, d.o.prodottoId); tfRerender(); break;
    }
    case 'tfmktpl': {
      syncT(); const o = d.o; if(!o.voci.length){ toast('Il rapporto non ha test'); break; }
      const nome = prompt('Nome del nuovo template:', [o.prodottoId ? modLbl(o.prodottoId).replace(' (phase out)', '') : '', o.tipo].filter(Boolean).join(' · ')); if(!nome || !nome.trim()) break;
      const t = tfTplBase(); t.nome = nome.trim(); t.tipo = o.tipo; t.prodottoId = o.prodottoId; t.voci = o.voci.map(v => tfVoce({area: v.area, descrizione: v.descrizione, atteso: v.atteso}));
      state.testTpl.push(t); logAct('🗂️', 'Test funzionali: nuovo template «' + t.nome + '»', '', 'repo', t.id); commit(); toast('Template «' + t.nome + '» creato'); break;
    }
    case 'tfxls': { const r = ds.id ? state.testRep.find(x => x.id === ds.id) : tfCur(); if(r) tfXlsx(r); break; }
    case 'tfpdf': { const r = ds.id ? state.testRep.find(x => x.id === ds.id) : tfCur(); if(r) tfPrint(r); break; }
    case 'tfxlsall': tfXlsxAll(); break;
    case 'tfxlimp': tfXlImport(); break;
    case 'tfimpclose': syncT(); if(d) d.imp = null; tfRerender(); break;
  }
}
document.addEventListener('input', e => {
  const k = e.target.dataset && e.target.dataset.tff;
  if(k === 'text'){ ui.tff.text = e.target.value; const l = $('#tflist'); if(l) l.innerHTML = tfListHtml(); }
});
document.addEventListener('change', e => {
  const t = e.target, k = t.dataset && t.dataset.tff;
  if(k && k !== 'text'){ ui.tff[k] = t.value; const l = $('#tflist'); if(l) l.innerHTML = tfListHtml(); return; }
  if(t.dataset && t.dataset.tf){ tfPrefill(); return; }
  if(t.name && /^v\d+_esito$/.test(t.name) && ui.tdraft){ t.dataset.es = t.value; syncT(); const s = $('#tfsum'); if(s) s.innerHTML = tfSumHtml(ui.tdraft.o); }
});

/* ---- esportazione: Excel (.xlsx) e PDF (stampa) ---- */
const tfSlug = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
const tfFile = r => 'test-funzionali-' + [tfSlug(r.clienteId ? nm('clienti', r.clienteId) : ''), tfSlug(modLbl(r.prodottoId)), r.data].filter(Boolean).join('-');
const tfRiepilogo = S => 'Superati ' + S.n.ok + ' · Parziali ' + S.n.pa + ' · Non superati ' + S.n.ko + ' · Non applicabili ' + S.n.na + ' · Da eseguire ' + S.n.da + ' (su ' + S.tot + ' test)';
function tfXlsx(r){
  /* v1.17.4: layout pensato per la reimportazione: tutti i campi in testata (anche vuoti), tabella dei test in fondo (si aggiungono righe sotto),
     colonna ID nascosta, foglio nascosto con l'identificativo del rapporto, elenchi a discesa per Esito e Tipo */
  const h = v => ({v, s: 1}), b = v => ({v, s: 2}), w = v => ({v, s: 4}), c = v => ({v, s: 3}), S = tfStat(r);
  const rows = [[b(r.titolo)], ['Rapporto di test funzionali · Repository Personale v' + CHANGELOG[0].v + ' · ' + new Date().toLocaleDateString('it-IT')],
    ['Il file si può modificare e reimportare da «Test funzionali → Importa da Excel»: cambia i valori e aggiungi i nuovi test in fondo alla tabella. La colonna ID e il foglio nascosto servono all\'importazione: non eliminarli.'], []];
  const tipoRow = rows.length + 1;
  tfHead(r, true).forEach(m => rows.push([b(m[0]), w(m[1])]));
  rows.push([b('Impianto'), w(r.impianto)], [b('Conclusioni'), w(r.conclusioni)], [b('Note'), w(r.note)], [], [b('Esito complessivo'), b(S.esito)], [b('Riepilogo'), tfRiepilogo(S)], []);
  const hdr = rows.length + 1;
  rows.push(['Area', 'Test / verifica', 'Risultato atteso', 'Esito', 'Note', 'ID'].map(h));
  r.voci.forEach(v => rows.push([w(v.area), w(v.descrizione), w(v.atteso), c(tfEsLbl(v.esito)), w(v.note), v.id]));
  const valid = [{sqref: 'D' + (hdr + 1) + ':D' + (hdr + r.voci.length + 300), list: TF_ES.map(x => x[1])}, {sqref: 'B' + tipoRow, list: TF_TIPI}];
  const imp = {name: 'Dati importazione', hidden: true, widths: [24, 44], rows: [['Repository Personale', 'Test funzionali · Excel di un rapporto'], ['Versione', CHANGELOG[0].v], ['ID rapporto', r.id], ['Esportato il', Date.now()], ['Non modificare né eliminare questo foglio: serve per reimportare il file.']]};
  downloadBlob(xlsxBlob([{name: 'Rapporto', rows, widths: [24, 52, 42, 16, 42, 12], hide: [5], valid}, imp]), tfFile(r) + '.xlsx'); toast('File Excel generato');
}
function tfXlsxAll(){
  const L = tfFiltered(), h = v => ({v, s: 1}), w = v => ({v, s: 4}), c = v => ({v, s: 3});
  if(!L.length){ toast('Nessun rapporto da esportare'); return; }
  const el = [['Data', 'Rapporto', 'Tipo', 'Cliente', 'Modulo › Prodotto', 'Versione precedente', 'Versione di interesse', 'Ambiente', 'Eseguito da', 'Test', 'Superati', 'Parziali', 'Non superati', 'Non applicabili', 'Da eseguire', 'Esito'].map(h)]
    .concat(L.map(r => { const S = tfStat(r); return [tfD(r.data), w(r.titolo), r.tipo, r.clienteId ? nm('clienti', r.clienteId) : '', modLbl(r.prodottoId), verNm(OW.prod, r.prodottoId, r.versionePrecId), verNm(OW.prod, r.prodottoId, r.versioneId), r.ambiente, r.esecutore, c(S.tot), c(S.n.ok), c(S.n.pa), c(S.n.ko), c(S.n.na), c(S.n.da), S.esito]; }));
  const dt = [['Data', 'Rapporto', 'Cliente', 'Modulo › Prodotto', 'Versione di interesse', 'Area', 'Test / verifica', 'Risultato atteso', 'Esito', 'Note'].map(h)];
  L.forEach(r => r.voci.forEach(v => dt.push([tfD(r.data), w(r.titolo), r.clienteId ? nm('clienti', r.clienteId) : '', modLbl(r.prodottoId), verNm(OW.prod, r.prodottoId, r.versioneId), w(v.area), w(v.descrizione), w(v.atteso), c(tfEsLbl(v.esito)), w(v.note)])));
  downloadBlob(xlsxBlob([{name: 'Rapporti', rows: el, widths: [11, 40, 20, 26, 30, 16, 16, 16, 18, 7, 9, 9, 12, 14, 11, 20], freeze: [1, 0]}, {name: 'Dettaglio test', rows: dt, widths: [11, 36, 26, 30, 16, 18, 50, 40, 16, 40], freeze: [1, 0]}]), 'test-funzionali-elenco-' + stamp() + '.xlsx'); toast('File Excel generato');
}
/* ---- v1.17.4: importazione dell'Excel di un rapporto (lettura .xlsx scritta direttamente: nessuna libreria) ---- */
async function zipRead(buf){
  const u = new Uint8Array(buf), dv = new DataView(buf), dec = new TextDecoder(), out = {};
  let e = u.length - 22; while(e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if(e < 0) throw new Error('il file non è un Excel (.xlsx)');
  const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
  for(let i = 0; i < n; i++){
    if(dv.getUint32(p, true) !== 0x02014b50) throw new Error('archivio non valido');
    const meth = dv.getUint16(p + 10, true), csz = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
    const name = dec.decode(u.subarray(p + 46, p + 46 + nl)); p += 46 + nl + el + cl;
    if(!/\.(xml|rels)$/i.test(name)) continue;
    const st = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true), raw = u.subarray(st, st + csz);
    if(meth === 0) out[name] = dec.decode(raw);
    else if(meth === 8){
      if(typeof DecompressionStream === 'undefined') throw new Error('questo browser non sa leggere i file compressi: usa una versione recente di Edge o Chrome');
      out[name] = dec.decode(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    }
  }
  return out;
}
const XL_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const xlCol = ref => { let n = 0; for(const ch of String(ref).replace(/[^A-Za-z]/g, '').toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
/* restituisce i fogli come {name, hidden, rows: [[testo, …], …]} */
async function xlRead(buf){
  const F = await zipRead(buf), P = x => new DOMParser().parseFromString(x, 'application/xml'), all = (n, tag) => Array.from(n.getElementsByTagNameNS('*', tag));
  if(!F['xl/workbook.xml']) throw new Error('il file non è un Excel (.xlsx)');
  const shared = F['xl/sharedStrings.xml'] ? all(P(F['xl/sharedStrings.xml']), 'si').map(si => all(si, 't').filter(x => x.parentNode.localName !== 'rPh').map(x => x.textContent).join('')) : [];
  const rels = {}; if(F['xl/_rels/workbook.xml.rels']) all(P(F['xl/_rels/workbook.xml.rels']), 'Relationship').forEach(x => { rels[x.getAttribute('Id')] = x.getAttribute('Target'); });
  const out = [];
  for(const s of all(P(F['xl/workbook.xml']), 'sheet')){
    let tg = rels[s.getAttributeNS(XL_R, 'id')] || ''; tg = tg.startsWith('/') ? tg.slice(1) : 'xl/' + tg; if(!F[tg]) continue;
    const rows = [];
    all(P(F[tg]), 'row').forEach(rw => {
      const ri = (+rw.getAttribute('r') || rows.length + 1) - 1, row = rows[ri] = rows[ri] || [];
      all(rw, 'c').forEach(c => {
        const ty = c.getAttribute('t'), ve = all(c, 'v')[0], ci = c.getAttribute('r') ? xlCol(c.getAttribute('r')) : row.length;
        row[ci] = ty === 'inlineStr' ? all(c, 't').map(x => x.textContent).join('') : !ve ? '' : ty === 's' ? (shared[+ve.textContent] || '') : ve.textContent;
      });
    });
    const stt = s.getAttribute('state');
    out.push({name: s.getAttribute('name'), hidden: !!stt && stt !== 'visible', rows: Array.from(rows, r => r ? Array.from(r, c => c == null ? '' : String(c)) : [])});
  }
  return out;
}
const tfNorm = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const tfAl = {ok: 'ok', pa: 'pa', parziale: 'pa', ko: 'ko', fallito: 'ko', na: 'na', 'n a': 'na', 'da fare': ''};
function tfEsKey(txt){ const k = tfNorm(txt); if(!k) return ''; const hit = TF_ES.find(x => tfNorm(x[1]) === k); return hit ? hit[0] : (k in tfAl ? tfAl[k] : undefined); }
function tfXlDate(v){
  const s = String(v).trim(); let m;
  if(/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  if((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/))) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
  if(/^\d+(\.\d+)?$/.test(s) && +s > 20000 && +s < 80000) return new Date(Math.round((+s - 25569) * 86400000)).toISOString().slice(0, 10);
  return null;
}
const tfPrKey = x => tfNorm(String(x).replace(/\s*\(phase out\)\s*$/i, ''));
/* legge l'Excel e costruisce il rapporto: aggiorna quello d'origine (via ID nascosto) oppure ne crea uno nuovo. Non salva nulla. */
async function tfXlParse(buf, fname){
  const sheets = await xlRead(buf), warns = [], isHdr = r => tfNorm(r[0]) === 'area' && tfNorm(r[1]).startsWith('test');
  const sh = sheets.find(s => !s.hidden && s.rows.some(isHdr));
  if(!sh){
    if(sheets.some(s => tfNorm(s.name) === 'dettaglio test')) throw new Error('questo è l\'Excel dell\'elenco dei rapporti: l\'importazione richiede l\'Excel di un singolo rapporto');
    throw new Error('non trovo la tabella dei test (intestazioni «Area», «Test / verifica», «Risultato atteso», «Esito», «Note»)');
  }
  const R = sh.rows, hi = R.findIndex(isHdr), H = R[hi].map(tfNorm), fi = (f, d) => { const i = H.findIndex(f); return i >= 0 ? i : d; };
  const C = {area: 0, desc: 1, att: fi(x => x.includes('atteso'), 2), es: fi(x => x === 'esito', 3), note: fi(x => x === 'note', 4), id: fi(x => x === 'id', 5)};
  const LAB = {'tipo di rapporto': 'tipo', data: 'data', cliente: 'cliente', 'modulo prodotto': 'prodotto', 'versione precedente': 'vprec', 'versione di interesse': 'vint', ambiente: 'ambiente', 'eseguito da': 'esecutore', template: 'template', impianto: 'impianto', conclusioni: 'conclusioni', note: 'note'};
  const meta = {}; for(let i = 1; i < hi; i++){ const k = LAB[tfNorm(R[i][0])]; if(k) meta[k] = String(R[i][1] == null ? '' : R[i][1]); }
  const hid = sheets.find(s => s.hidden && s.rows.some(r => tfNorm(r[0]) === 'id rapporto')), info = {};
  if(hid) hid.rows.forEach(r => { const k = tfNorm(r[0]); if(k) info[k] = r[1]; });
  let ex = info['id rapporto'] ? state.testRep.find(x => x.id === info['id rapporto']) : null;
  const title = String((R[0] || [])[0] || '').trim();
  if(!ex && !hid){
    const dt = 'data' in meta ? tfXlDate(meta.data) : null, m = state.testRep.filter(x => tfNorm(x.titolo) === tfNorm(title) && (!dt || x.data === dt));
    if(m.length === 1 && confirm('Il file non contiene l\'identificativo del rapporto (è stato scaricato da una versione precedente).\nAggiornare il rapporto esistente «' + m[0].titolo + '» del ' + tfD(m[0].data) + '?\n\nOK = aggiorna · Annulla = crea un nuovo rapporto')) ex = m[0];
  }
  if(!ex) warns.push(hid ? 'Il rapporto di origine non esiste più in questo repository: viene creato come nuovo.' : 'Il file non contiene l\'identificativo di un rapporto esistente: viene creato come nuovo.');
  const o = ex ? JSON.parse(JSON.stringify(ex)) : tfRepBase(), chg = [];
  /* test */
  const old = ex ? ex.voci : [], byId = new Map(old.map(v => [v.id, v])), used = new Set(), voci = [], st = {inv: 0, mod: 0, add: 0};
  for(let i = hi + 1; i < R.length; i++){
    const r = R[i] || [], g = c => String(r[c] == null ? '' : r[c]).replace(/\r\n?/g, '\n');
    const area = g(C.area), desc = g(C.desc), att = g(C.att), es = g(C.es), note = g(C.note), id = g(C.id).trim();
    if(!(area.trim() || desc.trim() || att.trim() || es.trim() || note.trim())) continue;
    const lab = tfNorm(area);
    if((lab === 'conclusioni' || lab === 'note') && !att.trim() && !es.trim() && !note.trim() && !id){ meta[lab] = desc; continue; } /* blocco finale dei file della 1.17.3 */
    let ek = tfEsKey(es); if(ek === undefined){ warns.push('Riga ' + (i + 1) + ': esito «' + es + '» non riconosciuto, impostato «Da eseguire».'); ek = ''; }
    let m = id ? byId.get(id) : null; if(m && used.has(m.id)) m = null;
    if(!m && !hid && ex) m = old.find(v => !used.has(v.id) && tfNorm(v.area + ' ' + v.descrizione) === tfNorm(area + ' ' + desc)) || null;
    const nv = tfVoce({id: m ? m.id : uid(), area, descrizione: desc, atteso: att, esito: ek, note});
    if(m){ used.add(m.id); ['area', 'descrizione', 'atteso', 'esito', 'note'].every(k => (m[k] || '') === nv[k]) ? st.inv++ : st.mod++; } else st.add++;
    voci.push(nv);
  }
  const rem = old.filter(v => !used.has(v.id)); o.voci = voci;
  /* testata */
  if(title && title !== o.titolo){ o.titolo = title; chg.push('Titolo'); }
  const setS = (k, f, lbl) => { if(k in meta){ const nv = meta[k].replace(/\r\n?/g, '\n'); if(nv !== o[f]){ o[f] = nv; chg.push(lbl); } } };
  if('tipo' in meta){ const x = TF_TIPI.find(y => tfNorm(y) === tfNorm(meta.tipo)); if(x){ if(x !== o.tipo){ o.tipo = x; chg.push('Tipo'); } } else if(meta.tipo.trim()) warns.push('Tipo di rapporto «' + meta.tipo + '» non riconosciuto: lasciato «' + o.tipo + '».'); }
  if('data' in meta){ const d = tfXlDate(meta.data); if(d){ if(d !== o.data){ o.data = d; chg.push('Data'); } } else if(meta.data.trim()) warns.push('Data «' + meta.data + '» non riconosciuta: lasciata ' + tfD(o.data) + '.'); }
  if('cliente' in meta){
    const cur = o.clienteId ? nm('clienti', o.clienteId) : '';
    if(tfNorm(meta.cliente) !== tfNorm(cur)){
      const c = state.clienti.find(x => tfNorm(x.nome) === tfNorm(meta.cliente));
      if(c){ o.clienteId = c.id; chg.push('Cliente'); } else if(!meta.cliente.trim()){ o.clienteId = ''; chg.push('Cliente'); }
      else warns.push('Cliente «' + meta.cliente + '» non trovato in anagrafica: ' + (o.clienteId ? 'lasciato «' + cur + '».' : 'da scegliere a mano.'));
    }
  }
  if('prodotto' in meta){
    const cur = o.prodottoId ? modLbl(o.prodottoId) : '';
    if(tfPrKey(meta.prodotto) !== tfPrKey(cur)){
      const p = state.prodotti.find(x => tfPrKey(modLbl(x.id)) === tfPrKey(meta.prodotto));
      if(p){ o.prodottoId = p.id; o.versionePrecId = o.versioneId = ''; chg.push('Prodotto'); } else if(!meta.prodotto.trim()){ o.prodottoId = o.versionePrecId = o.versioneId = ''; chg.push('Prodotto'); }
      else warns.push('Prodotto «' + meta.prodotto + '» non trovato in anagrafica: ' + (o.prodottoId ? 'lasciato «' + cur + '».' : 'da scegliere a mano.'));
    }
  }
  const prod = state.prodotti.find(p => p.id === o.prodottoId), vers = prod ? prod.versioni : [];
  [['vprec', 'versionePrecId', 'Versione precedente'], ['vint', 'versioneId', 'Versione di interesse']].forEach(([k, f, lbl]) => {
    if(!(k in meta)) return;
    const cur = (vers.find(v => v.id === o[f]) || {}).nome || ''; if(tfNorm(meta[k]) === tfNorm(cur)) return;
    const v = vers.find(x => tfNorm(x.nome) === tfNorm(meta[k]));
    if(v){ o[f] = v.id; chg.push(lbl); } else if(!meta[k].trim()){ o[f] = ''; chg.push(lbl); }
    else warns.push(lbl + ' «' + meta[k] + '» non trovata tra le versioni del prodotto: ' + (o[f] ? 'lasciata «' + cur + '».' : 'da scegliere a mano.'));
  });
  setS('ambiente', 'ambiente', 'Ambiente'); setS('esecutore', 'esecutore', 'Eseguito da'); setS('impianto', 'impianto', 'Impianto'); setS('conclusioni', 'conclusioni', 'Conclusioni'); setS('note', 'note', 'Note');
  if('template' in meta && meta.template !== o.tplNome){ o.tplNome = meta.template; o.tplId = ''; chg.push('Template'); }
  if(ex && +info['esportato il'] && +info['esportato il'] < (ex.aggiornata || 0)) warns.push('Il rapporto nel repository è stato modificato dopo l\'esportazione del file (' + new Date(ex.aggiornata).toLocaleString('it-IT') + '): le modifiche successive vengono sostituite da quelle del file.');
  const righe = [ex ? 'Aggiornamento del rapporto esistente «' + ex.titolo + '».' : 'Nuovo rapporto: nel repository non c\'è un rapporto corrispondente.',
    'Test nel file: ' + voci.length + ' (' + st.inv + ' invariati · ' + st.mod + ' modificati · ' + st.add + ' nuovi' + (ex ? ' · ' + rem.length + ' rimossi' : '') + ').'];
  if(ex && chg.length) righe.push('Campi modificati: ' + chg.join(', ') + '.');
  if(rem.length) righe.push('Test non più presenti nel file: ' + rem.slice(0, 5).map(v => '«' + (v.descrizione || v.area || '(vuoto)').slice(0, 40) + '»').join(', ') + (rem.length > 5 ? ' e altri ' + (rem.length - 5) : '') + '.');
  return {o, ex, file: fname, righe, warns, st, rem: rem.length, chg};
}
const tfImpCard = m => `<div class="card" style="border-color:var(--pri)"><div class="bar" style="margin:0 0 6px"><b>⬆ Importato da «${esc(m.file)}»</b><span class="sp"></span><button type="button" class="sm" data-act="tfimpclose">Chiudi</button></div>
  <ul style="margin:0 0 0 18px">${m.righe.map(x => `<li>${esc(x)}</li>`).join('')}${m.warns.map(x => `<li><span class="badge bd-w">⚠</span> ${esc(x)}</li>`).join('')}</ul>
  <div class="muted" style="margin-top:6px">Nulla è ancora salvato: controlla i test qui sotto e premi «Salva» (oppure «← Elenco» per scartare l'importazione).</div></div>`;
function tfXlImport(){
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  inp.onchange = async () => {
    const f = inp.files[0]; if(!f) return;
    try{
      if(ui.view === 'tfdetail' && ui.tdraft && !tfLeave()) return;
      const P = await tfXlParse(await f.arrayBuffer(), f.name);
      ui.tfTab = 'rep'; tfOpen('rep', P.o, !P.ex);
      ui.tdraft.snap = P.ex ? JSON.stringify(P.ex) : ''; ui.tdraft.imp = P; render(); window.scrollTo(0, 0);
      toast(P.ex ? 'Excel importato: controlla e salva' : 'Excel importato come nuovo rapporto: controlla e salva');
    }catch(err){ toast('Importazione non riuscita: ' + err.message); }
  };
  inp.click();
}
function tfPrintHtml(html, titolo){
  const fr = document.createElement('iframe'); fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; document.body.appendChild(fr);
  const dc = fr.contentWindow.document; dc.open(); dc.write(html); dc.close();
  const old = document.title; document.title = titolo;
  setTimeout(() => { try{ fr.contentWindow.focus(); fr.contentWindow.print(); }catch(err){ toast('Stampa non disponibile'); } setTimeout(() => { fr.remove(); document.title = old; }, 3000); }, 300);
}
function tfPrint(r){
  const x = esc, S = tfStat(r);
  const html = `<!doctype html><html lang="it"><head><meta charset="utf-8"><title>${x(tfFile(r))}</title><style>@page{size:A4 portrait;margin:12mm}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{font:11px/1.4 Arial,sans-serif;color:#111}h1{font-size:17px;margin:0 0 2px}h2{font-size:12px;margin:14px 0 4px;border-bottom:1px solid #999;padding-bottom:2px}.sub{color:#555;margin:0 0 8px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:3px 5px;text-align:left;vertical-align:top}th{background:#e8ecf4}tr{page-break-inside:avoid}.m td:first-child{width:28%;background:#f3f5fa;font-weight:bold}.pre{white-space:pre-wrap}.ok{background:#d9f2e3}.pa{background:#ffe8c2}.ko{background:#fbd9d5}.na{background:#eee;color:#555}.da{background:#fff3cd}.es{text-align:center;white-space:nowrap;font-weight:bold}</style></head><body>
<h1>${x(r.titolo)}</h1><p class="sub">Rapporto di test funzionali · ${x(r.tipo)} · Repository Personale v${x(CHANGELOG[0].v)} · ${x(new Date().toLocaleDateString('it-IT'))}</p>
<table class="m">${tfHead(r).map(m => `<tr><td>${x(m[0])}</td><td>${x(m[1])}</td></tr>`).join('')}</table>
${r.impianto.trim() ? `<h2>Impianto</h2><div class="pre">${x(r.impianto)}</div>` : ''}
<h2>Esito complessivo: ${x(S.esito)}</h2><p>${x(tfRiepilogo(S))}</p>
<table><thead><tr><th>#</th><th>Area</th><th>Test / verifica</th><th>Risultato atteso</th><th>Esito</th><th>Note</th></tr></thead><tbody>${r.voci.map((v, i) => `<tr><td>${i + 1}</td><td>${x(v.area)}</td><td class="pre">${x(v.descrizione)}</td><td class="pre">${x(v.atteso)}</td><td class="es ${v.esito || 'da'}">${x(tfEsLbl(v.esito))}</td><td class="pre">${x(v.note)}</td></tr>`).join('') || '<tr><td colspan="6">Nessun test.</td></tr>'}</tbody></table>
${r.conclusioni.trim() ? `<h2>Conclusioni</h2><div class="pre">${x(r.conclusioni)}</div>` : ''}${r.note.trim() ? `<h2>Note</h2><div class="pre">${x(r.note)}</div>` : ''}
<p style="margin-top:22px">Eseguito da: <b>${x(r.esecutore)}</b> &nbsp;&nbsp;&nbsp; Firma: ______________________</p></body></html>`;
  tfPrintHtml(html, tfFile(r));
}

