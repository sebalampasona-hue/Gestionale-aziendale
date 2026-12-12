'use strict';
/* ================= Rendering ================= */
const NAV = [['#1','Repository DB'],['query','Query'],['procdb','Procedure DB'],['funcdb','Funzioni DB'],['trigdb','Trigger DB'],['intsql','intSQL'],['glossario','Glossario colonne'],
  ['#2','Repository applicativo'],['js','JavaScript'],['job','Job applicativi'],['analisi','Analisi codice'],['proc','Procedure'],['tf','Test funzionali e aggiornamenti'],
  ['#3','Repository integrazioni'],['stili','Fogli di stile'],['canali','Canali'],['mirth','Export canali Mirth'],['hl7','HL7 Studio'],
  ['#4','Moduli, prodotti e clienti'],['moduli','Moduli'],['prodotti','Prodotti'],['versioni','Versioni prodotti'],['clienti','Clienti'],['assoc','Prodotti ↔ Clienti'],['config','Configurazioni'],
  ['#5','Middleware'],['middleware','Middleware e versioni'],['mwassoc','Middleware ↔ Clienti'],
  ['#6','Sistema'],['dbms','Tipologie DBMS'],['utenti','Utenti'],['log','Log di sistema'],['impo','Impostazioni e dati'],['unione','Unisci repository'],['manuale','Manuale utente']];
/* v1.9.7: icone e sezioni comprimibili (preferenza salvata solo in questo browser) */
const NAV_ICO = {unione:'🔀', manuale:'📖', hl7:'🏥', home:'🏠', query:'📚', procdb:'⚙️', funcdb:'ƒ', trigdb:'⚡', js:'📜', job:'⏱️', analisi:'🧭', proc:'📋', tf:'🧪', stili:'🎨', canali:'🔌', mirth:'📤', glossario:'📘',
  moduli:'🧩', prodotti:'📦', versioni:'🏷️', clienti:'🏢', assoc:'🔗', config:'🛠️', middleware:'🛰️', mwassoc:'🔀', dbms:'🗄️', utenti:'👤', log:'🧾', intsql:'🔍', impo:'💾'};
