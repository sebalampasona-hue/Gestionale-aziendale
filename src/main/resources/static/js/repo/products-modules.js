'use strict';
/* ================= v1.9.1 Prodotti/Moduli, repository oggetti, integrazioni, middleware ================= */
const STATI_BUG = ['Aperto', 'In analisi', 'Risolto', 'Chiuso'];
const GRAV = ['Bassa', 'Media', 'Alta', 'Bloccante'];
const OG_TABS = ['trigdb', 'job', 'procdb', 'js', 'funcdb'];
// owner: 'prod' = prodotti (Repository DB) · 'mw' = middleware (Repository integrazioni)
// campo: [chiave, etichetta, tipo (text|area|sel|date), opzioni (sel), segnaposto, righe (area)]
const REPO = {
  trigdb: {lbl: 'Trigger', ico: '⚡', nav: 'trigdb', db: true, nuova: 'Nuovo trigger', code: 'Codice del trigger',
    fields: [['tabella', 'Tabella / vista', 'text'], ['schema', 'Schema', 'text'], ['momento', 'Momento', 'sel', ['BEFORE', 'AFTER', 'INSTEAD OF']], ['eventi', 'Eventi', 'text', null, 'es. INSERT OR UPDATE']], cols: ['tabella', 'momento', 'eventi']},
  job: {lbl: 'Job applicativi', ico: '⏱️', nav: 'job', nuova: 'Nuovo job applicativo', code: 'Codice / script del job',
    fields: [['tipoJob', 'Tipo di job', 'sel', ['Job applicativo', 'Oracle Scheduler / DBMS_JOB', 'Cron / task di sistema', 'Mirth', 'Altro']], ['schedulazione', 'Schedulazione', 'text', null, 'es. ogni notte alle 02:00'], ['classe', 'Classe / plugin', 'text'], ['parametri', 'Parametri', 'area', null, '', 3]], cols: ['tipoJob', 'schedulazione']},
  procdb: {lbl: 'Procedure DB', ico: '⚙️', nav: 'procdb', db: true, nuova: 'Nuova procedura DB', code: 'Codice della procedura (PL/SQL, T-SQL, PL/pgSQL…)',
    fields: [['schema', 'Schema / Package', 'text'], ['parametri', 'Parametri', 'area', null, 'es. p_id IN NUMBER, p_esito OUT VARCHAR2', 3]], cols: ['schema']},
  js: {lbl: 'JavaScript', ico: '📜', nav: 'js', nuova: 'Nuovo script JavaScript', code: 'Codice JavaScript',
    fields: [['ambito', 'Ambito', 'sel', ['Client / browser', 'Plugin applicativo', 'Lato server', 'Altro']], ['posizione', 'Plugin / file', 'text', null, 'es. nome plugin o percorso del file']], cols: ['ambito', 'posizione']},
  funcdb: {lbl: 'Funzioni DB', ico: 'ƒ', nav: 'funcdb', db: true, nuova: 'Nuova funzione DB', code: 'Codice della funzione',
    fields: [['schema', 'Schema / Package', 'text'], ['ritorna', 'Tipo restituito', 'text'], ['parametri', 'Parametri', 'area', null, 'es. p_data DATE, p_id NUMBER', 3]], cols: ['schema', 'ritorna']},
  stili: {lbl: 'Fogli di stile', ico: '🎨', nav: 'stili', owner: 'mw', nuova: 'Nuovo foglio di stile', code: 'Contenuto del foglio di stile',
    fields: [['tipo', 'Tipo', 'sel', ['XSL / XSLT', 'CSS', 'Altro']], ['uso', 'Dove è usato', 'text', null, 'es. trasformazione messaggio, stampa referto']], cols: ['tipo', 'uso']},
  canali: {lbl: 'Canali', ico: '🔌', nav: 'canali', owner: 'mw', nuova: 'Nuovo canale', code: 'Script / trasformazione del canale',
    fields: [['direzione', 'Direzione', 'sel', ['Entrata', 'Uscita', 'Bidirezionale']], ['stato', 'Stato', 'sel', ['Attivo', 'Disattivo', 'In sviluppo']], ['sorgente', 'Sorgente', 'text'], ['destinazione', 'Destinazione', 'text']], cols: ['direzione', 'stato', 'sorgente', 'destinazione']},
  // v1.21: export XML dei canali Mirth Connect, conservato così com'è e riscaricabile per reimportarlo in Mirth (js/repo/mirth.js)
  mirth: {lbl: 'Export canali Mirth', ico: '📤', nav: 'mirth', owner: 'mw', nuova: 'Nuovo export di canale', code: 'XML dell\'export del canale (Mirth Connect)',
    fields: [['channelId', 'ID canale Mirth (dall\'XML)', 'text', null, 'letto dall\'XML', 0, true], ['versioneMirth', 'Versione Mirth dell\'export (dall\'XML)', 'text', null, 'letta dall\'XML', 0, true], ['revisione', 'Revisione del canale (dall\'XML)', 'text', null, 'letta dall\'XML', 0, true],
      ['sorgente', 'Connettore sorgente (dall\'XML)', 'text', null, 'letto dall\'XML', 0, true], ['destinazioni', 'Connettori di destinazione (dall\'XML)', 'text', null, 'letti dall\'XML', 0, true], ['stato', 'Stato', 'sel', ['Attivo', 'Disattivo', 'In sviluppo']],
      ['nomeFile', 'Nome file', 'text', null, 'nome del file XML scaricato']], cols: ['versioneMirth', 'sorgente', 'destinazioni', 'stato']},
  analisi: {lbl: 'Analisi codice', ico: '🧭', nav: 'analisi', single: true, links: true, nodesc: true, nuova: 'Nuova analisi', code: 'Codice analizzato / stack trace',
    fields: [['bug', 'Bug / ticket', 'text', null, 'es. BUG-1234'], ['stato', 'Stato', 'sel', STATI_BUG], ['gravita', 'Gravità', 'sel', GRAV], ['data', 'Data analisi', 'date'],
      ['sintomo', 'Sintomo / descrizione del bug', 'area', null, '', 4], ['analisi', 'Analisi', 'area', null, 'Cosa è stato verificato, ipotesi, evidenze…', 10],
      ['causa', 'Causa radice', 'area', null, '', 4], ['soluzione', 'Soluzione / workaround', 'area', null, '', 4]], cols: ['bug', 'stato']}
};
const padreNm = p => ((state.anaProd.find(x => x.id === p.padreId)) || {}).nome || '';
const isPhase = id => { const p = state.prodotti.find(x => x.id === id); return !!(p && p.phaseOut); };
const modLbl = id => { const p = state.prodotti.find(x => x.id === id); if(!p) return '—'; return (p.padreId && p.padreId !== 'nd' ? padreNm(p) + ' › ' : '') + p.nome + (isPhase(id) ? ' (phase out)' : ''); };
const OW = {
  prod: {list: () => state.prodotti, assoc: () => state.assoc, lbl: 'Prodotti', sel: 'Seleziona prodotto…', all: 'Tutti i prodotti', name: modLbl},
  mw: {list: () => state.middleware, assoc: () => state.assocMw, lbl: 'Middleware', sel: 'Seleziona middleware…', all: 'Tutti i middleware', name: id => nm('middleware', id)}
};
const ow = C => OW[C.owner || 'prod'];
const fLabel = (t, k) => ((REPO[t].fields.find(f => f[0] === k)) || [k, k])[1].replace(/ \(dall'XML\)$/, '');
const verNm = (W, pid, vid) => (((W.list().find(p => p.id === pid) || {versioni: []}).versioni.find(v => v.id === vid)) || {}).nome || '';
const repoTipoLbl = t => t === 'query' ? 'Query' : (REPO[t] ? REPO[t].lbl : t);
function repoGo(t){ ui.view = REPO[t].nav; if(REPO[t].nav === 'oggetti') ui.ogTab = t; }

function newRepo(t){
  const C = REPO[t], o = {id: uid(), titolo: '', descrizione: '', codice: '', note: '', prodotti: [], clienti: [], versioni: [], links: [],
    dbmsId: C.db ? (state.dbms[0] || {}).id || '' : '', prodottoId: '', clienteId: '', versioneId: '', creata: Date.now(), aggiornata: Date.now()};
  C.fields.forEach(f => { o[f[0]] = f[2] === 'date' ? new Date().toISOString().slice(0, 10) : (f[0] === 'stato' ? f[3][0] : ''); });
  return o;
}
function openRepo(t, o, isNew){ ui.rdraft = {t, o, isNew, selP: ''}; if(t === 'stili') svOpenDraft(ui.rdraft); ui.view = 'rdetail'; render(); window.scrollTo(0, 0); }
function syncRepo(){
  const f = $('#rform'); if(!f || !ui.rdraft) return; const o = ui.rdraft.o, el = f.elements;
  ['titolo', 'descrizione', 'codice', 'note', 'dbmsId', 'prodottoId', 'clienteId', 'versioneId'].concat(REPO[ui.rdraft.t].fields.map(x => x[0]))
    .forEach(n => { if(el[n] && el[n].value !== undefined) o[n] = el[n].value; });
  svSyncDraft();
}
function saveRepo(asNew){
  syncRepo(); const d = ui.rdraft, o = d.o;
  if(d.t === 'mirth' && !mirthBeforeSave(o)) return;
  if(!o.titolo.trim()){ toast('Il titolo è obbligatorio'); return; }
  o.aggiornata = Date.now();
  const prev = state.repo[d.t].find(x => x.id === o.id);
  if(d.t === 'stili'){ o.msgProva = JSON.parse(JSON.stringify(prev ? prev.msgProva || [] : o.msgProva || [])); if(!svApply(asNew === true)) return; }
  else if(prev && prev.autore && prev.codice.replace(/\r\n/g, '\n') !== o.codice.replace(/\r\n/g, '\n')) o.autore = '';
  const copy = JSON.parse(JSON.stringify(o)), L = state.repo[d.t], i = L.findIndex(x => x.id === o.id);
  if(i >= 0) L[i] = copy; else L.push(copy);
  logAct(d.isNew ? REPO[d.t].ico : '✏️', REPO[d.t].lbl + (d.isNew ? ': aggiunto «' : ': modificato «') + o.titolo + '»', '', 'repo', o.id);
  d.isNew = false; if(d.t === 'stili'){ if(asNew === true || !svViewed(d) || svViewed(d) === svLatest(o)) svOpenDraft(d); o.codice = (svViewed(d) || {codice: o.codice}).codice; }
  commit(); render(); toast('Salvato');
}
function filteredRepo(t){
  const f = ui.rfilters[t] || (ui.rfilters[t] = {text: '', prodotto: '', cliente: '', dbms: ''}), C = REPO[t], q = f.text.trim().toLowerCase();
  return state.repo[t].filter(o => {
    if(f.dbms && o.dbmsId !== f.dbms) return false;
    if(f.prodotto && !(C.single ? o.prodottoId === f.prodotto : o.prodotti.includes(f.prodotto))) return false;
    if(f.cliente && !(C.single ? o.clienteId === f.cliente : o.clienti.some(x => x.c === f.cliente))) return false;
    if(q && ![o.titolo, o.descrizione, o.codice, o.note].concat(C.fields.map(x => o[x[0]])).join(' ').toLowerCase().includes(q)) return false;
    return true;
  }).sort((a, b) => a.titolo.toLowerCase().localeCompare(b.titolo.toLowerCase()));
}
function repoRows(t){
  const C = REPO[t], W = ow(C), rows = filteredRepo(t), n = 5 + C.cols.length + (C.db ? 1 : 0) + (t === 'mirth' ? 1 : 0);
  if(!rows.length) return `<tr><td colspan="${n}" class="muted">Nessun elemento trovato.</td></tr>`;
  return rows.map(o => `<tr data-act="openr" data-t="${t}" data-id="${o.id}"><td><b>${esc(o.titolo)}</b>${t === 'stili' && svLatest(o) ? ` <span class="badge">v${svLatest(o).n}</span>` : ''}${o.autore ? ` <span class="badge bd-w">autore: ${esc(o.autore)}</span>` : ''}${!C.nodesc && o.descrizione ? `<br><span class="muted">${esc(o.descrizione)}</span>` : ''}</td>
    ${C.cols.map(k => `<td>${k === 'stato' && o[k] ? `<span class="badge ${o[k] === 'Risolto' || o[k] === 'Chiuso' || o[k] === 'Attivo' ? 'bd-ok' : 'bd-w'}">${esc(o[k])}</span>` : esc(o[k] || '')}</td>`).join('')}
    ${C.db ? `<td>${esc(nm('dbms', o.dbmsId))}</td>` : ''}
    ${C.single
      ? `<td>${esc(o.prodottoId ? modLbl(o.prodottoId) : '')}</td><td>${esc(o.clienteId ? nm('clienti', o.clienteId) : '')}</td><td>${esc(verNm(OW.prod, o.prodottoId, o.versioneId))}</td>`
      : `<td>${o.prodotti.map(x => `<span class="badge">${esc(W.name(x))}</span>`).join('')}</td><td>${[...new Set(o.clienti.map(x => x.c))].map(c => `<span class="badge">${esc(nm('clienti', c))}</span>`).join('')}</td><td>${o.versioni.map(x => `<span class="badge">${esc(verNm(W, x.p, x.v))}</span>`).join('')}</td>`}
    <td>${fmt(o.aggiornata)}</td>${t === 'mirth' ? `<td>${o.codice ? `<button class="sm" data-act="mirthdl" data-id="${o.id}" title="Scarica l'XML da reimportare in Mirth">⬇ XML</button>` : '<span class="muted">—</span>'}</td>` : ''}</tr>`).join('');
}
function ogTabs(){
  return `<div class="bar" style="margin:0 0 12px">${OG_TABS.map(k => `<button class="${ui.ogTab === k ? 'pri' : ''}" data-act="ogtab" data-t="${k}">${REPO[k].lbl} <span class="badge" style="margin:0 0 0 4px">${state.repo[k].length}</span></button>`).join('')}</div>`;
}
function viewRepList(t, tabs){
  const C = REPO[t], W = ow(C), f = ui.rfilters[t] || (ui.rfilters[t] = {text: '', prodotto: '', cliente: '', dbms: ''});
  const opt = (arr, sel, lab) => arr.map(x => `<option value="${x.id}" ${sel === x.id ? 'selected' : ''}>${esc(lab ? lab(x.id) : x.nome)}</option>`).join('');
  const th = ['Titolo'].concat(C.cols.map(k => fLabel(t, k)), C.db ? ['DBMS'] : [], C.single ? ['Prodotto', 'Cliente', 'Versione'] : [W.lbl, 'Clienti', 'Versioni'], ['Aggiornato'], t === 'mirth' ? ['Export'] : []);
  return `<h2>${tabs ? 'Oggetti DB e applicativi' : C.lbl}</h2>${tabs ? ogTabs() : ''}
  <div class="row"><input data-rfilter="text" data-t="${t}" placeholder="Cerca in titolo, campi, codice, note…" value="${esc(f.text)}" style="flex:2">
  ${C.db ? `<select data-rfilter="dbms" data-t="${t}"><option value="">Tutti i DBMS</option>${opt(state.dbms, f.dbms)}</select>` : ''}
  <select data-rfilter="prodotto" data-t="${t}"><option value="">${W.all}</option>${opt(W.list(), f.prodotto, W.name)}</select>
  <select data-rfilter="cliente" data-t="${t}"><option value="">Tutti i clienti</option>${opt(state.clienti, f.cliente)}</select>
  ${t === 'mirth' ? '<button data-act="mirthnewfile" title="Crea un nuovo elemento partendo da un file XML esportato da Mirth">📂 Importa XML…</button>' : ''}<button class="pri" data-act="newr" data-t="${t}">+ ${C.nuova}</button></div>
  ${t === 'mirth' ? '<p class="muted" style="margin:0 0 10px">In Mirth Connect: Channels › Export Channel. Importa qui il file XML: viene conservato così com\'è e si riscarica con «⬇ XML» per reimportarlo (Channels › Import Channel).</p>' : ''}
  <div style="overflow:auto"><table><thead><tr>${th.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody class="click" id="rrows">${repoRows(t)}</tbody></table></div>`;
}
function viewRepDetail(){
  const d = ui.rdraft, o = d.o, t = d.t, C = REPO[t], W = ow(C);
  const fld = f => {
    const [k, l, kind, opts, ph, rows, ro] = f, v = o[k] || '';   // ro: campo in sola lettura (es. dati letti dall'XML di Mirth)
    const inp = kind === 'area' ? `<textarea name="${k}" rows="${rows || 3}" placeholder="${esc(ph || '')}">${esc(v)}</textarea>`
      : kind === 'sel' ? `<select name="${k}"><option value="">— non specificato —</option>${opts.map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`
      : `<input ${kind === 'date' ? 'type="date"' : ''} name="${k}" value="${esc(v)}" placeholder="${esc(ph || '')}"${ro ? ' readonly tabindex="-1" style="background:var(--bg);color:var(--mut)"' : ''}>`;
    return `<div class="fld" ${kind === 'area' ? 'style="grid-column:1/-1"' : ''}><label>${l}</label>${inp}</div>`;
  };
  let assoc = '';
  if(C.single){
    const prod = state.prodotti.find(p => p.id === o.prodottoId);
    const cls = o.prodottoId ? state.clienti.filter(c => c.id === o.clienteId || state.assoc.some(a => a.p === o.prodottoId && a.c === c.id)) : state.clienti;
    assoc = `<h3>Prodotto, cliente e versione</h3><div class="card"><div class="grid" style="grid-template-columns:repeat(3,1fr)">
      <div class="fld"><label>Prodotto</label><select name="prodottoId" data-rsel="prod"><option value="">— nessuno —</option>${state.prodotti.map(p => `<option value="${p.id}" ${p.id === o.prodottoId ? 'selected' : ''}>${esc(modLbl(p.id))}</option>`).join('')}</select></div>
      <div class="fld"><label>Cliente</label><select name="clienteId"><option value="">— nessuno —</option>${cls.map(c => `<option value="${c.id}" ${c.id === o.clienteId ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</select></div>
      <div class="fld"><label>Versione del prodotto</label><select name="versioneId"><option value="">— nessuna —</option>${(prod ? prod.versioni : []).map(v => `<option value="${v.id}" ${v.id === o.versioneId ? 'selected' : ''}>${esc(v.nome)}</option>`).join('')}</select></div></div>
      ${o.prodottoId ? '<p class="muted" style="margin:8px 0 0">Il cliente è scelto tra quelli associati al prodotto (vedi «Prodotti ↔ Clienti»).</p>' : ''}</div>`;
  } else {
    const own = W.list().find(x => x.id === d.selP), vs = own ? own.versioni : [];
    const cs = state.clienti.filter(c => W.assoc().some(a => a.p === d.selP && a.c === c.id));
    const sel = new Set(o.clienti.filter(x => x.p === d.selP).map(x => x.c)), selV = new Set(o.versioni.filter(x => x.p === d.selP).map(x => x.v));
    assoc = `<h3>${W.lbl}, clienti e versioni associati</h3><div class="card">
    <div class="row" style="margin-bottom:6px">
      <select name="selP" data-dq="rselp"><option value="">${W.sel}</option>${W.list().map(x => `<option value="${x.id}" ${x.id === d.selP ? 'selected' : ''}>${esc(W.name(x.id))}</option>`).join('')}</select>
      <details class="ms" ${d.selP ? '' : 'data-off'}><summary>${msLabel(sel.size, cs.length, 'clienti')}</summary><div class="menu">
        ${cs.length ? `<label class="chk"><input type="checkbox" data-selall> <i>Seleziona tutti</i></label>` + cs.map(c => `<label class="chk"><input type="checkbox" data-selc value="${c.id}" ${sel.has(c.id) ? 'checked' : ''}> ${esc(c.nome)}</label>`).join('') : '<span class="muted">Nessun cliente associato</span>'}</div></details>
      <details class="ms" ${d.selP ? '' : 'data-off'}><summary>${msLabel(selV.size, vs.length, 'versioni')}</summary><div class="menu">
        ${vs.length ? `<label class="chk"><input type="checkbox" data-rvall> <i>Seleziona tutte</i></label>` + vs.map(v => `<label class="chk"><input type="checkbox" data-rv value="${v.id}" ${selV.has(v.id) ? 'checked' : ''}> ${esc(v.nome)}</label>`).join('') : '<span class="muted">Nessuna versione censita</span>'}</div></details>
      <button type="button" class="pri" data-act="raddassoc">Applica</button>
    </div>
    ${o.prodotti.map(pid => `<div style="margin-top:6px"><span class="chip"><b>${esc(W.name(pid))}</b><button type="button" title="Rimuovi e relativi clienti/versioni" data-act="rrmprod" data-p="${pid}">✕</button></span>
      ${o.clienti.filter(x => x.p === pid).map(x => `<span class="chip">${esc(nm('clienti', x.c))}<button type="button" title="Rimuovi cliente" data-act="rrmcli" data-p="${pid}" data-c="${x.c}">✕</button></span>`).join(' ')}
      ${o.versioni.filter(x => x.p === pid).map(x => `<span class="chip" style="background:var(--ok-bg)">v ${esc(verNm(W, pid, x.v))}<button type="button" title="Rimuovi versione" data-act="rrmver" data-p="${pid}" data-v="${x.v}">✕</button></span>`).join(' ')}</div>`).join('') || '<span class="muted">Nessuna associazione.</span>'}
    </div>`;
  }
  let links = '';
  if(C.links){
    const have = new Set(o.links.map(x => x.t + '|' + x.id));
    const cand = Object.keys(REPO).filter(k => k !== t).map(k => state.repo[k].map(x => ({t: k, id: x.id, titolo: x.titolo}))).flat().concat(state.query.map(x => ({t: 'query', id: x.id, titolo: x.titolo}))).filter(x => !have.has(x.t + '|' + x.id));
    const lab = x => { const L = x.t === 'query' ? state.query : state.repo[x.t]; const r = L.find(y => y.id === x.id); return r ? r.titolo : null; };
    links = `<h3>Oggetti del repository collegati</h3><div class="card"><div class="row" style="margin-bottom:6px">
      <select name="selL"><option value="">Seleziona oggetto…</option>${cand.map(x => `<option value="${x.t}|${x.id}">${esc(repoTipoLbl(x.t))} · ${esc(x.titolo)}</option>`).join('')}</select>
      <button type="button" class="pri" data-act="raddlink">Collega</button></div>
      <div class="chips">${o.links.filter(x => lab(x)).map(x => `<span class="chip"><span class="muted">${esc(repoTipoLbl(x.t))} ·</span> <b>${esc(lab(x))}</b><button type="button" title="Apri" style="color:var(--pri)" data-act="rgolink" data-t="${x.t}" data-id="${x.id}">↗</button><button type="button" title="Scollega" data-act="rrmlink" data-t="${x.t}" data-id="${x.id}">✕</button></span>`).join('') || '<span class="muted">Nessun collegamento.</span>'}</div></div>`;
  }
  const plain = C.fields.filter(f => f[2] !== 'area'), areas = C.fields.filter(f => f[2] === 'area');
  return `<div class="bar"><button data-act="rback">← ${C.lbl}</button><span class="sp"></span>${d.isNew ? '' : '<button class="dng" data-act="delr">Elimina</button>'}</div>
  <h2>${d.isNew ? C.nuova : esc(o.titolo || C.lbl)}${o.autore ? ` <span class="badge bd-w">autore: ${esc(o.autore)}</span>` : ''}</h2>
  ${t === 'stili' && !d.isNew && o.tipo !== 'CSS' ? '<div class="bar" style="margin:0 0 10px"><button type="button" data-act="h7from">🏥 Apri in HL7 Studio</button></div>' : ''}
  ${t === 'mirth' ? mirthDetailBar(o) : ''}
  <form id="rform" onsubmit="return false">
  <div class="card">
    <div class="grid"><div class="fld" ${C.db ? '' : 'style="grid-column:1/-1"'}><label>Titolo / nome</label><input name="titolo" value="${esc(o.titolo)}" required></div>
    ${C.db ? `<div class="fld"><label>DBMS</label><select name="dbmsId">${state.dbms.map(x => `<option value="${x.id}" ${x.id === o.dbmsId ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></div>` : ''}
    ${C.nodesc ? '' : `<div class="fld" style="grid-column:1/-1"><label>Descrizione breve</label><input name="descrizione" value="${esc(o.descrizione)}"></div>`}
    ${plain.map(fld).join('')}${areas.map(fld).join('')}</div>
  </div>
  ${assoc}${links}
  <h3>${C.code}${t === 'stili' && d.viewRev ? ` <span class="muted">· versione v${d.viewRev}</span>` : ''}</h3><div class="card"><textarea name="codice" class="code" rows="${t === 'analisi' ? 12 : 22}" spellcheck="false">${esc(o.codice)}</textarea></div>
  ${t === 'stili' ? svCodeBox() : ''}
  <div class="card"><div class="fld"><label>Note</label><textarea name="note" rows="3">${esc(o.note)}</textarea></div></div>
  <div class="bar">${t === 'stili' ? svButtons() : '<button class="pri" type="button" data-act="saver">Salva</button>'}</div>
  ${t === 'stili' ? svHistory() : ''}
  </form>`;
}
function repoUse(k, id){
  let n = 0;
  REPO_KEYS.forEach(t => state.repo[t].forEach(o => {
    if(k === 'clienti' && (o.clienti.some(x => x.c === id) || o.clienteId === id)) n++;
    if((k === 'prodotti' || k === 'middleware') && (o.prodotti.includes(id) || o.prodottoId === id)) n++;
    if(k === 'dbms' && o.dbmsId === id) n++;
  }));
  return n;
}
function repoDropAssoc(p, c){ REPO_KEYS.forEach(t => state.repo[t].forEach(o => { o.clienti = o.clienti.filter(x => !(x.p === p && x.c === c)); })); }
function repoActs(a, ds){
  const d = ui.rdraft;
  switch(a){
    case 'newr': openRepo(ds.t, newRepo(ds.t), true); break;
    case 'openr': { const o = state.repo[ds.t].find(x => x.id === ds.id); if(o) openRepo(ds.t, JSON.parse(JSON.stringify(o)), false); break; }
    case 'saver': saveRepo(); break;
    case 'ogtab': ui.ogTab = ds.t; render(); break;
    case 'rback': if(!confirm('Uscire senza salvare le modifiche?')) return; { const t = d.t; ui.rdraft = null; repoGo(t); render(); } break;
    case 'delr': {
      if(!confirm('Eliminare definitivamente \"' + d.o.titolo + '\"?')) return;
      logAct('🗑️', REPO[d.t].lbl + ': eliminato «' + d.o.titolo + '»');
      state.repo[d.t] = state.repo[d.t].filter(x => x.id !== d.o.id);
      REPO_KEYS.forEach(k => state.repo[k].forEach(x => { x.links = x.links.filter(l => !(l.t === d.t && l.id === d.o.id)); }));
      const t = d.t; commit(); ui.rdraft = null; repoGo(t); render(); break;
    }
    case 'raddassoc': {
      syncRepo(); const pr = d.selP;
      if(!pr){ toast('Seleziona prima un elemento'); return; }
      const cs = [...document.querySelectorAll('#rform input[data-selc]:checked')].map(x => x.value);
      const vs = [...document.querySelectorAll('#rform input[data-rv]:checked')].map(x => x.value);
      if(!d.o.prodotti.includes(pr)) d.o.prodotti.push(pr);
      d.o.clienti = d.o.clienti.filter(x => x.p !== pr).concat(cs.map(c => ({p: pr, c})));
      d.o.versioni = d.o.versioni.filter(x => x.p !== pr).concat(vs.map(v => ({p: pr, v})));
      render(); break;
    }
    case 'rrmprod': syncRepo(); d.o.prodotti = d.o.prodotti.filter(x => x !== ds.p); d.o.clienti = d.o.clienti.filter(x => x.p !== ds.p); d.o.versioni = d.o.versioni.filter(x => x.p !== ds.p); render(); break;
    case 'rrmcli': syncRepo(); d.o.clienti = d.o.clienti.filter(x => !(x.p === ds.p && x.c === ds.c)); render(); break;
    case 'rrmver': syncRepo(); d.o.versioni = d.o.versioni.filter(x => !(x.p === ds.p && x.v === ds.v)); render(); break;
    case 'raddlink': {
      syncRepo(); const v = $('#rform').elements.selL.value; if(!v){ toast('Seleziona prima un oggetto'); return; }
      const [t, id] = v.split('|'); d.o.links.push({t, id}); render(); break;
    }
    case 'rrmlink': syncRepo(); d.o.links = d.o.links.filter(x => !(x.t === ds.t && x.id === ds.id)); render(); break;
    case 'rgolink': {
      if(!confirm('Uscire senza salvare le modifiche?')) return;
      if(ds.t === 'query'){ const q = state.query.find(x => x.id === ds.id); if(q){ ui.rdraft = null; openDraft(JSON.parse(JSON.stringify(q)), false); } }
      else { const o = state.repo[ds.t].find(x => x.id === ds.id); if(o) openRepo(ds.t, JSON.parse(JSON.stringify(o)), false); }
      break;
    }
  }
}

/* ---- Prodotti (anagrafica piatta) ---- */
function viewProdotti(){
  const mopts = sel => [...state.anaProd].sort((a, b) => (a.sistema ? -1 : b.sistema ? 1 : a.nome.localeCompare(b.nome))).map(x => `<option value="${x.id}" ${x.id === sel ? 'selected' : ''}>${x.sistema ? '— nessun modulo —' : esc(x.nome)}</option>`).join('');
  const f = ui.prodFilter || '';
  const list = [...state.prodotti].filter(p => !f || p.padreId === f).sort((a, b) => (padreNm(a) + '~' + a.nome).localeCompare(padreNm(b) + '~' + b.nome));
  return `<h2>Prodotti</h2>
  <p class="muted">Anagrafica di tutti i <b>prodotti</b>, con le loro versioni. Il modulo di appartenenza si sceglie qui oppure dalla vista «Moduli» con il <b>＋</b>. Query, oggetti, analisi e clienti si associano ai prodotti.</p>
  <form data-form="add" data-k="prodotti" class="row"><select name="padreId" title="Modulo di appartenenza">${mopts('nd')}</select><input name="nome" placeholder="Nome prodotto" required><input name="descrizione" placeholder="Descrizione (facoltativa)"><button class="pri">Aggiungi prodotto</button></form>
  <div class="row"><select data-prodfilter="1"><option value="">Tutti i moduli</option>${mopts(f)}</select></div>
  ${list.map(p => `<div class="card">
    <div class="row" style="margin:0"><select data-edit="prodotti" data-id="${p.id}" data-f="padreId" title="Modulo di appartenenza" style="flex:0 0 220px">${mopts(p.padreId)}</select><input data-edit="prodotti" data-id="${p.id}" data-f="nome" value="${esc(p.nome)}" style="font-weight:600"><input data-edit="prodotti" data-id="${p.id}" data-f="descrizione" value="${esc(p.descrizione)}" placeholder="Descrizione"><label class="chk" style="flex:0 0 auto" title="Prodotto in dismissione"><input type="checkbox" data-pphase="${p.id}" ${p.phaseOut ? 'checked' : ''}> Phase out</label><button class="sm dng" data-act="del" data-k="prodotti" data-id="${p.id}">Elimina</button></div>
    <div class="chips" style="margin-top:6px"><span class="muted">Versioni:</span> ${p.versioni.map(v => `<span class="chip">${esc(v.nome)}<button title="Rimuovi" data-act="delver" data-id="${p.id}" data-v="${v.id}">✕</button></span>`).join('') || '<span class="muted">nessuna</span>'}</div>
    <form data-form="addver" data-id="${p.id}" class="row" style="margin:6px 0 0"><input name="nome" placeholder="Nuova versione (es. 5.2.1)" required><button>Aggiungi versione</button></form>
  </div>`).join('') || '<p class="muted">Nessun prodotto censito.</p>'}`;
}
/* ---- Moduli (vista ad albero: modulo → prodotti → versioni) ---- */
const phaseBadge = '<span class="badge bd-e" title="Prodotto in dismissione">Phase out</span>';
function viewModuli(){
  const sorted = [...state.anaProd].filter(a => !a.sistema).sort((x, y) => x.nome.localeCompare(y.nome));
  const libere = state.prodotti.filter(p => p.padreId === 'nd').sort((x, y) => x.nome.localeCompare(y.nome));
  const badges = p => (p.phaseOut ? ' ' + phaseBadge : '');
  const prodRow = (p, a) => `<div class="card" style="margin:8px 0 0 22px;border-left:3px solid var(--bd)">
      <div class="row" style="margin:0"><input data-edit="prodotti" data-id="${p.id}" data-f="nome" value="${esc(p.nome)}" style="font-weight:600"><input data-edit="prodotti" data-id="${p.id}" data-f="descrizione" value="${esc(p.descrizione)}" placeholder="Descrizione">${badges(p)}
      ${a ? `<button class="sm" data-act="unlinkprod" data-id="${p.id}" title="Scollega dal modulo (resta censito tra i non associati)">Scollega</button>` : `<select data-assign="${p.id}" title="Associa a un modulo" style="flex:0 0 190px"><option value="">Associa al modulo…</option>${sorted.map(m => `<option value="${m.id}">${esc(m.nome)}</option>`).join('')}</select>`}<button class="sm dng" data-act="del" data-k="prodotti" data-id="${p.id}">Elimina</button></div>
      <div class="chips" style="margin-top:6px"><span class="muted">Versioni:</span> ${p.versioni.map(v => `<span class="chip">${esc(v.nome)}<button title="Rimuovi" data-act="delver" data-id="${p.id}" data-v="${v.id}">✕</button></span>`).join('') || '<span class="muted">nessuna</span>'}</div>
      <form data-form="addver" data-id="${p.id}" class="row" style="margin:6px 0 0"><input name="nome" placeholder="Nuova versione (es. 5.2.1)" required><button>Aggiungi versione</button></form>
    </div>`;
  const addBox = a => {
    if(ui.addOpen !== a.id) return '';
    const lib = state.prodotti.filter(p => p.padreId === 'nd'), altri = state.prodotti.filter(p => p.padreId !== 'nd' && p.padreId !== a.id);
    const opt = p => `<option value="${p.id}">${esc(p.nome)}${p.padreId !== 'nd' ? ' (da ' + esc(padreNm(p)) + ')' : ''}</option>`;
    return `<div class="card" style="margin:8px 0 0 22px">
      <div class="muted" style="margin-bottom:6px">Collega un prodotto già censito</div>
      <div class="row" style="margin:0"><select data-linksel="${a.id}"><option value="">Seleziona prodotto…</option>
        ${lib.length ? `<optgroup label="Non associati">${lib.map(opt).join('')}</optgroup>` : ''}
        ${altri.length ? `<optgroup label="Di altri moduli (verrà spostato)">${altri.map(opt).join('')}</optgroup>` : ''}</select>
        <button class="pri" data-act="linkprod" data-id="${a.id}">Collega</button></div>
      <div class="muted" style="margin:10px 0 6px">…oppure crea un nuovo prodotto in ${esc(a.nome)}</div>
      <form data-form="addprodmod" data-id="${a.id}" class="row" style="margin:0"><input name="nome" placeholder="Nome prodotto" required><input name="descrizione" placeholder="Descrizione (facoltativa)"><button>Crea e aggiungi</button></form>
    </div>`;
  };
  const det = (id, summary, body) => `<details class="card" data-mod="${id}" ${ui.openMods.has(id) ? 'open' : ''} style="padding:10px 14px"><summary style="cursor:pointer;font-size:15px">${summary}</summary><div style="margin-top:10px">${body}</div></details>`;
  const cnt = n => `<span class="muted" style="font-weight:400"> · ${n} prodott${n === 1 ? 'o' : 'i'}</span>`;
  return `<h2>Moduli</h2>
  <p class="muted">Clicca su un modulo per vedere i prodotti associati. Con <b>＋</b> colleghi a un modulo un prodotto già censito (vedi «Prodotti») o ne crei uno nuovo. Il flag <b>Phase out</b> si imposta sul singolo prodotto (vedi «Prodotti»).</p>
  <form data-form="addana" class="row"><input name="nome" placeholder="Nome modulo (es. HERO)" required><input name="descrizione" placeholder="Descrizione (facoltativa)"><button class="pri">＋ Nuovo modulo</button></form>
  <div class="row" style="margin:0 0 8px"><button class="sm" data-act="modall" data-v="1">Espandi tutti</button><button class="sm" data-act="modall" data-v="0">Comprimi tutti</button></div>
  ${sorted.map(a => { const prods = state.prodotti.filter(m => m.padreId === a.id).sort((x, y) => x.nome.localeCompare(y.nome));
    return det(a.id, `<b>${esc(a.nome)}</b>${a.descrizione ? ` <span class="muted" style="font-weight:400">· ${esc(a.descrizione)}</span>` : ''}${cnt(prods.length)}`,
    `<div class="row" style="margin:0"><input data-edit="anaProd" data-id="${a.id}" data-f="nome" value="${esc(a.nome)}" style="font-weight:700"><input data-edit="anaProd" data-id="${a.id}" data-f="descrizione" value="${esc(a.descrizione)}" placeholder="Descrizione"><button class="sm dng" data-act="delana" data-id="${a.id}">Elimina modulo</button></div>
    <div class="row" style="margin:8px 0 0"><span class="muted">Prodotti (${prods.length})</span><button class="sm ${ui.addOpen === a.id ? 'pri' : ''}" data-act="openadd" data-id="${a.id}" title="Aggiungi un prodotto a ${esc(a.nome)}">${ui.addOpen === a.id ? '✕ Chiudi' : '＋ Aggiungi prodotto'}</button></div>
    ${addBox(a)}
    ${prods.map(p => prodRow(p, a)).join('') || '<div class="muted" style="margin:6px 0 0 22px">Nessun prodotto collegato.</div>'}`); }).join('') || '<p class="muted">Nessun modulo censito.</p>'}
  ${libere.length ? det('nd', `<b>Prodotti non associati a nessun modulo</b>${cnt(libere.length)}`, libere.map(p => prodRow(p, null)).join('')) : ''}`;
}
function adminAdd(f, fd){
  const k = f.dataset.form;
  if(k === 'addprodmod'){ const m = state.anaProd.find(x => x.id === f.dataset.id); state.prodotti.push({id: uid(), nome: fd.nome.trim(), descrizione: fd.descrizione || '', versioni: [], padreId: f.dataset.id, phaseOut: false}); ui.openMods.add(f.dataset.id); logAct('➕', 'Nuovo prodotto «' + fd.nome.trim() + '» nel modulo «' + m.nome + '»'); }
  if(k === 'addana'){ state.anaProd.push({id: uid(), nome: fd.nome.trim(), descrizione: fd.descrizione || '', phaseOut: false}); logAct('➕', 'Nuovo modulo «' + fd.nome.trim() + '»'); }
  if(k === 'addmw'){ state.middleware.push({id: uid(), nome: fd.nome.trim(), descrizione: fd.descrizione || '', versioni: []}); logAct('➕', 'Nuovo middleware «' + fd.nome.trim() + '»'); }
  if(k === 'addmwver'){ const m = state.middleware.find(x => x.id === f.dataset.id); m.versioni.push({id: uid(), nome: fd.nome.trim(), data: '', stato: 'attiva', note: ''}); logAct('🏷️', 'Nuova versione «' + fd.nome.trim() + '» del middleware «' + m.nome + '»'); }
  commit(); render();
}

/* ---- Middleware (analogo a moduli/prodotti per il Repository DB) ---- */
function viewMiddleware(){
  return `<h2>Middleware</h2>
  <p class="muted">Anagrafica dei middleware (es. Mirth Connect) e delle loro versioni. Fogli di stile e canali si associano a middleware, clienti e versioni come le query ai prodotti.</p>
  <form data-form="addmw" class="row"><input name="nome" placeholder="Nome middleware" required><input name="descrizione" placeholder="Descrizione (facoltativa)"><button class="pri">Aggiungi middleware</button></form>
  ${[...state.middleware].sort((a, b) => a.nome.localeCompare(b.nome)).map(m => `<div class="card">
    <div class="row" style="margin:0 0 8px"><input data-edit="middleware" data-id="${m.id}" data-f="nome" value="${esc(m.nome)}" style="font-weight:600"><input data-edit="middleware" data-id="${m.id}" data-f="descrizione" value="${esc(m.descrizione)}" placeholder="Descrizione"><button class="sm dng" data-act="delmw" data-id="${m.id}">Elimina</button></div>
    ${m.versioni.length ? `<div style="overflow:auto"><table><thead><tr><th>Versione</th><th style="width:150px">Rilascio</th><th style="width:120px">Stato</th><th>Note</th><th>Clienti installati</th><th></th></tr></thead><tbody>
    ${m.versioni.map(v => { const at = `data-m="${m.id}" data-id="${v.id}"`, cl = state.assocMw.filter(a => a.p === m.id && a.versioneId === v.id); return `<tr><td><input data-mvedit="nome" ${at} value="${esc(v.nome)}"></td><td><input type="date" data-mvedit="data" ${at} value="${esc(v.data)}"></td>
      <td><select data-mvedit="stato" ${at}>${STATI_VER.map(([k, l]) => `<option value="${k}" ${v.stato === k ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
      <td><textarea data-mvedit="note" ${at} rows="2">${esc(v.note)}</textarea></td><td>${cl.map(a => `<span class="badge">${esc(nm('clienti', a.c))}</span>`).join('') || '<span class="muted">—</span>'}</td>
      <td><button class="sm dng" data-act="delmwver" data-id="${m.id}" data-v="${v.id}">Elimina</button></td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted" style="margin:0 0 8px">Nessuna versione censita.</p>'}
    <form data-form="addmwver" data-id="${m.id}" class="row" style="margin:10px 0 0"><input name="nome" placeholder="Nuova versione (es. 3.9.1)" required><button>Aggiungi versione</button></form></div>`).join('') || '<p class="muted">Nessun middleware censito.</p>'}`;
}
function viewMwAssoc(){
  if(!state.middleware.length || !state.clienti.length) return `<h2>Middleware ↔ Clienti</h2><p class="muted">Censisci almeno un middleware e un cliente per poterli associare.</p>`;
  const cl = [...state.clienti].sort((a, b) => a.nome.localeCompare(b.nome)), mw = [...state.middleware].sort((a, b) => a.nome.localeCompare(b.nome));
  const rows = [...state.assocMw].sort((a, b) => (nm('middleware', a.p) + nm('clienti', a.c)).localeCompare(nm('middleware', b.p) + nm('clienti', b.c)));
  return `<h2>Middleware ↔ Clienti</h2><p class="muted">Spunta i middleware in uso presso ciascun cliente, poi indica versione installata, host/ambiente e note.</p>
  <div class="stickywrap"><table class="matrix"><thead><tr><th>Middleware \\ Cliente</th>${cl.map(c => `<th>${esc(c.nome)}</th>`).join('')}</tr></thead><tbody>
  ${mw.map(m => `<tr><td>${esc(m.nome)}</td>${cl.map(c => `<td><input type="checkbox" data-massoc data-p="${m.id}" data-c="${c.id}" ${state.assocMw.some(a => a.p === m.id && a.c === c.id) ? 'checked' : ''}></td>`).join('')}</tr>`).join('')}</tbody></table></div>
  <h3>Configurazioni</h3>
  ${rows.length ? `<table><thead><tr><th>Middleware</th><th>Cliente</th><th style="width:180px">Versione installata</th><th>Host / ambiente</th><th>Note</th></tr></thead><tbody>
  ${rows.map(a => { const m = state.middleware.find(x => x.id === a.p), at = `data-p="${a.p}" data-c="${a.c}"`; return `<tr><td><b>${esc(nm('middleware', a.p))}</b></td><td>${esc(nm('clienti', a.c))}</td>
    <td><select data-mconfig="versioneId" ${at}><option value="">— nessuna —</option>${(m ? m.versioni : []).map(v => `<option value="${v.id}" ${v.id === a.versioneId ? 'selected' : ''}>${esc(v.nome)}</option>`).join('')}</select></td>
    <td><input data-mconfig="host" ${at} value="${esc(a.host)}"></td><td><textarea data-mconfig="note" ${at}>${esc(a.note)}</textarea></td></tr>`; }).join('')}</tbody></table>` : '<p class="muted">Nessuna associazione middleware-cliente.</p>'}`;
}
function mwActs(a, ds){
  if(a === 'delana'){
    const x = state.anaProd.find(y => y.id === ds.id), n = state.prodotti.filter(m => m.padreId === ds.id).length;
    if(!x || x.sistema) return;
    if(n){ alert('Impossibile eliminare: il modulo ha ' + n + ' prodotti. Sposta o elimina prima i prodotti.'); return; }
    if(!confirm('Eliminare il modulo \"' + x.nome + '\"?')) return;
    logAct('🗑️', 'Modulo eliminato «' + x.nome + '»'); state.anaProd = state.anaProd.filter(y => y.id !== ds.id); commit(); render();
  }
  if(a === 'modall'){ ui.openMods = new Set(ds.v === '1' ? [...state.anaProd.map(x => x.id)] : []); render(); }
  if(a === 'openadd'){ ui.addOpen = ui.addOpen === ds.id ? null : ds.id; render(); }
  if(a === 'linkprod'){
    const sel = document.querySelector('select[data-linksel="' + ds.id + '"]'), p = sel && state.prodotti.find(x => x.id === sel.value), m = state.anaProd.find(x => x.id === ds.id);
    if(!p){ toast('Seleziona un prodotto censito'); return; }
    p.padreId = ds.id; ui.openMods.add(ds.id); logAct('🔗', 'Prodotto «' + p.nome + '» collegato al modulo «' + m.nome + '»'); commit(); render();
  }
  if(a === 'unlinkprod'){
    const p = state.prodotti.find(x => x.id === ds.id); if(!p) return;
    p.padreId = 'nd'; logAct('↩️', 'Prodotto «' + p.nome + '» scollegato dal modulo (ora tra i non assegnati)'); commit(); render();
  }
  if(a === 'delmw'){
    const m = state.middleware.find(x => x.id === ds.id), n = repoUse('middleware', ds.id);
    if(n){ alert('Impossibile eliminare: il middleware è usato da ' + n + ' elementi del repository (fogli di stile, canali). Rimuovi prima i collegamenti.'); return; }
    const na = state.assocMw.filter(x => x.p === ds.id).length;
    if(!confirm('Eliminare il middleware \"' + m.nome + '\"' + (na ? ' e le sue ' + na + ' associazioni ai clienti' : '') + '?')) return;
    logAct('🗑️', 'Middleware eliminato «' + m.nome + '»'); state.middleware = state.middleware.filter(x => x.id !== ds.id); state.assocMw = state.assocMw.filter(x => x.p !== ds.id); commit(); render();
  }
  if(a === 'delmwver'){
    const m = state.middleware.find(x => x.id === ds.id);
    if(REPO_KEYS.some(k => state.repo[k].some(o => o.versioni.some(x => x.v === ds.v)))){ alert('Versione usata da uno o più elementi del repository: impossibile eliminarla.'); return; }
    state.assocMw.forEach(x => { if(x.versioneId === ds.v) x.versioneId = ''; });
    m.versioni = m.versioni.filter(v => v.id !== ds.v); commit(); render();
  }
}

