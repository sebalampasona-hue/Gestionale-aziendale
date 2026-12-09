'use strict';
/* ================= v1.15: censimento impianto (pop-up dalla scheda clienti) ================= */
function cenData(cid){
  const byT = (a, b) => String(a.titolo || '').toLowerCase().localeCompare(String(b.titolo || '').toLowerCase());
  const prod = state.assoc.filter(a => a.c === cid).map(a => ({
    nome: modLbl(a.p), ver: verNm(OW.prod, a.p, a.versioneId), cam: !!a.cam, note: a.note || ''
  })).sort((a, b) => a.nome.localeCompare(b.nome));
  const mw = state.assocMw.filter(a => a.c === cid).map(a => ({
    nome: nm('middleware', a.p), ver: verNm(OW.mw, a.p, a.versioneId), host: a.host || '', note: a.note || ''
  })).sort((a, b) => a.nome.localeCompare(b.nome));
  const query = state.query.filter(q => q.clienti.some(x => x.c === cid)).sort(byT).map(q => ({
    id: q.id, titolo: q.titolo, base: !q.baseId, dbms: nm('dbms', q.dbmsId),
    prodotti: [...new Set(q.clienti.filter(x => x.c === cid).map(x => modLbl(x.p)))].join(', ')
  }));
  const proc = state.procedure.filter(p => p.clienti.some(x => x.c === cid)).sort(byT).map(p => ({
    id: p.id, titolo: p.titolo, prodotti: [...new Set(p.clienti.filter(x => x.c === cid).map(x => modLbl(x.p)))].join(', ')
  }));
  const repo = REPO_KEYS.map(t => {
    const C = REPO[t], W = ow(C);
    const righe = state.repo[t].filter(o => C.single ? o.clienteId === cid : o.clienti.some(x => x.c === cid)).sort(byT).map(o => {
      let owner, ver;
      if(C.single){ owner = o.prodottoId ? modLbl(o.prodottoId) : ''; ver = o.prodottoId ? verNm(OW.prod, o.prodottoId, o.versioneId) : ''; }
      else {
        const ps = [...new Set(o.clienti.filter(x => x.c === cid).map(x => x.p))];
        owner = ps.map(W.name).join(', ');
        ver = o.versioni.filter(x => ps.includes(x.p)).map(x => verNm(W, x.p, x.v)).filter(Boolean).join(', ');
      }
      return {id: o.id, titolo: o.titolo, owner, ver, dbms: C.db ? nm('dbms', o.dbmsId) : '', extra: C.cols.map(k => o[k]).filter(Boolean).join(' · ')};
    });
    return {t, C, righe};
  }).filter(x => x.righe.length);
  return {prod, mw, query, proc, repo};
}
function cenOpen(cid){
  const c = state.clienti.find(x => x.id === cid); if(!c || !$('#imodal')) return;
  const D = cenData(cid), mut = '<span class="muted">—</span>';
  const nRepo = D.repo.reduce((n, x) => n + x.righe.length, 0);
  const tot = D.prod.length + D.mw.length + D.query.length + D.proc.length + nRepo;
  const sec = (ico, titolo, n, body) => `<details open class="card" style="margin:0 0 10px"><summary style="cursor:pointer"><b>${ico} ${esc(titolo)}</b> <span class="badge">${n}</span></summary><div style="margin-top:8px;overflow:auto">${body}</div></details>`;
  const link = (go, id, txt, t) => `<a href="#" data-act="cengo" data-go="${go}" data-id="${id}"${t ? ` data-t="${t}"` : ''} style="color:var(--pri)">${esc(txt || '(senza titolo)')}</a>`;
  const tb = (heads, rows) => `<table><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(x => `<td>${x === '' ? mut : x}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const chips = [['Prodotti', D.prod.length], ['Middleware', D.mw.length], ['Query', D.query.length], ['Procedure', D.proc.length]]
    .concat(D.repo.map(x => [x.C.lbl, x.righe.length])).filter(x => x[1]).map(x => `<span class="badge">${esc(x[0])}: <b>${x[1]}</b></span>`).join(' ');
  let h = `<div class="muted" style="margin:0 0 10px">${esc(c.note || '')}${c.note ? ' · ' : ''}${tot ? tot + ' element' + (tot === 1 ? 'o' : 'i') + ' associat' + (tot === 1 ? 'o' : 'i') : 'nessun elemento associato'}</div>${chips ? `<div style="margin:0 0 12px">${chips}</div>` : ''}`;
  if(!tot) h += '<p class="muted">Per questo cliente non risulta associato nulla: associa prodotti, middleware, query, procedure o oggetti del repository dalle rispettive schede.</p>';
  if(D.prod.length) h += sec('🧩', 'Prodotti installati', D.prod.length, tb(['Modulo › Prodotto', 'Versione installata', 'CAM', 'Note di configurazione'],
    D.prod.map(p => [`<b>${esc(p.nome)}</b>`, esc(p.ver), p.cam ? 'Sì' : 'No', esc(p.note)])));
  if(D.mw.length) h += sec('🔗', 'Middleware', D.mw.length, tb(['Middleware', 'Versione installata', 'Host / ambiente', 'Note'],
    D.mw.map(m => [`<b>${esc(m.nome)}</b>`, esc(m.ver), esc(m.host), esc(m.note)])));
  if(D.query.length) h += sec('🔎', 'Query', D.query.length, tb(['Titolo', 'Tipo', 'DBMS', 'Prodotti'],
    D.query.map(q => [link('openq', q.id, q.titolo), q.base ? 'Base' : 'Variante', esc(q.dbms), esc(q.prodotti)])));
  if(D.proc.length) h += sec('📋', 'Procedure', D.proc.length, tb(['Titolo', 'Prodotti'], D.proc.map(p => [link('openp', p.id, p.titolo), esc(p.prodotti)])));
  D.repo.forEach(x => { const heads = ['Titolo', x.C.owner === 'mw' ? 'Middleware' : 'Prodotto', 'Versioni'].concat(x.C.db ? ['DBMS'] : []).concat(x.C.cols.length ? ['Dettagli'] : []);
    h += sec(x.C.ico, x.C.lbl, x.righe.length, tb(heads, x.righe.map(r => [link('openr', r.id, r.titolo, x.t), esc(r.owner), esc(r.ver)].concat(x.C.db ? [esc(r.dbms)] : []).concat(x.C.cols.length ? [esc(r.extra)] : [])))); });
  ui.cenModal = cid;
  $('#imodal').innerHTML = `<div class="modal-bg" onclick="if(event.target===this)cenClose()"><div class="modal" role="dialog" aria-modal="true" aria-label="Censimento impianto"><div class="modal-h"><b>📋 Censimento impianto</b><span class="badge">${esc(c.nome)}</span><span class="badge">sola lettura</span><span class="sp"></span><button type="button" data-act="cenclose">✕ Chiudi (Esc)</button></div><div class="modal-b">${h}<p class="muted" style="margin-bottom:0">Clicca su una query, una procedura o un oggetto per aprirlo. Versioni e note si modificano da «Configurazioni» e «Middleware ↔ Clienti».</p></div></div></div>`;
}
function cenClose(){ ui.cenModal = null; const m = $('#imodal'); if(m) m.innerHTML = ''; }
function cenAct(a, ds){
  if(a === 'cenopen') cenOpen(ds.id);
  else if(a === 'cenclose') cenClose();
  else if(a === 'cengo'){ cenClose(); act(ds.go, ds); }
}
function viewDbms(){
  return `<h2>Tipologie DBMS</h2>
  <form data-form="add" data-k="dbms" class="row"><input name="nome" placeholder="Es. PostgreSQL 16" required><button class="pri">Aggiungi</button></form>
  <table><thead><tr><th>Nome</th><th>Query</th><th></th></tr></thead><tbody>
  ${state.dbms.map(d => `<tr><td><input data-edit="dbms" data-id="${d.id}" data-f="nome" value="${esc(d.nome)}"></td><td>${state.query.filter(q => q.dbmsId === d.id).length}</td><td><button class="sm dng" data-act="del" data-k="dbms" data-id="${d.id}">Elimina</button></td></tr>`).join('')}
  </tbody></table>`;
}
function viewModuliOld(){
  return `<h2>Censimento prodotti</h2>
  <form data-form="add" data-k="prodotti" class="row"><input name="nome" placeholder="Nome prodotto" required><input name="descrizione" placeholder="Descrizione (facoltativa)"><button class="pri">Aggiungi</button></form>
  ${[...state.prodotti].sort((a,b)=>a.nome.localeCompare(b.nome)).map(p => `<div class="card">
    <div class="row" style="margin:0"><input data-edit="prodotti" data-id="${p.id}" data-f="nome" value="${esc(p.nome)}" style="font-weight:600"><input data-edit="prodotti" data-id="${p.id}" data-f="descrizione" value="${esc(p.descrizione)}" placeholder="Descrizione"><button class="sm dng" data-act="del" data-k="prodotti" data-id="${p.id}">Elimina</button></div>
    <div class="muted" style="margin-top:8px">Versioni del prodotto</div>
    <div class="chips">${p.versioni.map(v => `<span class="chip">${esc(v.nome)}<button title="Rimuovi" data-act="delver" data-id="${p.id}" data-v="${v.id}">✕</button></span>`).join('') || '<span class="muted">nessuna versione</span>'}</div>
    <form data-form="addver" data-id="${p.id}" class="row" style="margin:0"><input name="nome" placeholder="Nuova versione (es. 5.2.1)" required><button>Aggiungi versione</button></form>
  </div>`).join('') || '<p class="muted">Nessun prodotto censito.</p>'}`;
}
function viewConfig(){
  if(!state.prodotti.length || !state.clienti.length) return `<h2>Configurazioni cliente</h2><p class="muted">Censisci almeno un prodotto e un cliente per poter gestire le configurazioni.</p>`;
  if(!state.assoc.length) return `<h2>Configurazioni cliente</h2><p class="muted">Nessuna associazione prodotto-cliente presente. Vai su <b>Prodotti ↔ Clienti</b> per crearne alcune.</p>`;
  
  const sorted = [...state.assoc].sort((a, b) => {
    const pa = nm('prodotti', a.p).toLowerCase(), pb = nm('prodotti', b.p).toLowerCase();
    if(pa !== pb) return pa.localeCompare(pb);
    return nm('clienti', a.c).toLowerCase().localeCompare(nm('clienti', b.c).toLowerCase());
  });
  
  return `<h2>Configurazioni cliente</h2>
  <p class="muted">Per ogni associazione prodotto-cliente puoi censire la <b>versione installata</b> e le <b>note di configurazione</b> specifiche. CAM attivo su <b id="camcount">${state.assoc.filter(a => a.cam).length}</b> di ${state.assoc.length} associazioni.</p>
  <table><thead><tr><th>Prodotto</th><th>Cliente</th><th style="width:180px">Versione installata</th><th style="width:110px">CAM</th><th>Note di configurazione</th><th style="width:80px"></th></tr></thead><tbody>
  ${sorted.map(a => {
    const prod = state.prodotti.find(p => p.id === a.p);
    const versioni = prod ? prod.versioni : [];
    const verOpts = versioni.map(v => `<option value="${v.id}" ${v.id === a.versioneId ? 'selected' : ''}>${esc(v.nome)}</option>`).join('');
    return `<tr>
      <td><b>${esc(modLbl(a.p))}</b></td>
      <td>${esc(nm('clienti', a.c))}</td>
      <td><select data-config="versione" data-p="${a.p}" data-c="${a.c}"><option value="">— nessuna —</option>${verOpts}</select></td>
      <td><select data-config="cam" data-p="${a.p}" data-c="${a.c}" title="CAM attivo per questo prodotto / cliente"><option value="no" ${a.cam ? '' : 'selected'}>No</option><option value="si" ${a.cam ? 'selected' : ''}>Sì</option></select></td>
      <td><textarea data-config="note" data-p="${a.p}" data-c="${a.c}" placeholder="Note di configurazione…">${esc(a.note)}</textarea></td>
      <td><button class="sm dng" data-act="delassoc" data-p="${a.p}" data-c="${a.c}">Rimuovi</button></td>
    </tr>`;
  }).join('')}
  </tbody></table>`;
}

