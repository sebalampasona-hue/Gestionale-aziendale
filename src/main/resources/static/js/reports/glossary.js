'use strict';
/* ================= v1.18: glossario delle colonne ================= */
function glNormalize(s){
  if(!Array.isArray(s.glossario)) s.glossario = [];
  s.glossario = s.glossario.filter(g => g && typeof g === 'object' && String(g.nome || '').trim())
    .map(g => Object.assign({id: uid(), nome: '', tabella: '', significato: '', note: '', creata: Date.now(), aggiornata: Date.now()}, g, {nome: String(g.nome).trim(), tabella: String(g.tabella || '').trim()}));
}
const glKey = s => String(s == null ? '' : s).trim().toLowerCase();
const glTab = s => glKey(String(s || '').split('.').pop());
/* significato di una colonna: prima la voce riferita alla tabella, poi quella generica */
function glFind(col, tab){
  const k = glKey(col); if(!k) return null;
  const L = state.glossario.filter(g => glKey(g.nome) === k); if(!L.length) return null;
  const tk = tab ? glTab(tab) : '';
  return (tk && L.find(g => g.tabella && glTab(g.tabella) === tk)) || L.find(g => !g.tabella) || null;
}
function glForCol(c){
  if(c.star) return [];
  const out = [], add = (col, tab) => { const g = glFind(col, tab); if(g && !out.includes(g)) out.push(g); };
  c.origini.forEach(o => add(o.colonna, o.tabella)); if(!out.length) add(c.nome, '');
  return out;
}
const glCell = c => { const L = glForCol(c); return L.length ? L.map(g => (L.length > 1 ? '<b>' + esc(g.nome) + '</b>: ' : '') + esc(g.significato || '—')).join('<br>') : '<span class="muted">—</span>'; };
function glMissingHtml(res){
  const m = new Map(); res.columns.forEach(c => { if(c.star) return; c.origini.forEach(o => { if(o.colonna && o.colonna !== '*' && !glFind(o.colonna, o.tabella) && !m.has(glKey(o.colonna))) m.set(glKey(o.colonna), o.colonna); }); });
  if(!m.size) return '';
  return `<div class="muted" style="margin-top:10px">Colonne senza significato nel glossario: ${[...m.values()].map(n => `<button type="button" class="sm" data-act="glprompt" data-n="${esc(n)}" title="Aggiungi al glossario">＋ ${esc(n)}</button>`).join(' ')}</div>`;
}
const glSql = q => { const r = q.revisioni.reduce((m, x) => !m || x.n > m.n ? x : m, null); return r ? String(r.sql || '') : ''; };
const GL_KW = new Set(['rownum', 'sysdate', 'level', 'and', 'or', 'not', 'where', 'on', 'when', 'then', 'else', 'case', 'null', 'between', 'exists', 'having', 'current_date', 'current_timestamp']);
/* condizioni «colonna operatore valore» trovate nel testo (euristica sul solo testo, commenti esclusi) */
function glConds(sql){
  const tx = String(sql).replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' '), out = [], seen = new Set();
  const re = /(?:\b[A-Za-z_][\w$#]*\s*\.\s*)?\b([A-Za-z_][\w$#]*)\s*(<>|!=|>=|<=|=|>|<|\bnot\s+in\b|\bin\b|\bnot\s+like\b|\blike\b|\bis\s+not\s+null\b|\bis\s+null\b)\s*(\([^()]*\)|'(?:[^']|'')*'|[-+]?\d+(?:\.\d+)?)?/gi;
  let m; while((m = re.exec(tx))){
    const col = m[1], op = m[2].toLowerCase().replace(/\s+/g, ' ');
    if(GL_KW.has(col.toLowerCase())) continue;
    let val = m[3] || ''; if(!val && !/null$/.test(op)) continue;
    if(val[0] === '('){ if(/^\(\s*select\b/i.test(val)) continue; val = '(' + val.slice(1, -1).split(',').map(x => x.trim()).sort().join(', ') + ')'; }
    const cond = op.toUpperCase() + (val ? ' ' + val : ''), k = col.toLowerCase() + '|' + cond;
    if(!seen.has(k)){ seen.add(k); out.push({col, cond}); }
  }
  return out;
}
let glCacheKey = '', glCacheVal = null;
function glScan(){
  const key = state.query.map(q => q.id + ':' + maxRev(q) + ':' + (q.aggiornata || 0)).join(',');
  if(key === glCacheKey && glCacheVal) return glCacheVal;
  const col = new Map(), cond = new Map();
  state.query.forEach(q => {
    const sql = glSql(q); if(!sql.trim()) return;
    const res = analyzeCached(sql);
    if(!res.empty) res.columns.forEach(c => { if(c.star) return; c.origini.forEach(o => {
      if(!o.colonna || o.colonna === '*') return;
      const k = glKey(o.colonna); let e = col.get(k); if(!e) col.set(k, e = {nome: o.colonna, tabelle: new Set(), query: new Set(), nomi: new Map()});
      if(o.tabella) e.tabelle.add(o.tabella); e.query.add(q.id);
      if(c.origini.length === 1 && c.nome){ const n = glKey(c.nome); if(!e.nomi.has(n)) e.nomi.set(n, {nome: c.nome, query: new Set()}); e.nomi.get(n).query.add(q.id); }
    }); });
    glConds(sql).forEach(x => { const k = glKey(x.col); let e = cond.get(k); if(!e) cond.set(k, e = {nome: x.col, cond: new Map()}); if(!e.cond.has(x.cond)) e.cond.set(x.cond, new Set()); e.cond.get(x.cond).add(q.id); });
  });
  const cens = [...col.values()].filter(e => ![...e.tabelle, ''].some(t => glFind(e.nome, t))).sort((a, b) => b.query.size - a.query.size || a.nome.localeCompare(b.nome));
  const diff = new Map();
  const grab = k => { let d = diff.get(k); if(!d) diff.set(k, d = {nome: (col.get(k) || cond.get(k)).nome, nomi: null, cond: null}); return d; };
  col.forEach((e, k) => { if(e.nomi.size > 1) grab(k).nomi = e.nomi; });
  cond.forEach((e, k) => { const all = new Set(); e.cond.forEach(s => s.forEach(x => all.add(x))); if(e.cond.size > 1 && all.size > 1) grab(k).cond = e.cond; });
  const dl = [...diff.entries()].map(([k, d]) => Object.assign(d, {k, g: glFind(d.nome, '')})).sort((a, b) => (!!b.g - !!a.g) || a.nome.localeCompare(b.nome));
  glCacheKey = key; glCacheVal = {col, cond, cens, diff: dl};
  return glCacheVal;
}
function glAdd(n, t, s){
  const k = glKey(n), tk = glKey(t);
  if(state.glossario.some(g => glKey(g.nome) === k && glKey(g.tabella) === tk)){ toast('«' + n + '» è già nel glossario'); return false; }
  const g = {id: uid(), nome: n, tabella: t, significato: s, note: '', creata: Date.now(), aggiornata: Date.now()};
  state.glossario.push(g); logAct('📘', 'Glossario: «' + n + '» = ' + s.slice(0, 50), '', 'repo', g.id); commit(); return true;
}
const glQBtns = (ids, max) => { const L = [...ids].map(id => state.query.find(q => q.id === id)).filter(Boolean); return L.slice(0, max || 6).map(q => `<button type="button" class="sm" data-act="openq" data-id="${q.id}">${esc(q.titolo || '(senza titolo)')}</button>`).join(' ') + (L.length > (max || 6) ? ` <span class="muted">e altre ${L.length - (max || 6)}</span>` : ''); };
function glListHtml(sc){
  const f = glKey(ui.glF || ''), L = [...state.glossario].sort((a, b) => a.nome.localeCompare(b.nome) || a.tabella.localeCompare(b.tabella)).filter(g => !f || [g.nome, g.tabella, g.significato, g.note].join(' ').toLowerCase().includes(f));
  return `<table><thead><tr><th style="width:17%">Colonna</th><th style="width:15%">Tabella <span class="muted" style="font-weight:400">(facoltativa)</span></th><th>Significato funzionale</th><th style="width:20%">Note</th><th style="width:60px">Query</th><th style="width:80px"></th></tr></thead><tbody>
  ${L.map(g => `<tr><td><input data-gl="nome" data-id="${g.id}" value="${esc(g.nome)}" style="font-weight:600"></td><td><input data-gl="tabella" data-id="${g.id}" value="${esc(g.tabella)}"></td><td><input data-gl="significato" data-id="${g.id}" value="${esc(g.significato)}"></td><td><input data-gl="note" data-id="${g.id}" value="${esc(g.note)}"></td><td>${(sc.col.get(glKey(g.nome)) || {query: {size: 0}}).query.size}</td><td><button class="sm dng" data-act="gldel" data-id="${g.id}">Elimina</button></td></tr>`).join('') || `<tr><td colspan="6" class="muted">${state.glossario.length ? 'Nessuna voce corrisponde alla ricerca.' : 'Glossario vuoto: aggiungi la prima colonna, importa un elenco oppure usa «Da censire».'}</td></tr>`}</tbody></table>`;
}
function viewGlossario(){
  const tab = ui.glTab || 'gl', sc = glScan();
  const tb = (k, l, n) => `<button class="${tab === k ? 'pri' : ''}" data-act="gltab" data-k="${k}">${l} <span class="badge ${k !== 'gl' && n ? 'bd-w' : ''}">${n}</span></button>`;
  let body;
  if(tab === 'cens'){
    body = `<p class="muted">Colonne che compaiono nel risultato delle query ma non hanno ancora un significato nel glossario (le più usate per prime). Scrivi il significato e premi «Aggiungi».</p>
    <table><thead><tr><th style="width:18%">Colonna</th><th style="width:26%">Tabelle</th><th style="width:60px">Query</th><th>Significato funzionale</th><th style="width:90px"></th></tr></thead><tbody>
    ${sc.cens.slice(0, 300).map(e => `<tr><td><b>${esc(e.nome)}</b></td><td class="muted">${esc([...e.tabelle].slice(0, 4).join(', '))}${e.tabelle.size > 4 ? ' …' : ''}</td><td>${e.query.size}</td><td><input placeholder="es. Fine validità del record"></td><td><button class="sm pri" data-act="glcens" data-n="${esc(e.nome)}">Aggiungi</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">Tutte le colonne in uscita delle query sono già nel glossario.</td></tr>'}</tbody></table>${sc.cens.length > 300 ? `<p class="muted">Mostrate le prime 300 su ${sc.cens.length}.</p>` : ''}`;
  } else if(tab === 'diff'){
    body = `<p class="muted">Osservazioni da verificare, <b>non errori</b>: la stessa colonna è filtrata con criteri diversi o esposta con nomi diversi in query diverse. Può essere voluto; se il significato è lo stesso, conviene verificare che sia coerente. Analisi sul solo testo delle query (versione corrente); le colonne con voce nel glossario sono in alto.</p>
    ${sc.diff.map(d => `<div class="card"><div class="row" style="margin:0 0 6px;justify-content:flex-start"><b style="flex:0 0 auto">${esc(d.nome)}</b>${d.g ? `<span class="badge bd-ok" style="flex:0 0 auto">${esc(d.g.significato)}</span>` : '<span class="badge" style="flex:0 0 auto">non nel glossario</span>'}</div>
      ${d.cond ? `<div class="muted">Criteri diversi nei filtri</div><table class="int-t"><thead><tr><th style="width:32%">Condizione</th><th>Query</th></tr></thead><tbody>${[...d.cond.entries()].sort((a, b) => b[1].size - a[1].size).map(([c, ids]) => `<tr><td style="font-family:ui-monospace,Consolas,monospace;font-size:12px">${esc(d.nome + ' ' + c)}</td><td>${glQBtns(ids)}</td></tr>`).join('')}</tbody></table>` : ''}
      ${d.nomi ? `<div class="muted" style="margin-top:6px">Nomi diversi nel risultato</div><table class="int-t"><tbody>${[...d.nomi.values()].sort((a, b) => b.query.size - a.query.size).map(x => `<tr><td style="width:32%"><b>${esc(x.nome)}</b></td><td>${glQBtns(x.query)}</td></tr>`).join('')}</tbody></table>` : ''}</div>`).join('') || '<p class="muted">Nessuna colonna usata in modo diverso nelle query attuali.</p>'}`;
  } else {
    body = `<div class="card"><div class="row" style="margin:0"><input id="gl_n" placeholder="Colonna (es. DT_FINE)"><input id="gl_t" placeholder="Tabella (facoltativa)"><input id="gl_s" placeholder="Significato funzionale (es. Fine validità)" style="flex:2"><button class="pri" data-act="gladd" style="flex:0 0 auto">Aggiungi</button></div></div>
    <div class="row"><input data-glf placeholder="Cerca in colonna, tabella, significato, note…" value="${esc(ui.glF || '')}"><button data-act="glxls" style="flex:0 0 auto">⬇ Excel</button></div>
    <div id="gllist">${glListHtml(sc)}</div>
    <details class="card" style="margin-top:12px"><summary style="cursor:pointer"><b>Importa un elenco da testo</b> <span class="muted">(anche incollato da Excel)</span></summary>
      <p class="muted">Una colonna per riga: <code>COLONNA;significato</code> oppure <code>TABELLA.COLONNA;significato</code>, con terzo campo facoltativo per le note. Separatore «;» o tabulazione. Le colonne già presenti non vengono toccate.</p>
      <textarea id="gl_imp" rows="6" style="width:100%" placeholder="ID_CLI;Identificativo cliente&#10;FLG_BLOCCO;Indicatore di blocco&#10;ANAGRAFICA.STATO;Stato anagrafico"></textarea><div style="margin-top:6px"><button data-act="glimp">Importa</button></div></details>`;
  }
  return `<h2>📘 Glossario colonne</h2>
  <p class="muted">Catalogo del significato funzionale delle colonne. intSQL lo usa per arricchire la scheda Colonne di ogni query e per segnalare quando la stessa colonna è usata in modo diverso. Una voce senza tabella vale per qualsiasi tabella; con la tabella ha la precedenza.</p>
  <div class="row" style="margin:0 0 12px">${tb('gl', 'Glossario', state.glossario.length)}${tb('cens', 'Da censire', sc.cens.length)}${tb('diff', 'Usi diversi', sc.diff.length)}</div>${body}`;
}
function glAct(a, ds, el){
  switch(a){
    case 'gltab': ui.glTab = ds.k; render(); break;
    case 'gladd': { const n = $('#gl_n').value.trim(), tb = $('#gl_t').value.trim(), s = $('#gl_s').value.trim(); if(!n || !s){ toast('Colonna e significato sono obbligatori'); break; } if(glAdd(n, tb, s)) render(); break; }
    case 'glcens': { const s = el.closest('tr').querySelector('input').value.trim(); if(!s){ toast('Scrivi il significato'); break; } if(glAdd(ds.n, '', s)) render(); break; }
    case 'glprompt': { const s = prompt('Significato funzionale di «' + ds.n + '»:'); if(s && s.trim() && glAdd(ds.n, '', s.trim())) updateInt(); break; }
    case 'gldel': { const g = state.glossario.find(x => x.id === ds.id); if(!g || !confirm('Eliminare «' + g.nome + '» dal glossario?')) break; state.glossario.splice(state.glossario.indexOf(g), 1); logAct('🗑️', 'Glossario: eliminata «' + g.nome + '»', '', 'repo'); commit(); render(); break; }
    case 'glimp': {
      const L = ($('#gl_imp').value || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean); let n = 0, s = 0, bad = 0;
      L.forEach(r => { const p = r.split(/\t|;/).map(x => x.trim()); if(p.length < 2 || !p[0] || !p[1]){ bad++; return; }
        const i = p[0].lastIndexOf('.'), tb = i > 0 ? p[0].slice(0, i) : '', c = i > 0 ? p[0].slice(i + 1) : p[0];
        if(state.glossario.some(g => glKey(g.nome) === glKey(c) && glKey(g.tabella) === glKey(tb))){ s++; return; }
        state.glossario.push({id: uid(), nome: c, tabella: tb, significato: p[1], note: p[2] || '', creata: Date.now(), aggiornata: Date.now()}); n++; });
      if(n){ logAct('📘', 'Glossario: importate ' + n + ' colonne', '', 'repo'); commit(); }
      toast(n + ' aggiunte' + (s ? ', ' + s + ' già presenti' : '') + (bad ? ', ' + bad + ' righe non valide' : '')); render(); break;
    }
    case 'glxls': {
      const h = v => ({v, s: 1}), w = v => ({v, s: 4});
      downloadBlob(xlsxBlob([{name: 'Glossario', widths: [24, 24, 60, 40], freeze: [1, 0], rows: [['Colonna', 'Tabella', 'Significato funzionale', 'Note'].map(h)].concat([...state.glossario].sort((x, y) => x.nome.localeCompare(y.nome)).map(g => [g.nome, g.tabella, w(g.significato), w(g.note)]))}]), 'glossario-colonne-' + stamp() + '.xlsx'); toast('File Excel generato'); break;
    }
  }
}
document.addEventListener('change', e => {
  const t = e.target; if(!t.dataset || !t.dataset.gl) return;
  const g = state.glossario.find(x => x.id === t.dataset.id); if(!g) return; const f = t.dataset.gl;
  if(f === 'nome' && !t.value.trim()){ t.value = g.nome; return; }
  g[f] = t.value.trim(); g.aggiornata = Date.now(); commit();
});
document.addEventListener('input', e => { if(e.target.dataset && e.target.dataset.glf !== undefined){ ui.glF = e.target.value; const l = $('#gllist'); if(l) l.innerHTML = glListHtml(glScan()); } });