const NAV_GRP_ICO = {'#1':'🗃️', '#2':'💻', '#3':'🌐', '#4':'🗂️', '#5':'📡', '#6':'🔧'};
const NAV_LS = 'repoQuerySQL.navClosed';
/* v1.21: barra laterale richiudibile (solo icone). Preferenza salvata solo in questo browser. Scorciatoia: Ctrl+\\ */
const NAV_MIN_LS = 'repoQuerySQL.navMin';
let navMin = false;
try{ navMin = localStorage.getItem(NAV_MIN_LS) === '1'; }catch(e){}
function toggleNavMin(v){
  navMin = v === undefined ? !navMin : !!v;
  try{ localStorage.setItem(NAV_MIN_LS, navMin ? '1' : '0'); }catch(e){}
  $('#app').classList.toggle('navmin', navMin); renderNav();
}
const NAV_GROUPS = NAV.reduce((g, [k, l]) => { if(k[0] === '#') g.push({id:k, lbl:l, items:[]}); else if(g.length) g[g.length - 1].items.push([k, l]); return g; }, []);
let navClosed = new Set(), navCur = null;
try{ navClosed = new Set(JSON.parse(localStorage.getItem(NAV_LS)) || []); }catch(e){}
function saveNav(){ try{ localStorage.setItem(NAV_LS, JSON.stringify([...navClosed])); }catch(e){} }
const curView = () => ui.view === 'detail' ? 'query' : ui.view === 'procdetail' ? 'proc' : ui.view === 'rdetail' ? REPO[ui.rdraft.t].nav : ui.view === 'tfdetail' ? 'tf' : ui.view;
function renderNav(){
  const cur = curView();
  // quando si cambia pagina la sezione che la contiene si apre da sola
  if(cur !== navCur){
    navCur = cur;
    const g = NAV_GROUPS.find(x => x.items.some(i => i[0] === cur));
    if(g && navClosed.delete(g.id)) saveNav();
  }
  const item = (k, l) => `<button class="navi ${cur === k ? 'on' : ''}" data-act="nav" data-v="${k}"${navMin ? ` title="${esc(l)}"` : ''}${cur === k ? ' aria-current="page"' : ''}><span class="navico" aria-hidden="true">${NAV_ICO[k] || '•'}</span><span>${l}</span></button>`;
  const tog = `<button class="navtog" data-act="navmin" title="${navMin ? 'Apri la barra laterale' : 'Richiudi la barra laterale'} (Ctrl+\\)" aria-label="${navMin ? 'Apri la barra laterale' : 'Richiudi la barra laterale'}" aria-expanded="${!navMin}">${navMin ? '»' : '«'}</button>`;
  $('#nav').innerHTML = `<div class="navhead"><h1>Repository Personale</h1>${tog}</div>` + item('home', 'Home')
    + NAV_GROUPS.map(g => { const open = !navClosed.has(g.id), has = g.items.some(i => i[0] === cur);
      return `<button class="navgrp ${has && !open ? 'has-on' : ''}" data-act="navgrp" data-g="${g.id}" aria-expanded="${open}"${navMin ? ` title="${esc(g.lbl)}"` : ''}><span class="navico" aria-hidden="true">${NAV_GRP_ICO[g.id] || '•'}</span><span class="navlbl">${g.lbl}</span><span class="navchev" aria-hidden="true">▾</span></button><div class="navsec" data-sec="${g.id}" ${open ? '' : 'hidden'}>${g.items.map(i => item(i[0], i[1])).join('')}</div>`; }).join('')
    + `<div class="navfoot"><div class="navtools" style="margin:0 0 6px"><button data-act="navall" data-v="1">Espandi tutto</button><button data-act="navall" data-v="0">Comprimi tutto</button></div><button class="navi" data-act="theme" title="Cambia tema (Ctrl+Shift+T)"><span class="navico" aria-hidden="true">🌓</span><span>Cambia tema</span></button><button class="navi" data-act="nav" data-v="utenti" title="Utente attivo per i log applicativi"><span class="navico" aria-hidden="true">👤</span><span>${actorName() ? esc(actorName()) : '<span class="muted">Nessun utente attivo</span>'}</span></button></div>`;
}
function render(){
  if(ui.view !== 'assoc') ui.undo = null;
  if(ui.intModal && ui.view !== 'detail') closeIntModal();
  if(ui.cenModal && ui.view !== 'clienti') cenClose();
  $('#app').classList.toggle('home', ui.view === 'home');
  $('#app').classList.toggle('navmin', navMin);
  renderNav();
  const views = {unione:viewUnione, home:viewHome, versioni:viewVersioni, query:viewList, detail:viewDetail, clienti:viewClienti, prodotti:viewProdotti, moduli:viewModuli, middleware:viewMiddleware, mwassoc:viewMwAssoc, dbms:viewDbms, assoc:viewAssoc, config:viewConfig, proc:viewProcList, procdetail:viewProcDetail, impo:viewImpo, intsql:viewIntSQL, glossario:viewGlossario, utenti:viewUtenti, log:viewLog, rdetail:viewRepDetail, tf:viewTf, tfdetail:viewTfDetail, hl7:viewHl7, manuale:viewManuale};
  REPO_KEYS.forEach(k => { views[k] = () => viewRepList(k); });
  $('#main').innerHTML = views[ui.view]();
  renderBanner(); afterRender(); h7After(); svDiff();
}
const nm = (k, id) => (state[k].find(x => x.id === id) || {}).nome || '—';