/* ---- Elenco query ---- */
function filteredQueries(){
  const f = ui.filters, t = f.text.trim().toLowerCase();
  const list = state.query.filter(q => {
    if(f.dbms && q.dbmsId !== f.dbms) return false;
    if(f.prodotto && !q.prodotti.includes(f.prodotto)) return false;
    if(f.cliente && !q.clienti.some(x => x.c === f.cliente)) return false;
    if(f.tipo === 'base' && q.baseId) return false;
    if(f.tipo === 'var' && !q.baseId) return false;
    // MODIFICA #14: Filtro per etichetta
    if(f.tag && !q.tags.some(tag => tag.id === f.tag)) return false;
    if(f.origine && (q.origine || '') !== f.origine) return false;
    if(t){
      const last = q.revisioni.find(r => r.n === maxRev(q));
      const hay = [q.titolo, q.author, authLbl(q.author), q.utilizzo, q.funzionalita, q.tabelle, q.viste, last ? last.sql : ''].join(' ').toLowerCase();
      if(!hay.includes(t)) return false;
    }
    return true;
  });
  const key = q => { const b = q.baseId ? state.query.find(x => x.id === q.baseId) : null; return (b ? b.titolo : q.titolo).toLowerCase() + (q.baseId ? '~1~' : '~0~') + q.titolo.toLowerCase(); };
  return list.sort((a, b) => key(a).localeCompare(key(b)));
}
function listRows(){
  const rows = filteredQueries();
  if(!rows.length) return '<tr><td colspan="7" class="muted">Nessuna query trovata.</td></tr>';
  return rows.map(q => {
    const base = q.baseId ? state.query.find(x => x.id === q.baseId) : null;
    const latest = maxRev(q);
    const defRev = q.revisioni.find(r => r.isDefault);
    let verHtml = `<span class="badge">v${latest || '–'}</span>`;
    if (defRev) {
        if (defRev.n === latest) {
            verHtml += ` <span class="badge var" title="Versione predefinita">⭐</span>`;
        } else {
            verHtml += ` <span class="badge" style="border-color:var(--ok);color:var(--ok)" title="Versione predefinita: v${defRev.n}">def: v${defRev.n}</span>`;
        }
    }
    const origHtml = q.origine ? `<span class="badge ${q.origine === 'workaround' ? 'bd-w' : 'bd-ok'}" title="Origine della query">${esc(origLbl(q.origine))}</span>` : '';
    // MODIFICA #14: Mostra etichette nella lista
    const tagsHtml = q.tags.map(tag => `<span class="badge tag tag-${tag.color}" title="${esc(tag.nome)}">${esc(tag.nome)}</span>`).join('');
    return `<tr data-act="openq" data-id="${q.id}"><td>${base ? '<span class="muted">↳ </span>' : ''}<b>${esc(q.titolo)}</b> ${base ? `<span class="badge var">variante di ${esc(base.titolo)}</span>` : ''}<br>${origHtml}${tagsHtml}</td>
    <td>${esc(nm('dbms', q.dbmsId))}</td><td>${q.prodotti.map(p => `<span class="badge">${esc(nm('prodotti', p))}</span>`).join('')}</td>
    <td>${[...new Set(q.clienti.map(x => x.c))].map(c => `<span class="badge">${esc(nm('clienti', c))}</span>`).join('')}</td><td>${verHtml}</td><td>${esc(authLbl(q.author))}</td><td>${fmt(q.aggiornata)}</td></tr>`;
  }).join('');
}
function viewList(){
  const f = ui.filters, opt = (arr, sel) => arr.map(x => `<option value="${x.id}" ${sel === x.id ? 'selected' : ''}>${esc(x.nome)}</option>`).join('');
  // MODIFICA #14: Raccogli tutte le etichette uniche
  const allTags = [];
  const tagMap = new Map();
  state.query.forEach(q => q.tags.forEach(t => {
    if(!tagMap.has(t.id)) tagMap.set(t.id, t);
  }));
  const tagOpts = [...tagMap.values()].map(t => `<option value="${t.id}" ${f.tag === t.id ? 'selected' : ''}>${esc(t.nome)}</option>`).join('');
  
  return `<h2>Query</h2>
  <div class="row"><input data-filter="text" placeholder="Cerca in titolo, utilizzo, funzionalità, tabelle, viste, SQL…" value="${esc(f.text)}" style="flex:2">
  <select data-filter="dbms"><option value="">Tutti i DBMS</option>${opt(state.dbms, f.dbms)}</select>
  <select data-filter="prodotto"><option value="">Tutti i prodotti</option>${opt(state.prodotti, f.prodotto)}</select>
  <select data-filter="cliente"><option value="">Tutti i clienti</option>${opt(state.clienti, f.cliente)}</select>
  <select data-filter="tipo"><option value="">Base e varianti</option><option value="base" ${f.tipo === 'base' ? 'selected' : ''}>Solo base</option><option value="var" ${f.tipo === 'var' ? 'selected' : ''}>Solo varianti</option></select>
  <select data-filter="origine"><option value="">Tutte le origini</option>${ORIGINI.filter(o => o[0]).map(([k, l]) => `<option value="${k}" ${f.origine === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
  ${tagOpts ? `<select data-filter="tag"><option value="">Tutte le etichette</option>${tagOpts}</select>` : ''}
  <button class="pri" data-act="newq">+ Nuova query</button></div>
  <table><thead><tr><th>Titolo</th><th>DBMS</th><th>Prodotti</th><th>Clienti</th><th>Ver.</th><th>Author</th><th>Aggiornata</th></tr></thead><tbody class="click" id="qrows">${listRows()}</tbody></table>`;
}

/* ---- Dettaglio query ---- */
function viewDetail(){
  const d = ui.draft, q = d.q, latest = maxRev(q), isOld = d.viewRev && d.viewRev !== latest;
  const bases = state.query.filter(x => !x.baseId && x.id !== q.id), hasVar = state.query.some(x => x.baseId === q.id);
  const base = q.baseId ? state.query.find(x => x.id === q.baseId) : null;
  const lockBtn = f => `<button type="button" class="lock ${q.lock[f] ? 'on' : ''}" data-act="lock" data-f="${f}" title="${q.lock[f] ? 'Campo bloccato: clicca per sbloccare' : 'Clicca per bloccare la compilazione'}">${q.lock[f] ? '🔒' : '🔓'}</button>`;
  const fld = ([f, l, t]) => (f === 'tabelle' || f === 'viste')
    ? `<div class="fld"><label>${l} <span class="muted" style="font-weight:400;font-size:11px">· automatico da intSQL</span></label><input name="${f}" value="${esc(q[f])}" readonly placeholder="si compila da solo in base alla classificazione intSQL" title="Campo in sola lettura: si aggiorna da solo con gli oggetti rilevati nel SQL e classificati in intSQL"></div>`
    : `<div class="fld"><label>${l} ${lockBtn(f)}</label>${t === 'textarea' ? `<textarea name="${f}" rows="3" ${q.lock[f] ? 'disabled' : ''}>${esc(q[f])}</textarea>` : `<input name="${f}" value="${esc(q[f])}" placeholder="separate da virgola" ${q.lock[f] ? 'disabled' : ''}>`}</div>`;
  const vOpts = state.prodotti.filter(p => q.prodotti.includes(p.id)).flatMap(p => p.versioni.map(v => ({id: v.id, label: p.nome + ' – ' + v.nome})));
  const validIds = new Set(vOpts.map(v => v.id));
  d.verProdIds = (d.verProdIds || []).filter(id => validIds.has(id));
  const selV = new Set(d.verProdIds);
  const vpHtml = vOpts.length
    ? `<details class="ms"><summary>${msLabel(selV.size, vOpts.length, 'versioni')}</summary><div class="menu">
        <label class="chk"><input type="checkbox" data-vpall> <i>Seleziona tutte</i></label>
        ${vOpts.map(v => `<label class="chk"><input type="checkbox" data-vp value="${v.id}" ${selV.has(v.id) ? 'checked' : ''}> ${esc(v.label)}</label>`).join('')}
      </div></details>`
    : '<span class="muted">Nessuna versione disponibile (associa prima prodotti con versioni).</span>';
  const variants = state.query.filter(x => x.baseId === q.id);
  
  // MODIFICA #14: Gestione etichette
  const tagsHtml = q.tags.map(tag => `<span class="chip tag-${tag.color}">${esc(tag.nome)}<button type="button" title="Rimuovi etichetta" data-act="rmtag" data-tagid="${tag.id}">✕</button></span>`).join('');
  
  return `<div class="bar"><button data-act="back">← Elenco query</button><span class="sp"></span>${d.isNew ? '' : '<button class="dng" data-act="delq">Elimina query</button>'}</div>
  <h2>${d.isNew ? 'Nuova ' + (q.baseId ? 'variante' : 'query') : esc(q.titolo || 'Query')}${base ? ` <span class="badge var">variante di ${esc(base.titolo)}</span>` : ''}</h2>
  <form id="qform" onsubmit="return false">
  <div class="card"><div class="grid">
    <div class="fld"><label>Titolo</label><input name="titolo" value="${esc(q.titolo)}" required></div>
    <div class="fld"><label>Tipologia DBMS</label><select name="dbmsId">${state.dbms.map(x => `<option value="${x.id}" ${x.id === q.dbmsId ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></div>
    <div class="fld"><label>Tipo</label><select name="baseId" ${hasVar ? 'disabled title="Ha varianti: non può diventare variante"' : ''}><option value="">Query base</option>${bases.map(b => `<option value="${b.id}" ${b.id === q.baseId ? 'selected' : ''}>Variante di: ${esc(b.titolo)}</option>`).join('')}</select></div>
    <div class="fld"><label>Origine della query</label><select name="origine">${ORIGINI.map(([k, l]) => `<option value="${k}" ${(q.origine || '') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="fld"><label>Author <span class="muted" style="font-weight:400;font-size:11px">· chi inserisce la query</span></label>${authorField(q)}</div>
    <div class="fld"><label>Inserita il</label><input readonly value="${esc(fmt(q.creata))}"></div>
    ${FIELDS.map(fld).join('')}
  </div></div>
  
  <!-- MODIFICA #14: Sezione etichette -->
  <h3>Etichette</h3>
  <div class="card">
    <div class="row" style="margin-bottom:6px">
      <input name="newTag" placeholder="Nome etichetta…" style="flex:1">
      <select name="tagColor" style="flex:0 0 150px">
        ${TAG_COLORS.map(c => `<option value="${c}">${c}</option>`).join('')}
      </select>
      <button type="button" class="pri" data-act="addtag">Aggiungi</button>
    </div>
    <div class="chips">${tagsHtml || '<span class="muted">Nessuna etichetta.</span>'}</div>
  </div>
  
  <h3>Prodotti e clienti associati</h3>
  <div class="card">
    <div class="row" style="margin-bottom:6px">
      <select name="selP" data-dq="selp"><option value="">Seleziona prodotto…</option>${state.prodotti.map(p => `<option value="${p.id}" ${p.id === d.selP ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}</select>
      ${(() => { const cs = state.clienti.filter(c => state.assoc.some(a => a.p === d.selP && a.c === c.id)), sel = new Set(q.clienti.filter(x => x.p === d.selP).map(x => x.c));
        return `<details class="ms" ${d.selP ? '' : 'data-off'}><summary data-total="${cs.length}">${msLabel(sel.size, cs.length, 'clienti')}</summary><div class="menu">
        ${cs.length ? `<label class="chk"><input type="checkbox" data-selall> <i>Seleziona tutti</i></label>` + cs.map(c => `<label class="chk"><input type="checkbox" data-selc value="${c.id}" ${sel.has(c.id) ? 'checked' : ''}> ${esc(c.nome)}</label>`).join('') : '<span class="muted">Nessun cliente associato al prodotto</span>'}</div></details>`; })()}
      <button type="button" class="pri" data-act="addassoc">Applica</button>
    </div>
    ${d.selP && !state.assoc.some(a => a.p === d.selP) ? '<div class="muted" style="margin-bottom:6px">Nessun cliente associato a questo prodotto (vedi "Prodotti ↔ Clienti").</div>' : ''}
    ${q.prodotti.map(pid => `<div style="margin-top:6px"><span class="chip"><b>${esc(nm('prodotti', pid))}</b><button type="button" title="Rimuovi prodotto e relativi clienti" data-act="rmprod" data-p="${pid}">✕</button></span>
      ${q.clienti.filter(x => x.p === pid).map(x => `<span class="chip">${esc(nm('clienti', x.c))}<button type="button" title="Rimuovi cliente" data-act="rmcli" data-p="${pid}" data-c="${x.c}">✕</button></span>`).join(' ')}</div>`).join('') || '<span class="muted">Nessun prodotto/cliente associato.</span>'}
  </div>
  <h3>Codice SQL ${lockBtn('sql')} ${d.viewRev ? `<span class="badge">versione ${d.viewRev}${isOld ? ' (storica)' : ''}</span>` : '<span class="badge">nuova</span>'}</h3>
  <div class="card">
    <div class="row"><label style="flex:0 0 auto;font-weight:600;font-size:13px">Versioni prodotto:</label>${vpHtml}<input name="note" placeholder="Note di questa versione (cosa cambia)" value="${esc(d.note)}" style="flex:2"></div>
    <div class="bar" style="margin-top:0"><button type="button" class="sm" data-act="upper">Parole chiave MAIUSCOLE</button><button type="button" class="sm" data-act="copy">Copia SQL</button></div>
    <div class="ed">
      <pre id="gut">1</pre>
      <textarea name="sql" id="sql" spellcheck="false" placeholder="SELECT ..." ${q.lock.sql ? 'disabled' : ''}>${esc(d.sql)}</textarea>
    </div>
    <!-- MODIFICA #5: Area warning validazione SQL -->
    <div id="sqlWarnings"></div>
  </div>
  <div class="bar">
    <button class="pri" type="button" data-act="saveq">${isOld ? 'Salva solo dati scheda' : (latest ? `Salva (aggiorna v${latest})` : 'Salva')}</button>
    ${latest ? `<button type="button" data-act="saveq-new">Salva come nuova versione (v${latest + 1})</button>` : ''}
  </div>
  </form>
  ${intPanel()}
  ${base ? `<h3>SQL della query base (v${maxRev(base)})</h3><div class="sqlview">${esc((base.revisioni.find(r => r.n === maxRev(base)) || {}).sql || '')}</div>` : ''}
  ${!d.isNew && !q.baseId ? `<h3>Varianti (${variants.length})</h3><div class="card">
    ${variants.map(v => `<div class="row" style="margin-bottom:4px"><span><b>${esc(v.titolo)}</b> <span class="muted">· ${esc(nm('dbms', v.dbmsId))} · v${maxRev(v)}</span></span><button class="sm" data-act="openq" data-id="${v.id}" style="flex:0">Apri</button></div>`).join('') || '<span class="muted">Nessuna variante.</span>'}
    <div class="bar" style="margin-bottom:0"><button data-act="newvar">+ Nuova variante di questa query</button></div></div>` : ''}
  ${!d.isNew ? (() => { const ps = state.procedure.filter(x => x.queryIds.includes(q.id)); return `<h3>Procedure collegate (${ps.length})</h3><div class="card">
    ${ps.map(x => `<div class="row" style="margin-bottom:4px"><span><b>${esc(x.titolo)}</b></span><button class="sm" data-act="openproc" data-id="${x.id}" style="flex:0">Apri</button></div>`).join('') || '<span class="muted">Nessuna procedura collegata (il collegamento si crea dalla scheda della procedura).</span>'}</div>`; })() : ''}
  ${q.revisioni.length ? `<h3>Storico versioni</h3><table><thead><tr><th>Ver.</th><th>Default</th><th>Data</th><th>Versioni prodotto</th><th>Note</th><th></th></tr></thead><tbody>
    ${[...q.revisioni].sort((a, b) => b.n - a.n).map(r => {
      const allV = state.prodotti.flatMap(p => p.versioni.map(v => ({id: v.id, l: p.nome + ' – ' + v.nome})));
      const vs = (r.verProdIds || []).map(id => allV.find(x => x.id === id)).filter(Boolean);
      const isDef = !!r.isDefault;
      const isLatest = r.n === latest;
      const bgStyle = isDef ? 'background:var(--ok-bg);' : (isLatest ? 'background:var(--warn-bg);' : '');
      return `<tr style="${bgStyle}"><td><b>v${r.n}</b>${r.autore ? ` <span class="badge bd-w" title="Creata automaticamente da ${esc(r.autore)}">autore: ${esc(r.autore)}</span>` : ''}${isLatest ? ' <span class="badge">corrente</span>' : ''}${r.n === d.viewRev ? ' <span class="badge var">aperta</span>' : ''}</td>
      <td style="text-align:center"><button class="sm" data-act="toggledef" data-n="${r.n}" title="${isDef ? 'Rimuovi come predefinita' : 'Imposta come versione predefinita'}" style="font-size:16px;padding:0 4px;background:none;border:none;cursor:pointer">${isDef ? '⭐' : '☆'}</button></td>
      <td>${fmt(r.data)}</td><td>${vs.map(v => `<span class="badge">${esc(v.l)}</span>`).join(' ') || '<span class="muted">—</span>'}</td><td>${esc(r.note)}</td>
      <td style="white-space:nowrap"><button class="sm" data-act="rev" data-n="${r.n}">Carica</button> <button class="sm" data-act="diffrev" data-n="${r.n}" title="Confronta con la versione precedente">Diff</button> ${q.revisioni.length > 1 ? `<button class="sm dng" data-act="delrev" data-n="${r.n}">Elimina</button>` : ''}</td></tr>`; }).join('')}
  </tbody></table>` : ''}
  ${diffPanel()}`;
}

/* ---- Diff SQL ---- */
let diffT;
function diffSources(){
  const d = ui.draft, q = d.q, out = [];
  [...q.revisioni].sort((a, b) => a.n - b.n).forEach(r => out.push({k: 'r' + r.n, l: 'v' + r.n + (r.n === maxRev(q) ? ' (corrente)' : '') + (r.isDefault ? ' ⭐' : '') + ' · ' + fmt(r.data), sql: r.sql || ''}));
  const base = q.baseId ? state.query.find(x => x.id === q.baseId) : null;
  if(base){ const br = base.revisioni.find(r => r.n === maxRev(base)); if(br) out.push({k: 'base', l: 'Query base "' + base.titolo + '" (v' + br.n + ')', sql: br.sql || ''}); }
  // altre query dello stesso gruppo: le varianti (se questa è la base) o le varianti sorelle (se questa è una variante)
  const group = q.baseId ? state.query.filter(x => x.baseId === q.baseId && x.id !== q.id) : state.query.filter(x => x.baseId === q.id);
  group.sort((a, b) => a.titolo.toLowerCase().localeCompare(b.titolo.toLowerCase())).forEach(x => {
    const xr = x.revisioni.find(r => r.n === maxRev(x));
    if(xr) out.push({k: 'q' + x.id, l: 'Variante "' + x.titolo + '" · ' + nm('dbms', x.dbmsId) + ' (v' + xr.n + ')', sql: xr.sql || ''});
  });
  const ta = $('#sql');
  out.push({k: 'draft', l: 'Editor (testo attuale)', sql: ta ? ta.value : (d.sql || '')});
  return out;
}
function diffPanel(){
  const d = ui.draft, src = diffSources();
  if(src.length < 2) return '';
  const keys = src.map(s => s.k);
  if(!keys.includes(d.cmpA) || !keys.includes(d.cmpB)){
    const revs = src.filter(s => s.k[0] === 'r');
    if(revs.length >= 2){ d.cmpA = revs[revs.length - 2].k; d.cmpB = revs[revs.length - 1].k; }
    else if(revs.length === 1){ d.cmpA = revs[0].k; d.cmpB = 'draft'; }
    else { d.cmpA = keys.includes('base') ? 'base' : keys[0]; d.cmpB = 'draft'; }
  }
  const o = ui.diffOpt, opt = sel => src.map(s => `<option value="${s.k}" ${s.k === sel ? 'selected' : ''}>${esc(s.l)}</option>`).join('');
  return `<h3 id="diffpanel">Confronto SQL (diff)</h3><div class="card">
    <div class="row"><div class="fld"><label>Da (precedente)</label><select data-diff="A">${opt(d.cmpA)}</select></div>
    <button type="button" data-act="diffswap" title="Inverti i due lati" style="flex:0 0 auto;min-width:0;align-self:flex-end">⇄</button>
    <div class="fld"><label>A (successivo)</label><select data-diff="B">${opt(d.cmpB)}</select></div></div>
    <div class="row" style="margin-bottom:8px">
      <label class="chk"><input type="checkbox" data-diffopt="ws" ${o.ws ? 'checked' : ''}> Ignora spazi e rientri</label>
      <label class="chk"><input type="checkbox" data-diffopt="cs" ${o.cs ? 'checked' : ''}> Ignora maiuscole/minuscole</label>
      <label class="chk"><input type="checkbox" data-diffopt="all" ${o.all ? 'checked' : ''}> Mostra anche le righe invariate</label>
    </div>
    <div id="diffsum" style="margin-bottom:6px;font-weight:600"></div><div id="diffout" style="overflow:auto"></div></div>`;
}
function updateDiff(){
  const out = $('#diffout'); if(!out || !ui.draft) return;
  const d = ui.draft, src = diffSources(), A = src.find(s => s.k === d.cmpA), B = src.find(s => s.k === d.cmpB);
  if(!A || !B){ out.innerHTML = ''; return; }
  const r = buildDiff(A.sql, B.sql, ui.diffOpt);
  $('#diffsum').innerHTML = r.summary; out.innerHTML = r.html;
}
// LCS su array di stringhe: restituisce [{t:'=',i,j} | {t:'-',i} | {t:'+',j}]
function lcsDiff(a, b){
  const n = a.length, m = b.length;
  let s = 0; while(s < n && s < m && a[s] === b[s]) s++;
  let e = 0; while(e < n - s && e < m - s && a[n - 1 - e] === b[m - 1 - e]) e++;
  const N = n - s - e, M = m - s - e, ops = [];
  for(let i = 0; i < s; i++) ops.push({t: '=', i, j: i});
  if(N * M > 4e6){
    for(let i = 0; i < N; i++) ops.push({t: '-', i: s + i});
    for(let j = 0; j < M; j++) ops.push({t: '+', j: s + j});
  } else {
    const dp = Array.from({length: N + 1}, () => new Uint32Array(M + 1));
    for(let i = N - 1; i >= 0; i--) for(let j = M - 1; j >= 0; j--)
      dp[i][j] = a[s + i] === b[s + j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    let i = 0, j = 0;
    while(i < N && j < M){
      if(a[s + i] === b[s + j]){ ops.push({t: '=', i: s + i, j: s + j}); i++; j++; }
      else if(dp[i + 1][j] >= dp[i][j + 1]){ ops.push({t: '-', i: s + i}); i++; }
      else { ops.push({t: '+', j: s + j}); j++; }
    }
    while(i < N){ ops.push({t: '-', i: s + i}); i++; }
    while(j < M){ ops.push({t: '+', j: s + j}); j++; }
  }
  for(let k = 0; k < e; k++) ops.push({t: '=', i: n - e + k, j: m - e + k});
  return ops;
}
function inlineDiff(a, b){
  const re = /\s+|\w+|[^\w\s]/g, ta = a.match(re) || [], tb = b.match(re) || [];
  let l = '', r = '';
  lcsDiff(ta, tb).forEach(o => {
    if(o.t === '='){ l += esc(ta[o.i]); r += esc(tb[o.j]); }
    else if(o.t === '-') l += `<mark class="dl">${esc(ta[o.i])}</mark>`;
    else r += `<mark class="ad">${esc(tb[o.j])}</mark>`;
  });
  return [l, r];
}
function buildDiff(aTxt, bTxt, opt){
  const al = String(aTxt).split(/\r?\n/), bl = String(bTxt).split(/\r?\n/);
  const norm = l => { let s = l; if(opt.ws) s = s.trim().replace(/\s+/g, ' '); if(opt.cs) s = s.toLowerCase(); return s; };
  const ops = lcsDiff(al.map(norm), bl.map(norm)), rows = [];
  let add = 0, del = 0, chg = 0, k = 0;
  while(k < ops.length){
    if(ops[k].t === '='){ rows.push({t: 'eq', l: ops[k].i, r: ops[k].j, lh: esc(al[ops[k].i]), rh: esc(bl[ops[k].j])}); k++; continue; }
    const dels = [], adds = [];
    while(k < ops.length && ops[k].t !== '='){ (ops[k].t === '-' ? dels : adds).push(ops[k]); k++; }
    const p = Math.min(dels.length, adds.length);
    for(let x = 0; x < p; x++){ const [lh, rh] = inlineDiff(al[dels[x].i], bl[adds[x].j]); rows.push({t: 'chg', l: dels[x].i, r: adds[x].j, lh, rh}); chg++; }
    for(let x = p; x < dels.length; x++){ rows.push({t: 'del', l: dels[x].i, lh: esc(al[dels[x].i])}); del++; }
    for(let x = p; x < adds.length; x++){ rows.push({t: 'add', r: adds[x].j, rh: esc(bl[adds[x].j])}); add++; }
  }
  if(!chg && !add && !del){
    const same = aTxt === bTxt;
    return {summary: '<span class="muted">' + (same ? 'Nessuna differenza: i due testi sono identici.' : 'Nessuna differenza rilevante con le opzioni scelte.') + '</span>', html: ''};
  }
  const CTX = 3, vis = new Array(rows.length).fill(!!opt.all);
  if(!opt.all) rows.forEach((r, i) => { if(r.t !== 'eq') for(let x = Math.max(0, i - CTX); x <= Math.min(rows.length - 1, i + CTX); x++) vis[x] = true; });
  const cell = (n, h) => `<td class="n">${n === undefined ? '' : n + 1}</td><td class="c">${h === undefined ? '' : (h === '' ? '&#8203;' : h)}</td>`;
  let html = '<table class="diff"><colgroup><col style="width:44px"><col><col style="width:44px"><col></colgroup><tbody>', i = 0;
  while(i < rows.length){
    if(!vis[i]){ let j = i; while(j < rows.length && !vis[j]) j++; html += `<tr class="skip"><td colspan="4">⋯ ${j - i} righe invariate ⋯</td></tr>`; i = j; continue; }
    const r = rows[i]; html += `<tr class="${r.t}">${cell(r.l, r.lh)}${cell(r.r, r.rh)}</tr>`; i++;
  }
  html += '</tbody></table>';
  const parts = [];
  if(chg) parts.push(chg + ' modificat' + (chg > 1 ? 'e' : 'a'));
  if(add) parts.push('<span style="color:var(--ok)">+' + add + ' aggiunt' + (add > 1 ? 'e' : 'a') + '</span>');
  if(del) parts.push('<span style="color:var(--err)">−' + del + ' rimoss' + (del > 1 ? 'e' : 'a') + '</span>');
  return {summary: 'Righe: ' + parts.join(' · '), html};
}

/* ---- Procedure ---- */
function filteredProc(){
  const f = ui.pfilters, t = f.text.trim().toLowerCase();
  return state.procedure.filter(p => {
    if(f.prodotto && !p.prodotti.includes(f.prodotto)) return false;
    if(f.cliente && !p.clienti.some(x => x.c === f.cliente)) return false;
    if(t && ![p.titolo, p.descrizione, p.passi, p.note].join(' ').toLowerCase().includes(t)) return false;
    return true;
  }).sort((a, b) => a.titolo.toLowerCase().localeCompare(b.titolo.toLowerCase()));
}
function procRows(){
  const rows = filteredProc();
  if(!rows.length) return '<tr><td colspan="5" class="muted">Nessuna procedura trovata.</td></tr>';
  return rows.map(p => `<tr data-act="openp" data-id="${p.id}"><td><b>${esc(p.titolo)}</b>${p.descrizione ? `<br><span class="muted">${esc(p.descrizione)}</span>` : ''}</td>
    <td>${p.prodotti.map(x => `<span class="badge">${esc(nm('prodotti', x))}</span>`).join('')}</td>
    <td>${[...new Set(p.clienti.map(x => x.c))].map(c => `<span class="badge">${esc(nm('clienti', c))}</span>`).join('')}</td>
    <td>${p.queryIds.map(id => state.query.find(q => q.id === id)).filter(Boolean).map(q => `<span class="badge">${esc(q.titolo)}</span>`).join('')}</td>
    <td>${fmt(p.aggiornata)}</td></tr>`).join('');
}
function viewProcList(){
  const f = ui.pfilters, opt = (arr, sel) => arr.map(x => `<option value="${x.id}" ${sel === x.id ? 'selected' : ''}>${esc(x.nome)}</option>`).join('');
  return `<h2>Procedure</h2>
  <div class="row"><input data-pfilter="text" placeholder="Cerca in titolo, descrizione, passi, note…" value="${esc(f.text)}" style="flex:2">
  <select data-pfilter="prodotto"><option value="">Tutti i prodotti</option>${opt(state.prodotti, f.prodotto)}</select>
  <select data-pfilter="cliente"><option value="">Tutti i clienti</option>${opt(state.clienti, f.cliente)}</select>
  <button class="pri" data-act="newp">+ Nuova procedura</button></div>
  <table><thead><tr><th>Titolo</th><th>Prodotti</th><th>Clienti</th><th>Query collegate</th><th>Aggiornata</th></tr></thead><tbody class="click" id="prows">${procRows()}</tbody></table>`;
}
function viewProcDetail(){
  const d = ui.pdraft, p = d.p;
  const linked = p.queryIds.map(id => state.query.find(q => q.id === id)).filter(Boolean);
  const avail = state.query.filter(q => !p.queryIds.includes(q.id)).sort((a, b) => a.titolo.toLowerCase().localeCompare(b.titolo.toLowerCase()));
  const cs = state.clienti.filter(c => state.assoc.some(a => a.p === d.selP && a.c === c.id));
  const sel = new Set(p.clienti.filter(x => x.p === d.selP).map(x => x.c));
  return `<div class="bar"><button data-act="pback">← Elenco procedure</button><span class="sp"></span>${d.isNew ? '' : '<button class="dng" data-act="delp">Elimina procedura</button>'}</div>
  <h2>${d.isNew ? 'Nuova procedura' : esc(p.titolo || 'Procedura')}</h2>
  <form id="pform" onsubmit="return false">
  <div class="card">
    <div class="fld"><label>Titolo</label><input name="titolo" value="${esc(p.titolo)}" required></div>
    <div class="fld" style="margin-top:12px"><label>Descrizione breve</label><input name="descrizione" value="${esc(p.descrizione)}"></div>
    <div class="fld" style="margin-top:12px"><label>Passi / testo della procedura</label><textarea name="passi" rows="12" placeholder="1. …&#10;2. …">${esc(p.passi)}</textarea></div>
    <div class="fld" style="margin-top:12px"><label>Note</label><textarea name="note" rows="3">${esc(p.note)}</textarea></div>
  </div>
  <h3>Prodotti e clienti associati</h3>
  <div class="card">
    <div class="row" style="margin-bottom:6px">
      <select name="selP" data-dq="pselp"><option value="">Seleziona prodotto…</option>${state.prodotti.map(x => `<option value="${x.id}" ${x.id === d.selP ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select>
      <details class="ms" ${d.selP ? '' : 'data-off'}><summary data-total="${cs.length}">${msLabel(sel.size, cs.length, 'clienti')}</summary><div class="menu">
        ${cs.length ? `<label class="chk"><input type="checkbox" data-selall> <i>Seleziona tutti</i></label>` + cs.map(c => `<label class="chk"><input type="checkbox" data-selc value="${c.id}" ${sel.has(c.id) ? 'checked' : ''}> ${esc(c.nome)}</label>`).join('') : '<span class="muted">Nessun cliente associato al prodotto</span>'}</div></details>
      <button type="button" class="pri" data-act="paddassoc">Applica</button>
    </div>
    ${d.selP && !state.assoc.some(a => a.p === d.selP) ? '<div class="muted" style="margin-bottom:6px">Nessun cliente associato a questo prodotto (vedi "Prodotti ↔ Clienti").</div>' : ''}
    ${p.prodotti.map(pid => `<div style="margin-top:6px"><span class="chip"><b>${esc(nm('prodotti', pid))}</b><button type="button" title="Rimuovi prodotto e relativi clienti" data-act="prmprod" data-p="${pid}">✕</button></span>
      ${p.clienti.filter(x => x.p === pid).map(x => `<span class="chip">${esc(nm('clienti', x.c))}<button type="button" title="Rimuovi cliente" data-act="prmcli" data-p="${pid}" data-c="${x.c}">✕</button></span>`).join(' ')}</div>`).join('') || '<span class="muted">Nessun prodotto/cliente associato.</span>'}
  </div>
  <h3>Query collegate</h3>
  <div class="card">
    <div class="row" style="margin-bottom:6px">
      <select name="selQ"><option value="">Seleziona query…</option>${avail.map(q => `<option value="${q.id}">${esc(q.titolo)} · ${esc(nm('dbms', q.dbmsId))}</option>`).join('')}</select>
      <button type="button" class="pri" data-act="paddq">Collega</button>
    </div>
    <div class="chips">${linked.map(q => `<span class="chip"><b>${esc(q.titolo)}</b> <span class="muted">· ${esc(nm('dbms', q.dbmsId))}</span><button type="button" title="Apri query" style="color:var(--pri)" data-act="pgoq" data-id="${q.id}">↗</button><button type="button" title="Scollega" data-act="prmq" data-id="${q.id}">✕</button></span>`).join('') || '<span class="muted">Nessuna query collegata.</span>'}</div>
  </div>
  <div class="bar"><button class="pri" type="button" data-act="savep">Salva</button></div>
  </form>`;
}

