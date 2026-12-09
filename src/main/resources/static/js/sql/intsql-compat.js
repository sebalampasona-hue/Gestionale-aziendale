'use strict';
/* ---- intSQL: compatibilità Oracle / PostgreSQL (solo dalla sezione intSQL) ---- */
const DIAL = {oracle: 'Oracle', postgresql: 'PostgreSQL'};
const compatCache = new Map();
function compatCached(sql, da, a){
  const k = da + '>' + a + '\u0001' + String(sql || '');
  if(!compatCache.has(k)){ if(compatCache.size > 300) compatCache.clear(); compatCache.set(k, intSQL.analyze(String(sql || ''), {compat: {da, a}}).compat); }
  return compatCache.get(k);
}
const dialOf = q => { const n = nm('dbms', q.dbmsId); return /oracle/i.test(n) ? 'oracle' : /postgre/i.test(n) ? 'postgresql' : null; };
const dbmsIdOf = d => { const x = state.dbms.find(y => d === 'oracle' ? /oracle/i.test(y.nome) : /postgre/i.test(y.nome)); return x ? x.id : ''; };
const altroDial = d => d === 'oracle' ? 'postgresql' : 'oracle';
const lvlBadge = l => l === 'auto' ? '<span class="badge bd-ok">Automatica</span>' : l === 'manuale' ? '<span class="badge bd-e">Manuale</span>' : '<span class="badge">Info</span>';

/* testo di lavoro = testo originale con le proposte automatiche selezionate */
function compatBuild(c){
  const cr = compatCached(c.src, c.da, c.a), ed = [];
  cr.voci.forEach(v => { if(v.lvl === 'auto' && v.edits && c.sel[v.code]) ed.push(...v.edits); });
  const r = intSQL.applyEdits(c.src, ed);
  c.skipped = r.skipped; return r.text;
}
function compatDefaultSel(c){
  const cr = compatCached(c.src, c.da, c.a), sel = {};
  cr.regole.forEach(r => { if(r.lvl === 'auto') sel[r.code] = !r.facoltativa; });
  return sel;
}
function compatOpen(qid){
  const q = state.query.find(x => x.id === qid); if(!q) return;
  const r = q.revisioni.find(x => x.n === maxRev(q)); if(!r){ toast('La query non ha ancora un testo SQL'); return; }
  const da = dialOf(q) || 'oracle';
  const c = {qid, rev: r.n, src: r.sql, da, a: altroDial(da), sel: {}, work: '', manual: false, done: false, titolo: '', dbmsId: '', note: '', skipped: 0};
  c.sel = compatDefaultSel(c); c.work = compatBuild(c);
  c.titolo = q.titolo + ' (' + DIAL[c.a] + ')'; c.dbmsId = dbmsIdOf(c.a) || q.dbmsId;
  ui.compat = c; ui.compatSaved = null; render(); window.scrollTo(0, 0);
}
function compatReset(c, rebuildSel){
  if(rebuildSel) c.sel = compatDefaultSel(c);
  c.work = compatBuild(c); c.manual = false; c.done = false;
  c.titolo = (state.query.find(x => x.id === c.qid) || {titolo: ''}).titolo + ' (' + DIAL[c.a] + ')';
  c.dbmsId = dbmsIdOf(c.a) || c.dbmsId;
}
function compatChanged(c){ return c.work.trim() !== '' && c.work !== c.src; }
function compatDefaultNote(c){
  const cr = compatCached(c.src, c.da, c.a);
  const used = cr.regole.filter(r => r.lvl === 'auto' && c.sel[r.code]).map(r => r.titolo);
  return 'intSQL: conversione ' + DIAL[c.da] + ' → ' + DIAL[c.a] + (used.length ? ' (' + used.join(', ') + ')' : '') + (c.manual ? ' con ritocchi manuali' : '') + ' dalla v' + c.rev;
}
/* aggiorna confronto e pulsanti senza ridisegnare la pagina (il cursore resta nel testo) */
function compatRefresh(){
  const c = ui.compat; if(!c) return;
  const d = $('#cdiff'); if(d){ const df = buildDiff(c.src, c.work, {ws: false, cs: false, all: false}); d.innerHTML = '<div class="muted" style="margin-bottom:6px">' + df.summary + '</div>' + df.html; }
  const ch = compatChanged(c), dn = $('#cdone'); if(dn){ dn.disabled = !ch; dn.checked = ch && c.done; }
  document.querySelectorAll('[data-act=compatsave]').forEach(b => { b.disabled = !(ch && c.done); });
  const sk = $('#cskip'); if(sk) sk.style.display = c.skipped ? '' : 'none';
}
function compatSave(mode){
  const c = ui.compat; if(!c) return;
  if(!compatChanged(c) || !c.done){ toast('Segna prima l\'attività come ultimata'); return; }
  const q = state.query.find(x => x.id === c.qid); if(!q){ toast('Query non trovata'); return; }
  const now = Date.now(), note = (c.note || '').trim() || compatDefaultNote(c);
  const lastRev = q.revisioni.find(r => r.n === maxRev(q)) || {};
  let msg;
  if(mode === 'ver'){
    q.revisioni.push({n: maxRev(q) + 1, sql: c.work, note, verProdIds: (lastRev.verProdIds || []).slice(), isDefault: false, data: now, autore: 'intSQL'});
    q.aggiornata = now;
    const D = intDerive(c.work); if(D && !D.nUn){ q.tabelle = D.tabelle; q.viste = D.viste; }
    msg = {id: q.id, testo: 'Salvata la versione v' + maxRev(q) + ' di «' + q.titolo + '» (autore intSQL).'};
  } else {
    const titolo = (c.titolo || '').trim(); if(!titolo){ toast('Il titolo della variante è obbligatorio'); return; }
    const base = (q.baseId && state.query.find(x => x.id === q.baseId)) || q;
    const v = {id: uid(), titolo, dbmsId: c.dbmsId || q.dbmsId, baseId: base.id, author: ((activeUser() && activeUser().author) ? activeUser().nome : '') || q.author || '', origine: q.origine || '', utilizzo: q.utilizzo, funzionalita: q.funzionalita, tabelle: '', viste: '',
      lock: Object.assign({}, q.lock), prodotti: (q.prodotti || []).slice(), clienti: JSON.parse(JSON.stringify(q.clienti || [])), tags: (q.tags || []).slice(),
      revisioni: [{n: 1, sql: c.work, note, verProdIds: (lastRev.verProdIds || []).slice(), isDefault: true, data: now, autore: 'intSQL'}], creata: now, aggiornata: now};
    const D = intDerive(c.work); if(D && !D.nUn){ v.tabelle = D.tabelle; v.viste = D.viste; } else { v.tabelle = q.tabelle; v.viste = q.viste; }
    state.query.push(v);
    msg = {id: v.id, testo: 'Creata la variante «' + titolo + '» (autore intSQL).'};
  }
  commit(); ui.compat = null; ui.compatSaved = msg; render(); window.scrollTo(0, 0);
}