/* ---- Home ---- */
const HOME = [
  ['Repository DB', 'g-rep', [
    ['query','📚','Query','Repository delle query SQL con versioni e varianti', () => state.query.length],
    ['procdb','⚙️','Procedure DB','Stored procedure con codice, DBMS, prodotti, clienti e versioni', () => state.repo.procdb.length],
    ['funcdb','ƒ','Funzioni DB','Funzioni del database con parametri e valore restituito', () => state.repo.funcdb.length],
    ['trigdb','⚡','Trigger DB','Trigger con tabella, momento ed eventi', () => state.repo.trigdb.length],
    ['intsql','🔍','intSQL','Analisi del SQL: rischi sui dati, diagramma dei join, oggetti, compatibilità', () => state.query.length],
    ['glossario','📘','Glossario colonne','Significato funzionale delle colonne, usato da intSQL; colonne da censire e usi diversi', () => state.glossario.length]]],
  ['Repository applicativo', 'g-app', [
    ['js','📜','JavaScript','Script e plugin JavaScript', () => state.repo.js.length],
    ['job','⏱️','Job applicativi','Job schedulati e relativo codice', () => state.repo.job.length],
    ['analisi','🧭','Analisi codice','Analisi di bug per prodotto, cliente e versione', () => state.repo.analisi.length],
    ['proc','📋','Procedure','Procedure operative collegate a query, clienti e prodotti', () => state.procedure.length],
    ['tf','🧪','Test funzionali e aggiornamenti','Rapporti dei test post aggiornamento o implementazione, con template ed export Excel / PDF', () => state.testRep.length]]],
  ['Repository integrazioni', 'g-int', [
    ['hl7','🏥','HL7 Transformation Studio','Editor XSLT per messaggi HL7, prova e salvataggio nei fogli di stile', () => state.repo.stili.filter(o => o.autore === 'HL7 Studio').length],
    ['stili','🎨','Fogli di stile','XSL / CSS associati a middleware, clienti e versioni', () => state.repo.stili.length],
    ['canali','🔌','Canali','Canali dei middleware con script e trasformazioni', () => state.repo.canali.length],
    ['mirth','📤','Export canali Mirth','File XML esportati da Mirth Connect: archiviali e riscaricali per reimportarli', () => state.repo.mirth.length]]],
  ['Moduli, prodotti e clienti', 'g-ana', [
    ['moduli','🧩','Moduli','Ogni modulo con i suoi prodotti collegati e phase out', () => state.anaProd.filter(a => !a.sistema).length],
    ['prodotti','📦','Prodotti','Anagrafica dei prodotti, versioni e modulo di appartenenza', () => state.prodotti.length],
    ['versioni','🏷️','Versioni prodotti','Rilasci, stato e utilizzo di ogni versione', () => state.prodotti.reduce((n, p) => n + p.versioni.length, 0)],
    ['clienti','🏢','Clienti','Anagrafica clienti e censimento dell\'impianto', () => state.clienti.length],
    ['assoc','🔗','Prodotti ↔ Clienti','Quali prodotti usa ciascun cliente', () => state.assoc.length],
    ['config','⚙️','Configurazioni','Versione installata, CAM e note per cliente', () => state.assoc.length]]],
  ['Middleware', 'g-app', [
    ['middleware','🛰️','Middleware e versioni','Anagrafica middleware e rilasci', () => state.middleware.length],
    ['mwassoc','🔗','Middleware ↔ Clienti','Installazioni, versioni e host presso i clienti', () => state.assocMw.length]]],
  ['Sistema', 'g-sys', [
    ['dbms','🗄️','Tipologie DBMS','Elenco dei database supportati', () => state.dbms.length],
    ['utenti','👤','Utenti','Utenti con flag Author e User, alias e utente attivo per i log applicativi', () => state.utenti.length],
    ['log','🧾','Log di sistema','Registro delle modifiche principali con utente, data e categoria', () => recentActivity().length],
    ['manuale','📖','Manuale utente','Guida alle funzioni e scorciatoie, scaricabile', null],
    ['unione','🔀','Unisci repository','Unisce due repository JSON, con anteprima e scelta sui conflitti', null],
    ['impo','💾','Impostazioni e dati','Salvataggio, backup, import/export, registro modifiche', null]]]
];
function relTime(t){
  const s = Math.max(0, (Date.now() - t) / 1000);
  if(s < 60) return 'adesso';
  const m = s / 60; if(m < 60) return Math.floor(m) + ' min fa';
  const h = m / 60; if(h < 24){ const x = Math.floor(h); return x + (x === 1 ? ' ora fa' : ' ore fa'); }
  const d = h / 24; if(d < 2) return 'ieri'; if(d < 30) return Math.floor(d) + ' giorni fa';
  return new Date(t).toLocaleDateString('it-IT');
}
function logAct(ico, txt, who, cat, ref){
  cat = cat || inferCat(txt); if(!logOn(cat)) return;
  const now = Date.now(), prev = state.attivita[state.attivita.length - 1];
  if(prev && ref && prev.ref === ref && prev.txt === txt && now - prev.t < 60000){ prev.t = now; return; }   // salvataggi ripetuti ravvicinati: un solo evento
  state.attivita.push({t: now, ico, txt, who: who || actorName() || '', cat, ref: ref || ''});
  if(state.attivita.length > 1000) state.attivita.splice(0, state.attivita.length - 1000);
}
// Attività recenti: ricavate dai dati esistenti (creazione, versioni, modifiche di query e procedure) + eventi registrati (eliminazioni, anagrafiche, import)
function recentActivity(){
  const ev = [], logged = state.attivita;
  const dup = (ref, t) => logged.some(a => a.ref === ref && Math.abs(a.t - t) < 5000);   // evento già registrato con l'utente: non duplicarlo
  const push = (e, cat) => { e.cat = cat; if(logOn(cat) && !(e.id && dup(e.id, e.t))) ev.push(e); };
  state.query.forEach(q => {
    const revs = [...q.revisioni].sort((a, b) => a.n - b.n), r1 = revs[0];
    let last = 0;
    if(q.creata){
      const byInt = !!r1 && r1.autore === 'intSQL';
      push({t: q.creata, ico: byInt ? '🧪' : '🆕', txt: (q.baseId ? 'Nuova variante «' : 'Nuova query «') + q.titolo + '»', who: byInt ? 'intSQL' : authLbl(q.author), act: 'openq', id: q.id}, 'query');
      last = q.creata;
    }
    revs.forEach(r => { if(r.n > 1 && r.data){ push({t: r.data, ico: r.autore === 'intSQL' ? '🧪' : '📝', txt: 'Versione v' + r.n + ' di «' + q.titolo + '»', who: r.autore || '', act: 'openq', id: q.id}, 'query'); last = Math.max(last, r.data); } });
    if(q.aggiornata && q.aggiornata - last > 2000) push({t: q.aggiornata, ico: '✏️', txt: 'Modificata «' + q.titolo + '»', who: '', act: 'openq', id: q.id}, 'query');
  });
  state.procedure.forEach(p => {
    if(p.creata) push({t: p.creata, ico: '📋', txt: 'Nuova procedura «' + p.titolo + '»', who: '', act: 'openp', id: p.id}, 'procedure');
    if(p.aggiornata && p.aggiornata - (p.creata || 0) > 2000) push({t: p.aggiornata, ico: '✏️', txt: 'Modificata la procedura «' + p.titolo + '»', who: '', act: 'openp', id: p.id}, 'procedure');
  });
  REPO_KEYS.forEach(t => state.repo[t].forEach(o => {
    if(o.creata) push({t: o.creata, ico: REPO[t].ico, txt: REPO[t].lbl + ': aggiunto «' + o.titolo + '»', who: '', act: 'openr', id: o.id, rt: t}, 'repo');
    if(o.aggiornata && o.aggiornata - (o.creata || 0) > 2000) push({t: o.aggiornata, ico: '✏️', txt: REPO[t].lbl + ': modificato «' + o.titolo + '»', who: '', act: 'openr', id: o.id, rt: t}, 'repo');
  }));
  state.attivita.forEach(a => { if(logOn(a.cat)) ev.push({t: a.t, ico: a.ico, txt: a.txt, who: authLbl(a.who), cat: a.cat, act: a.ref && a.cat === 'query' ? 'openq' : a.ref && a.cat === 'procedure' ? 'openp' : '', id: a.ref || ''}); });
  return ev.filter(e => e.t).sort((a, b) => b.t - a.t);
}
function viewHome(){
  const ev = recentActivity(), week = Date.now() - 7 * 864e5, vars = state.query.filter(q => q.baseId).length;
  const kpi = [
    ['query', 'Query', state.query.length, vars ? 'di cui ' + vars + (vars === 1 ? ' variante' : ' varianti') : 'nessuna variante'],
    ['query', 'Workaround aziendali', state.query.filter(q => q.origine === 'workaround').length, 'query di origine workaround'],
    ['query', 'Senza Author', state.query.filter(q => !q.author).length, 'da completare'],
    ['', 'Attività 7 giorni', ev.filter(e => e.t >= week).length, 'creazioni, versioni, modifiche']
  ];
  const shown = ev.slice(0, ui.actN);
  const feed = shown.length
    ? shown.map(e => `<div class="act-i" ${e.act ? `data-act="${e.act}" data-id="${esc(e.id)}"${e.rt ? ` data-t="${e.rt}"` : ''}` : ''}><span class="act-ico">${e.ico}</span><div><div class="act-t">${esc(e.txt)}</div><div class="muted act-m">${e.who ? esc(e.who) + ' · ' : ''}<span title="${esc(fmt(e.t))}">${relTime(e.t)}</span></div></div></div>`).join('')
    : '<p class="muted">Nessuna attività registrata.</p>';
  return `<div class="home-wrap"><div class="home-top"><label class="muted" title="Utente attivo per i log applicativi">👤 Utente attivo <select data-uactive="1" style="width:auto;min-width:150px"><option value="">— Nessuno —</option>${userSel().sort((a, b) => a.nome.localeCompare(b.nome)).map(u => `<option value="${u.id}" ${activeUser() && activeUser().id === u.id ? 'selected' : ''}>${esc(u.nome)}</option>`).join('')}</select></label> <button data-act="nav" data-v="utenti" title="Gestisci utenti">Utenti</button> <button data-act="theme" title="Cambia tema (Ctrl+Shift+T)">🌓 Tema</button> <button class="dng" data-act="exitapp" title="Salva e chiude Repository (anche chiudendo l'ultima scheda del browser l'applicazione si ferma da sola dopo pochi secondi)">⏻ Chiudi l'applicazione</button></div>
  <div class="hero"><div><h1>Repository Personale</h1><p class="muted">Versione ${CHANGELOG[0].v} · ${state.query.length} query · ${state.procedure.length} procedure · ${state.clienti.length} clienti</p></div>
  <div class="hero-act"><input id="hsearch" placeholder="🔎 Cerca nelle query (titolo, SQL, Author…)"><button class="pri" data-act="hsearch">Cerca</button><button data-act="newq">+ Nuova query</button><button data-act="newp">+ Nuova procedura</button></div></div>
  <div class="kpis">${kpi.map(([v, l, n, s]) => `<div class="kpi" ${v ? `data-act="nav" data-v="${v}"` : ''}><div class="n">${n}</div><div class="l">${l}</div><div class="s">${s}</div></div>`).join('')}</div>
  <div class="home-cols"><div>${HOME.map(([t, cls, items]) => `<div class="hsec"><h3>${t}</h3><div class="home-grid2">${items.map(([k, ico, l, d, n]) => `<button class="tile ${cls}" data-act="nav" data-v="${k}">${n ? `<span class="badge">${n()}</span>` : ''}<span class="ico">${ico}</span><b>${l}</b><span class="muted">${d}</span></button>`).join('')}</div></div>`).join('')}</div>
  <aside class="feed card"><h3 style="margin-top:0">Attività recenti</h3>${feed}${ev.length > shown.length ? `<div class="bar" style="margin:10px 0 0"><button class="sm" data-act="actmore">Mostra altre (${ev.length - shown.length})</button></div>` : ''}</aside></div></div>`;
}

/* ---- Versioni prodotto ---- */
const STATI_VER = [['attiva','Attiva'],['test','In test'],['obsoleta','Obsoleta']];
function viewVersioni(){
  if(!state.prodotti.length) return `<h2>Versioni prodotti</h2><p class="muted">Censisci almeno un prodotto per gestirne le versioni.</p>`;
  const prods = [...state.prodotti].sort((a, b) => a.nome.localeCompare(b.nome)).filter(p => !ui.vprod || p.id === ui.vprod);
  return `<h2>Versioni prodotti</h2>
  <p class="muted">Per ogni versione: data di rilascio, stato, note di rilascio e dove è in uso (clienti con quella versione installata e query associate).</p>
  <div class="row"><select data-vfilter="1"><option value="">Tutti i prodotti</option>${[...state.prodotti].sort((a, b) => a.nome.localeCompare(b.nome)).map(p => `<option value="${p.id}" ${p.id === ui.vprod ? 'selected' : ''}>${esc(modLbl(p.id))}</option>`).join('')}</select></div>
  ${prods.map(p => `<div class="card">
    <div style="margin-bottom:8px"><b style="font-size:15px">${esc(modLbl(p.id))}</b> ${p.descrizione ? `<span class="muted">· ${esc(p.descrizione)}</span>` : ''}</div>
    ${p.versioni.length ? `<div style="overflow:auto"><table><thead><tr><th>Versione</th><th style="width:150px">Rilascio</th><th style="width:120px">Stato</th><th>Note di rilascio</th><th>Clienti installati</th><th>Query</th><th></th></tr></thead><tbody>
    ${p.versioni.map(v => {
      const cl = state.assoc.filter(a => a.p === p.id && a.versioneId === v.id);
      const qs = state.query.filter(q => q.revisioni.some(r => (r.verProdIds || []).includes(v.id)));
      const at = `data-p="${p.id}" data-id="${v.id}"`;
      return `<tr><td><input data-vedit="nome" ${at} value="${esc(v.nome)}"></td>
      <td><input type="date" data-vedit="data" ${at} value="${esc(v.data)}"></td>
      <td><select data-vedit="stato" ${at}>${STATI_VER.map(([k, l]) => `<option value="${k}" ${v.stato === k ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
      <td><textarea data-vedit="note" ${at} rows="2" placeholder="Novità, correzioni…">${esc(v.note)}</textarea></td>
      <td>${cl.map(a => `<span class="badge">${esc(nm('clienti', a.c))}</span>`).join('') || '<span class="muted">—</span>'}</td>
      <td>${qs.length ? `<div class="muted" style="margin-bottom:3px">${qs.length} query</div>` + qs.map(q => `<span class="badge" data-act="openq" data-id="${q.id}" style="cursor:pointer" title="Apri query">${esc(q.titolo)}</span>`).join('') : '<span class="muted">—</span>'}</td>
      <td><button class="sm dng" data-act="delver" data-id="${p.id}" data-v="${v.id}">Elimina</button></td></tr>`;
    }).join('')}
    </tbody></table></div>` : '<p class="muted" style="margin:0 0 8px">Nessuna versione censita.</p>'}
    <form data-form="addver" data-id="${p.id}" class="row" style="margin:10px 0 0"><input name="nome" placeholder="Nuova versione (es. 5.2.1)" required><button class="pri">Aggiungi versione</button></form>
  </div>`).join('')}`;
}

/* ---- Anagrafiche ---- */
function viewClienti(){
  return `<h2>Censimento clienti</h2>
  <form data-form="add" data-k="clienti" class="row"><input name="nome" placeholder="Nome cliente" required><input name="note" placeholder="Note (facoltative)"><button class="pri">Aggiungi</button></form>
  <table class="tbl-cli"><thead><tr><th>Nome</th><th>Note</th><th></th></tr></thead><tbody>
  ${[...state.clienti].sort((a,b)=>a.nome.localeCompare(b.nome)).map(c => {
    return `<tr><td><input data-edit="clienti" data-id="${c.id}" data-f="nome" value="${esc(c.nome)}"></td><td><input data-edit="clienti" data-id="${c.id}" data-f="note" value="${esc(c.note)}"></td><td style="white-space:nowrap"><button class="sm" data-act="cenopen" data-id="${c.id}" title="Censimento di tutto ciò che è associato all'impianto del cliente">📋 Impianto</button> <button class="sm dng" data-act="del" data-k="clienti" data-id="${c.id}">Elimina</button></td></tr>`;
  }).join('') || '<tr><td colspan="3" class="muted">Nessun cliente censito.</td></tr>'}
  </tbody></table>`;
}