function compatWorkspace(c){
  const q = state.query.find(x => x.id === c.qid); if(!q) return '';
  const cr = compatCached(c.src, c.da, c.a);
  const regole = cr.regole.slice().sort((a, b) => ({auto: 0, manuale: 1, info: 2}[a.lvl] - {auto: 0, manuale: 1, info: 2}[b.lvl]) || (b.n - a.n));
  const df = buildDiff(c.src, c.work, {ws: false, cs: false, all: false});
  const ch = compatChanged(c);
  const occ = r => `<details style="margin-top:4px"><summary class="muted" style="cursor:pointer">Mostra occorrenze</summary><ul class="int-ul" style="list-style:none;margin-left:0">${r.voci.slice(0, 8).map(v => `<li style="margin-bottom:5px"><span class="muted">riga ${v.riga}</span> · <code>${esc(v.estratto)}</code>${v.prima && v.dopo ? `<br><span class="muted">${esc(v.prima)}</span> → <b style="font-family:ui-monospace,Consolas,monospace;font-size:12px">${esc(v.dopo)}</b>` : ''}${v.msg ? `<br><span class="muted">${esc(v.msg)}</span>` : ''}</li>`).join('')}${r.n > 8 ? `<li class="muted">… e altre ${r.n - 8}</li>` : ''}</ul></details>`;
  return `<div class="card" style="border-color:var(--pri)">
  <div class="row" style="margin-bottom:8px"><span><b>Conversione di «${esc(q.titolo)}»</b> <span class="muted">· testo di partenza: v${c.rev}</span></span><button class="sm" data-act="compatclose" style="flex:0">Chiudi</button></div>
  <div class="row" style="margin-bottom:10px"><label class="muted" style="flex:0;white-space:nowrap">Da</label><select data-compat="da" style="flex:1">${Object.keys(DIAL).map(k => `<option value="${k}" ${c.da === k ? 'selected' : ''}>${DIAL[k]}</option>`).join('')}</select><label class="muted" style="flex:0;white-space:nowrap">a</label><select data-compat="a" style="flex:1">${Object.keys(DIAL).map(k => `<option value="${k}" ${c.a === k ? 'selected' : ''}>${DIAL[k]}</option>`).join('')}</select></div>
  ${c.da === c.a ? '<p class="muted">Scegli due DBMS diversi.</p>' : `
  <h3 style="margin-top:0">1 · Proposte</h3>
  <p class="muted" style="margin-top:0">${cr.auto} correzioni automatiche · ${cr.manuale} da fare a mano · ${cr.info} da verificare. Spunta quelle da applicare: il testo di lavoro si aggiorna. Le correzioni da fare a mano vanno eseguite nel testo di lavoro.</p>
  <table class="int-t"><thead><tr><th style="width:28px"></th><th>Regola</th><th>Tipo</th><th>N.</th><th>Dettaglio</th></tr></thead><tbody>
  ${regole.map(r => `<tr><td>${r.lvl === 'auto' ? `<input type="checkbox" data-compat="sel" data-code="${esc(r.code)}" ${c.sel[r.code] ? 'checked' : ''}>` : ''}</td><td><b>${esc(r.titolo)}</b>${r.facoltativa ? ' <span class="badge">facoltativa</span>' : ''}</td><td>${lvlBadge(r.lvl)}</td><td>${r.n}</td><td><span class="muted">${esc(r.descr)}</span>${occ(r)}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Nessun costrutto specifico rilevato: il testo è già compatibile.</td></tr>'}
  </tbody></table>
  <h3>2 · Testo di lavoro</h3>
  <p class="muted" style="margin-top:0">Parte dal testo originale con le proposte spuntate; puoi ritoccarlo a mano. L'originale non viene toccato.</p>
  <div class="bar" style="margin-bottom:6px"><button type="button" class="sm" data-act="compatrecalc">Ricalcola dalle proposte</button>${c.manual ? '<span class="badge bd-w" style="align-self:center">modificato a mano</span>' : ''}<span id="cskip" class="muted" style="align-self:center;${c.skipped ? '' : 'display:none'}">Alcune modifiche in conflitto tra loro sono state saltate.</span></div>
  <textarea id="cwork" data-compatwork rows="10" spellcheck="false" style="width:100%;font-family:ui-monospace,Consolas,monospace;font-size:13px">${esc(c.work)}</textarea>
  <h3>3 · Confronto con l'originale</h3>
  <div id="cdiff"><div class="muted" style="margin-bottom:6px">${df.summary}</div>${df.html}</div>
  <h3>4 · Chiusura e salvataggio</h3>
  <label class="chk"><input type="checkbox" id="cdone" data-compat="done" ${ch && c.done ? 'checked' : ''} ${ch ? '' : 'disabled'}> <b>Attività ultimata</b>: ho controllato il confronto e il testo di lavoro</label>
  <p class="muted">Solo a questo punto si può salvare. Il testo salvato avrà come autore «intSQL»; le versioni e le varianti esistenti non vengono modificate.</p>
  <div class="fld"><label>Nota della nuova versione</label><input data-compat="note" value="${esc(c.note)}" placeholder="${esc(compatDefaultNote(c))}"></div>
  <div class="bar" style="margin-top:10px"><button type="button" class="pri" data-act="compatsave" data-m="ver" ${ch && c.done ? '' : 'disabled'}>Salva come nuova versione (v${maxRev(q) + 1} di «${esc(gTrunc(q.titolo, 30))}»)</button></div>
  <div class="row" style="margin-top:8px;flex-wrap:wrap"><input data-compat="titolo" value="${esc(c.titolo)}" placeholder="Titolo della variante" style="flex:2;min-width:0"><select data-compat="dbms" style="flex:1;min-width:0">${state.dbms.map(d => `<option value="${d.id}" ${d.id === c.dbmsId ? 'selected' : ''}>${esc(d.nome)}</option>`).join('')}</select><button type="button" data-act="compatsave" data-m="var" style="flex:0;white-space:nowrap" ${ch && c.done ? '' : 'disabled'}>Salva come variante</button></div>
  <p class="muted">La nuova versione resta associata al DBMS della query; la variante può avere un DBMS diverso (di norma quello di destinazione).</p>`}
  </div>`;
}

function viewIntCompat(){
  const on = !!state.settings.intCambioDbms;
  const rows = state.query.map(q => {
    const r = q.revisioni.find(x => x.n === maxRev(q)), da = dialOf(q);
    if(!r || !da) return {q, da, cr: null};
    return {q, da, a: altroDial(da), cr: compatCached(r.sql, da, altroDial(da))};
  });
  const st = x => !x.cr ? null : x.cr.manuale ? 'int' : x.cr.auto ? 'conv' : 'ok';
  const cnt = k => rows.filter(x => st(x) === k).length;
  const ord = {int: 0, conv: 1, ok: 2};
  rows.sort((a, b) => ((st(a) ? ord[st(a)] : 3) - (st(b) ? ord[st(b)] : 3)) || a.q.titolo.toLowerCase().localeCompare(b.q.titolo.toLowerCase()));
  const saved = ui.compatSaved;
  return `${saved ? `<div class="card" style="border-color:var(--ok);background:var(--ok-bg)">${esc(saved.testo)} <button class="sm" data-act="openq" data-id="${saved.id}">Apri</button></div>` : ''}
  <div class="card"><label class="chk"><input type="checkbox" data-intopt="cambio" ${on ? 'checked' : ''}> <b>Modalità cambio DBMS</b> (facoltativa, spenta di default)</label>
  <div class="muted" style="margin-top:4px">Spenta: vedi solo il rapporto di compatibilità. Accesa: puoi preparare la conversione di una query verso l'altro DBMS (Oracle ↔ PostgreSQL), controllare il confronto e, a lavoro ultimato, salvarla come nuova versione o come variante con autore intSQL. Le versioni esistenti non vengono mai modificate.</div></div>
  ${on && ui.compat ? compatWorkspace(ui.compat) : ''}
  <div class="card"><b>${rows.filter(x => x.cr).length}</b> query Oracle / PostgreSQL analizzate · <span class="badge bd-ok">${cnt('ok')} portabili</span> <span class="badge bd-w">${cnt('conv')} convertibili in automatico</span> <span class="badge bd-e">${cnt('int')} con interventi manuali</span>${rows.some(x => !x.cr) ? ` · <span class="muted">${rows.filter(x => !x.cr).length} con altro DBMS (non valutate)</span>` : ''}</div>
  <h3>Rapporto di compatibilità</h3>
  <p class="muted" style="margin-top:0">Per ogni query: cosa serve per portarla sull'altro DBMS rispetto a quello indicato nella scheda. Il controllo lavora solo sul testo.</p>
  <table><thead><tr><th>Query</th><th>DBMS</th><th>Verso</th><th>Esito</th><th>Automatiche</th><th>Manuali</th><th>Da verificare</th><th></th></tr></thead><tbody>
  ${rows.map(x => !x.cr ? '' : `<tr><td><b>${esc(x.q.titolo)}</b>${x.q.baseId ? ' <span class="badge var">variante</span>' : ''}</td><td>${DIAL[x.da]}</td><td>${DIAL[x.a]}</td>
    <td>${st(x) === 'ok' ? '<span class="badge bd-ok">Portabile</span>' : st(x) === 'conv' ? '<span class="badge bd-w">Convertibile</span>' : '<span class="badge bd-e">Interventi manuali</span>'}</td>
    <td>${x.cr.auto}</td><td>${x.cr.manuale}</td><td>${x.cr.info}</td>
    <td style="white-space:nowrap"><button class="sm" data-act="openq" data-id="${x.q.id}">Apri</button> ${on ? `<button class="sm pri" data-act="compatopen" data-id="${x.q.id}">Prepara conversione</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">Nessuna query con DBMS Oracle o PostgreSQL.</td></tr>'}
  </tbody></table>`;
}

function viewIntSQL(){
  const tab = ui.intTab === 'compat' ? 'compat' : 'pano';
  const tb = (k, l) => `<button class="${tab === k ? 'pri' : ''}" data-act="inttab" data-t="${k}">${l}</button>`;
  return `<div class="bar" style="margin-bottom:12px">${tb('pano', 'Panoramica: copertura, rischi, oggetti')}${tb('compat', 'Compatibilità DBMS')}</div>` + (tab === 'compat' ? `<h2>intSQL · compatibilità Oracle / PostgreSQL</h2>` + viewIntCompat() : viewIntPano());
}
