'use strict';
/* ================= Eventi ================= */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if(!b) return;
  if(b.tagName === 'TR' && e.target.closest('button,input,select')) return;
  act(b.dataset.act, b.dataset, b);
});
function act(a, ds, el){
  const d = ui.draft;
  if(/^cen(open|close|go)$/.test(a)){ cenAct(a, ds); return; }
  if(/^tf[a-z]+$/.test(a)){ tfAct(a, ds); return; }
  if(/^gl[a-z]+$/.test(a)){ glAct(a, ds, el); return; }
  if(a.startsWith('h7')){ h7Act(a, ds); return; }
  if(a.startsWith('mirth')){ mirthAct(a, ds); return; }
  if(/^sv(new|load|def|del|diff)$/.test(a)){ svAct(a, ds); return; }
  if(a === 'mgall' || a === 'mgdl' || a === 'mgapply'){ mgAct(a, ds); return; }
  switch(a){
    case 'nav': if(ui.view === 'tfdetail'){ if(!tfLeave()) return; } else if((ui.view === 'detail' || ui.view === 'procdetail' || ui.view === 'rdetail') && !confirm('Uscire senza salvare le modifiche?')) return; ui.view = ds.v; ui.draft = null; ui.pdraft = null; ui.rdraft = null; ui.tdraft = null; render(); break;
    case 'back': if(!confirm('Uscire senza salvare le modifiche?')) return; ui.view = 'query'; ui.draft = null; render(); break;
    case 'newq': openDraft(newQuery(), true); break;
    case 'openq': { const q = state.query.find(x => x.id === ds.id); if(q) openDraft(JSON.parse(JSON.stringify(q)), false); break; }
    case 'saveq': saveQuery(false); break;
    case 'saveq-new': saveQuery(true); break;
    case 'delq': {
      const q = d.q, nv = state.query.filter(x => x.baseId === q.id).length;
      if(nv){ alert('Impossibile eliminare: la query ha ' + nv + ' variant' + (nv > 1 ? 'i' : 'e') + '. Eliminale prima.'); return; }
      const np = state.procedure.filter(p => p.queryIds.includes(q.id)).length;
      if(!confirm('Eliminare definitivamente la query "' + q.titolo + '" e tutte le sue versioni?' + (np ? ' Verrà scollegata da ' + np + ' procedur' + (np > 1 ? 'e' : 'a') + '.' : ''))) return;
      logAct('🗑️', 'Query eliminata «' + q.titolo + '»');
      state.procedure.forEach(p => { p.queryIds = p.queryIds.filter(id => id !== q.id); });
      state.query = state.query.filter(x => x.id !== q.id); commit(); ui.view = 'query'; ui.draft = null; render(); break;
    }
    case 'lock': syncDraft(); d.q.lock[ds.f] = !d.q.lock[ds.f]; render(); break;
    case 'rev': { syncDraft(); const r = d.q.revisioni.find(x => x.n === +ds.n); d.viewRev = r.n; d.sql = r.sql; d.note = r.note; d.verProdIds = r.verProdIds || []; render(); break; }
    case 'delrev': {
      if(!confirm('Eliminare la versione v' + ds.n + '?')) return; syncDraft();
      d.q.revisioni = d.q.revisioni.filter(x => x.n !== +ds.n);
      if (d.q.revisioni.length > 0 && !d.q.revisioni.some(r => r.isDefault)) {
          const newLatest = d.q.revisioni.reduce((m, r) => Math.max(m, r.n), 0);
          const defR = d.q.revisioni.find(r => r.n === newLatest);
          if (defR) defR.isDefault = true;
      }
      const last = d.q.revisioni.find(r => r.n === maxRev(d.q));
      d.viewRev = last ? last.n : null;
      d.sql = last ? last.sql : '';
      d.note = last ? last.note : '';
      d.verProdIds = last ? (last.verProdIds || []) : [];
      if(!d.isNew){ const i = state.query.findIndex(x => x.id === d.q.id); if(i >= 0){ state.query[i].revisioni = JSON.parse(JSON.stringify(d.q.revisioni)); commit(); } }
      render(); break;
    }
    case 'toggledef': {
      syncDraft();
      const targetN = +ds.n;
      d.q.revisioni.forEach(r => {
        r.isDefault = (r.n === targetN);
      });
      if(!d.isNew){
        const i = state.query.findIndex(x => x.id === d.q.id);
        if(i >= 0){ state.query[i].revisioni = JSON.parse(JSON.stringify(d.q.revisioni)); commit(); }
      }
      render();
      break;
    }
    case 'newvar': {
      if(d.isNew){ toast('Salva prima la query base'); return; }
      const base = state.query.find(x => x.id === d.q.id), last = base.revisioni.find(r => r.n === maxRev(base));
      const v = JSON.parse(JSON.stringify(base)); v.id = uid(); v.baseId = base.id; v.author = ((activeUser() && activeUser().author) ? activeUser().nome : '') || base.author || ''; v.titolo = base.titolo + ' (variante)'; v.revisioni = []; v.creata = v.aggiornata = Date.now();
      openDraft(v, true, {sql: last ? last.sql : '', verProdIds: last ? (last.verProdIds || []) : []}); break;
    }
    case 'addassoc': {
      syncDraft(); const p = d.selP;
      if(!p){ toast('Seleziona prima un prodotto'); return; }
      const cs = [...document.querySelectorAll('#qform input[data-selc]:checked')].map(x => x.value);
      if(!d.q.prodotti.includes(p)) d.q.prodotti.push(p);
      d.q.clienti = d.q.clienti.filter(x => x.p !== p).concat(cs.map(c => ({p, c})));
      render(); break;
    }
    case 'rmprod': syncDraft(); d.q.prodotti = d.q.prodotti.filter(x => x !== ds.p); d.q.clienti = d.q.clienti.filter(x => x.p !== ds.p); render(); break;
    case 'rmcli': syncDraft(); d.q.clienti = d.q.clienti.filter(x => !(x.p === ds.p && x.c === ds.c)); render(); break;
    case 'upper': { const ta = $('#sql'); ta.value = upperKeywords(ta.value); ta.dispatchEvent(new Event('input')); break; }
    case 'copy': navigator.clipboard.writeText($('#sql').value).then(() => toast('SQL copiato'), () => toast('Copia non riuscita')); break;
    case 'del': deleteEntity(ds.k, ds.id); break;
    case 'delassoc': {
      const used = state.query.filter(q => q.clienti.some(x => x.p === ds.p && x.c === ds.c)).length + state.procedure.filter(pr => pr.clienti.some(x => x.p === ds.p && x.c === ds.c)).length + REPO_KEYS.reduce((n, k) => n + state.repo[k].filter(o => o.clienti.some(x => x.p === ds.p && x.c === ds.c)).length, 0);
      if(used && !confirm('Questa associazione è usata da ' + used + ' query/procedure: verrà rimossa anche da queste. Procedere?')) return;
      state.assoc = state.assoc.filter(a => !(a.p === ds.p && a.c === ds.c));
      state.query.forEach(q => { q.clienti = q.clienti.filter(x => !(x.p === ds.p && x.c === ds.c)); });
      state.procedure.forEach(pr => { pr.clienti = pr.clienti.filter(x => !(x.p === ds.p && x.c === ds.c)); });
      repoDropAssoc(ds.p, ds.c);
      commit(); render();
      break;
    }
    case 'delver': {
      const p = state.prodotti.find(x => x.id === ds.id);
      if(state.query.some(q => q.revisioni.some(r => (r.verProdIds || []).includes(ds.v)))){ alert('Versione usata da una o più query: impossibile eliminarla.'); return; }
      if(REPO_KEYS.some(k => state.repo[k].some(o => o.versioni.some(x => x.v === ds.v) || o.versioneId === ds.v))){ alert('Versione usata da uno o più elementi del repository: impossibile eliminarla.'); return; }
      if(state.testRep.some(r => r.versioneId === ds.v || r.versionePrecId === ds.v)){ alert('Versione usata da uno o più rapporti di test funzionali: impossibile eliminarla.'); return; }
      state.assoc.forEach(a => { if(a.versioneId === ds.v) a.versioneId = ''; });
      p.versioni = p.versioni.filter(v => v.id !== ds.v); commit(); render(); break;
    }
    // MODIFICA #14: Gestione etichette
    case 'addtag': {
      syncDraft();
      const f = $('#qform');
      const nome = f.newTag.value.trim();
      const color = f.tagColor.value;
      if(!nome){ toast('Inserisci un nome per l\'etichetta'); return; }
      if(d.q.tags.some(t => t.nome.toLowerCase() === nome.toLowerCase())){
        toast('Etichetta già esistente'); return;
      }
      d.q.tags.push({id: uid(), nome, color});
      render();
      break;
    }
    case 'rmtag': {
      syncDraft();
      d.q.tags = d.q.tags.filter(t => t.id !== ds.tagid);
      if(!d.isNew){
        const i = state.query.findIndex(x => x.id === d.q.id);
        if(i >= 0){ state.query[i].tags = JSON.parse(JSON.stringify(d.q.tags)); commit(); }
      }
      render();
      break;
    }
    // ---- Procedure ----
    case 'theme': toggleTheme(); break;
    case 'mandl': manDownload(); break;
    case 'navgrp': { if(!navClosed.delete(ds.g)) navClosed.add(ds.g); saveNav(); renderNav(); const h = $(`#nav [data-g="${ds.g}"]`); if(h) h.focus(); break; }
    case 'navmin': toggleNavMin(); { const t = $('#nav .navtog'); if(t) t.focus(); } break;
    case 'navall': navClosed = new Set(ds.v === '1' ? [] : NAV_GROUPS.map(g => g.id)); saveNav(); renderNav(); break;
    case 'hsearch': { const i = $('#hsearch'); ui.filters.text = i ? i.value : ''; ui.view = 'query'; render(); break; }
    case 'actmore': ui.actN += 10; render(); break;
    case 'intopen': openIntModal(); break;
    case 'intclose': closeIntModal(); break;
    case 'inttab2': ui.intModalTab = ds.k; updateInt(); break;
    case 'gz': {
      const bx = el && el.closest('.gblock'), sv = bx && bx.querySelector('svg.gsvg'); if(!sv) break;
      const W0 = +sv.dataset.w, k = ds.d;
      if(k === 'fit'){ sv.style.maxWidth = W0 + 'px'; sv.style.width = '100%'; }
      else if(k === '1'){ sv.style.maxWidth = 'none'; sv.style.width = W0 + 'px'; }
      else { const cur = sv.getBoundingClientRect().width; sv.style.maxWidth = 'none'; sv.style.width = Math.max(240, Math.min(W0 * 4, cur * (k === '+' ? 1.25 : 0.8))) + 'px'; }
      sv.style.height = 'auto'; break;
    }
    case 'gsvg': { const bx = el && el.closest('.gblock'), sv = bx && bx.querySelector('svg.gsvg'); if(sv) gExport(sv, ds.t); break; }
    case 'inttab': ui.intTab = ds.t; render(); break;
    case 'compatopen': compatOpen(ds.id); break;
    case 'compatclose': if(ui.compat && compatChanged(ui.compat) && !confirm('Chiudere senza salvare? Il testo di lavoro andrà perso.')) return; ui.compat = null; render(); break;
    case 'compatrecalc': { const c = ui.compat; if(!c) break; if(c.manual && !confirm('Il testo di lavoro è stato modificato a mano: ricalcolarlo fa perdere i ritocchi. Procedere?')) return; c.work = compatBuild(c); c.manual = false; c.done = false; render(); break; }
    case 'compatsave': compatSave(ds.m); break;
    case 'falso': intFalso(ds.key, ds.code, ds.titolo); break;
    case 'falsoundo': intFalsoUndo(ds.key); break;
    case 'falsoclear': if(confirm('Ripristinare tutti i falsi allarmi segnalati?')){ state.falsiAllarmi = []; commit(); render(); } break;
    case 'diffswap': {
      const x = d.cmpA; d.cmpA = d.cmpB; d.cmpB = x;
      const sa = $('[data-diff="A"]'), sb = $('[data-diff="B"]'); if(sa) sa.value = d.cmpA; if(sb) sb.value = d.cmpB;
      updateDiff(); break;
    }
    case 'diffrev': {
      const n = +ds.n, prev = d.q.revisioni.filter(r => r.n < n).reduce((m, r) => Math.max(m, r.n), 0);
      if(!prev){ toast('Nessuna versione precedente con cui confrontare'); return; }
      d.cmpA = 'r' + prev; d.cmpB = 'r' + n;
      const sa = $('[data-diff="A"]'), sb = $('[data-diff="B"]'); if(sa) sa.value = d.cmpA; if(sb) sb.value = d.cmpB;
      updateDiff(); const pnl = $('#diffpanel'); if(pnl) pnl.scrollIntoView({behavior: 'smooth'}); break;
    }
    case 'newp': openPDraft(newProc(), true); break;
    case 'openp': { const p = state.procedure.find(x => x.id === ds.id); if(p) openPDraft(JSON.parse(JSON.stringify(p)), false); break; }
    case 'openproc': { if(!confirm('Uscire senza salvare le modifiche alla query?')) return; const p = state.procedure.find(x => x.id === ds.id); if(p){ ui.draft = null; openPDraft(JSON.parse(JSON.stringify(p)), false); } break; }
    case 'pgoq': { if(!confirm('Uscire senza salvare le modifiche alla procedura?')) return; const q = state.query.find(x => x.id === ds.id); if(q){ ui.pdraft = null; openDraft(JSON.parse(JSON.stringify(q)), false); } break; }
    case 'pback': if(!confirm('Uscire senza salvare le modifiche?')) return; ui.view = 'proc'; ui.pdraft = null; render(); break;
    case 'savep': saveProc(); break;
    case 'delp': {
      const p = ui.pdraft.p;
      if(!confirm('Eliminare definitivamente la procedura "' + p.titolo + '"?')) return;
      logAct('🗑️', 'Procedura eliminata «' + p.titolo + '»');
      state.procedure = state.procedure.filter(x => x.id !== p.id); commit(); ui.view = 'proc'; ui.pdraft = null; render(); break;
    }
    case 'paddassoc': {
      syncProc(); const pd = ui.pdraft, pr = pd.selP;
      if(!pr){ toast('Seleziona prima un prodotto'); return; }
      const cs = [...document.querySelectorAll('#pform input[data-selc]:checked')].map(x => x.value);
      if(!pd.p.prodotti.includes(pr)) pd.p.prodotti.push(pr);
      pd.p.clienti = pd.p.clienti.filter(x => x.p !== pr).concat(cs.map(c => ({p: pr, c})));
      render(); break;
    }
    case 'prmprod': syncProc(); ui.pdraft.p.prodotti = ui.pdraft.p.prodotti.filter(x => x !== ds.p); ui.pdraft.p.clienti = ui.pdraft.p.clienti.filter(x => x.p !== ds.p); render(); break;
    case 'prmcli': syncProc(); ui.pdraft.p.clienti = ui.pdraft.p.clienti.filter(x => !(x.p === ds.p && x.c === ds.c)); render(); break;
    case 'paddq': {
      syncProc(); const pd = ui.pdraft, id = $('#pform').elements.selQ.value;
      if(!id){ toast('Seleziona prima una query'); return; }
      if(!pd.p.queryIds.includes(id)) pd.p.queryIds.push(id);
      render(); break;
    }
    case 'prmq': syncProc(); ui.pdraft.p.queryIds = ui.pdraft.p.queryIds.filter(x => x !== ds.id); render(); break;
    case 'newr': case 'openr': case 'saver': case 'rback': case 'delr': case 'ogtab': case 'raddassoc': case 'rrmprod': case 'rrmcli': case 'rrmver': case 'raddlink': case 'rrmlink': case 'rgolink': repoActs(a, ds); break;
    case 'delana': case 'delmw': case 'delmwver': case 'modall': case 'openadd': case 'linkprod': case 'unlinkprod': mwActs(a, ds); break;
    case 'savenow': dbRetry(); break;
    case 'hidebk': ui.hideBk = true; renderBanner(); break;
    case 'reload': if(confirm('Ricaricare i dati dal database? Le modifiche non salvate di questa scheda andranno perse.')){ unloadOk = true; location.reload(); } break;
    case 'export': exportJson(); break;
    case 'import': $('#importFile').click(); break;
    case 'exitapp': appExit(); break;
    case 'reset':
      if(!confirm('Cancellare TUTTI i dati? L\'operazione non è annullabile (il file collegato verrà sovrascritto).')) return;
      state = defaultState(); logAct('🧹', 'Tutti i dati sono stati cancellati', '', 'dati'); commit(); ui.view = 'query'; render(); break;
  }
}
function deleteEntity(k, id){
  const Q = state.query;
  const inQ = k === 'clienti' ? Q.filter(q => q.clienti.some(x => x.c === id)).length : k === 'prodotti' ? Q.filter(q => q.prodotti.includes(id)).length : Q.filter(q => q.dbmsId === id).length;
  const P = state.procedure, inP = k === 'clienti' ? P.filter(p => p.clienti.some(x => x.c === id)).length : k === 'prodotti' ? P.filter(p => p.prodotti.includes(id)).length : 0;
  const inR = repoUse(k, id) + tfUse(k, id);
  if(inQ || inP || inR){ alert('Impossibile eliminare: è usato da ' + inQ + ' query, ' + inP + ' procedure e ' + inR + ' elementi del repository (oggetti, analisi, integrazioni, test funzionali). Rimuovi prima i collegamenti.'); return; }
  const na = state.assoc.filter(a => a.p === id || a.c === id).length;
  if(!confirm('Eliminare "' + nm(k, id) + '"' + (na ? ' e le sue ' + na + ' associazioni' : '') + '?')) return;
  logAct('🗑️', ({clienti: 'Cliente', prodotti: 'Prodotto', dbms: 'DBMS'})[k] + ' eliminato «' + nm(k, id) + '»');
  state[k] = state[k].filter(x => x.id !== id); state.assoc = state.assoc.filter(a => a.p !== id && a.c !== id); state.assocMw = state.assocMw.filter(a => a.c !== id);
  commit(); render();
}
document.addEventListener('toggle', e => { const d = e.target; if(d && d.dataset && d.dataset.mod){ if(d.open) ui.openMods.add(d.dataset.mod); else ui.openMods.delete(d.dataset.mod); } }, true);
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-form]'); if(!f) return; e.preventDefault();
  const fd = Object.fromEntries(new FormData(f).entries());
  if(['addana', 'addmw', 'addmwver', 'addprodmod'].includes(f.dataset.form)){ adminAdd(f, fd); return; }
  if(f.dataset.form === 'add'){
    const o = {id: uid(), nome: fd.nome.trim()};
    if(f.dataset.k === 'clienti') o.note = fd.note || '';
    if(f.dataset.k === 'prodotti'){ o.descrizione = fd.descrizione || ''; o.versioni = []; o.phaseOut = false; o.padreId = fd.padreId || 'nd'; autoPadre(o, state.anaProd); }
    state[f.dataset.k].push(o);
    logAct('➕', ({clienti: 'Nuovo cliente', prodotti: 'Nuovo prodotto', dbms: 'Nuovo DBMS'})[f.dataset.k] + ' «' + o.nome + '»');
  } else if(f.dataset.form === 'addver'){
    const pr = state.prodotti.find(p => p.id === f.dataset.id);
    pr.versioni.push({id: uid(), nome: fd.nome.trim(), data: '', stato: 'attiva', note: ''});
    logAct('🏷️', 'Nuova versione «' + fd.nome.trim() + '» del prodotto «' + pr.nome + '»');
  }
  commit(); render();
});
document.addEventListener('change', e => {
  const t = e.target;
  if(t.id === 'importFile'){ if(t.files[0]) importJson(t.files[0]); t.value = ''; return; }
  if(t.dataset.edit){ const o = state[t.dataset.edit].find(x => x.id === t.dataset.id); if(o){ if(t.dataset.f === 'nome' && !t.value.trim()){ t.value = o.nome; return; } o[t.dataset.f] = t.value; commit(); } return; }
  if(t.dataset.prodfilter){ ui.prodFilter = t.value; render(); return; }
  if(t.dataset.pphase){ const x = state.prodotti.find(y => y.id === t.dataset.pphase); if(x){ x.phaseOut = t.checked; commit(); render(); } return; }
  if(t.dataset.assign){ const x = state.prodotti.find(y => y.id === t.dataset.assign); if(x && t.value){ x.padreId = t.value; ui.openMods.add(t.value); commit(); render(); } return; }
  if(t.dataset.mvedit){ const m = state.middleware.find(x => x.id === t.dataset.m), v = m && m.versioni.find(x => x.id === t.dataset.id); if(v){ if(t.dataset.mvedit === 'nome' && !t.value.trim()){ t.value = v.nome; return; } v[t.dataset.mvedit] = t.value; commit(); } return; }
  if(t.dataset.mconfig){ const x = state.assocMw.find(y => y.p === t.dataset.p && y.c === t.dataset.c); if(x){ x[t.dataset.mconfig] = t.value; commit(); } return; }
  if('massoc' in t.dataset){
    const {p, c} = t.dataset;
    if(t.checked) state.assocMw.push({p, c, versioneId: '', host: '', note: ''});
    else {
      const used = REPO_KEYS.reduce((n, k) => n + state.repo[k].filter(o => o.clienti.some(x => x.p === p && x.c === c)).length, 0);
      if(used && !confirm('Questa associazione è usata da ' + used + ' elementi del repository: verrà rimossa anche da questi. Procedere?')){ t.checked = true; return; }
      state.assocMw = state.assocMw.filter(a => !(a.p === p && a.c === c)); repoDropAssoc(p, c);
    }
    commit(); render(); return;
  }
  if('rvall' in t.dataset || 'rv' in t.dataset){ const det = t.closest('details.ms'); if('rvall' in t.dataset) det.querySelectorAll('input[data-rv]').forEach(b => b.checked = t.checked); msUpdate(det, 'rver'); return; }
  if(t.dataset.rsel === 'prod'){ syncRepo(); const o = ui.rdraft.o; o.versioneId = ''; if(o.prodottoId && o.clienteId && !state.assoc.some(a => a.p === o.prodottoId && a.c === o.clienteId)) o.clienteId = ''; render(); return; }
  if(t.dataset.dq === 'rselp'){ syncRepo(); ui.rdraft.selP = t.value; render(); return; }
  if(t.dataset.rfilter && t.tagName === 'SELECT'){ ui.rfilters[t.dataset.t][t.dataset.rfilter] = t.value; $('#rrows').innerHTML = repoRows(t.dataset.t); return; }
  if(t.dataset.oggtipo){ intSetTipo(t.dataset.oggtipo, t.value); return; }
  if(t.dataset.chiave){ intSetChiave(t.dataset.chiave, t.value); return; }
  if(t.dataset.intopt === 'cambio'){ state.settings.intCambioDbms = t.checked; commit(); render(); return; }
  if(t.dataset.intopt){ state.settings.intChiavi = t.checked; commit(); intCache.clear(); intRefresh(); return; }
  if(t.dataset.compat && ui.compat){
    const c = ui.compat, k = t.dataset.compat;
    if(k === 'da' || k === 'a'){
      if(c.manual && !confirm('Il testo di lavoro è stato modificato a mano: cambiando direzione si perdono i ritocchi. Procedere?')){ render(); return; }
      c[k] = t.value; if(c.da === c.a) c[k === 'da' ? 'a' : 'da'] = altroDial(t.value);
      compatReset(c, true); render(); return;
    }
    if(k === 'sel'){
      if(c.manual && !confirm('Il testo di lavoro è stato modificato a mano: ricalcolandolo si perdono i ritocchi. Procedere?')){ t.checked = !t.checked; return; }
      c.sel[t.dataset.code] = t.checked; c.work = compatBuild(c); c.manual = false; c.done = false; render(); return;
    }
    if(k === 'done'){ c.done = t.checked && compatChanged(c); compatRefresh(); return; }
    if(k === 'dbms'){ c.dbmsId = t.value; return; }
    if(k === 'note'){ c.note = t.value; return; }
    if(k === 'titolo'){ c.titolo = t.value; return; }
  }
  if(t.dataset.diff){ ui.draft['cmp' + t.dataset.diff] = t.value; updateDiff(); return; }
  if(t.dataset.diffopt){ ui.diffOpt[t.dataset.diffopt] = t.checked; updateDiff(); return; }
  if(t.dataset.vfilter){ ui.vprod = t.value; render(); return; }
  if(t.dataset.vedit){
    const pr = state.prodotti.find(x => x.id === t.dataset.p), v = pr && pr.versioni.find(x => x.id === t.dataset.id);
    if(v){
      if(t.dataset.vedit === 'nome' && !t.value.trim()){ t.value = v.nome; return; }
      v[t.dataset.vedit] = t.value; commit();
    }
    return;
  }
  if(t.dataset.config){
    const a = state.assoc.find(x => x.p === t.dataset.p && x.c === t.dataset.c);
    if(a && t.dataset.config === 'cam'){ a.cam = t.value === 'si'; commit(); const el = $('#camcount'); if(el) el.textContent = state.assoc.filter(x => x.cam).length; return; }
    if(a){
      // il menu "versione" salva su versioneId (campo del modello)
      const key = t.dataset.config === 'versione' ? 'versioneId' : t.dataset.config;
      a[key] = t.value;
      commit();
    }
    return;
  }
  if('assoc' in t.dataset){
    const {p, c} = t.dataset;
    if(!assocApply([{p, c, on: t.checked}])){ t.checked = !t.checked; return; }
    render(); return;
  }
  if(t.dataset.logcat){ state.settings.logCat[t.dataset.logcat] = t.checked; commit(); return; }
  if('lockonsave' in t.dataset){ state.settings.lockOnSave = t.checked; commit(); return; }
  if(t.dataset.lockdef){ state.settings.lockDefault[t.dataset.lockdef] = t.checked; commit(); return; }
  if('selall' in t.dataset || 'selc' in t.dataset){
    const det = t.closest('details.ms');
    if('selall' in t.dataset) det.querySelectorAll('input[data-selc]').forEach(b => b.checked = t.checked);
    msUpdate(det, 'clienti'); return;
  }
  if('vpall' in t.dataset || 'vp' in t.dataset){
    const det = t.closest('details.ms');
    if('vpall' in t.dataset) det.querySelectorAll('input[data-vp]').forEach(b => b.checked = t.checked);
    if(ui.draft){
      ui.draft.verProdIds = [...det.querySelectorAll('input[data-vp]:checked')].map(b => b.value);
    }
    msUpdate(det, 'versioni'); return;
  }
  if(t.dataset.dq === 'selp'){ syncDraft(); ui.draft.selP = t.value; render(); return; }
  if(t.dataset.dq === 'pselp'){ syncProc(); ui.pdraft.selP = t.value; render(); return; }
  if(t.dataset.pfilter && t.tagName === 'SELECT'){ ui.pfilters[t.dataset.pfilter] = t.value; $('#prows').innerHTML = procRows(); return; }
  if(t.dataset.filter && t.tagName === 'SELECT'){ ui.filters[t.dataset.filter] = t.value; $('#qrows').innerHTML = listRows(); }
});
document.addEventListener('input', e => {
  const t = e.target;
  if(t.dataset.filter === 'text'){ ui.filters.text = t.value; $('#qrows').innerHTML = listRows(); }
  if(t.dataset.rfilter === 'text'){ ui.rfilters[t.dataset.t].text = t.value; $('#rrows').innerHTML = repoRows(t.dataset.t); }
  if(t.dataset.pfilter === 'text'){ ui.pfilters.text = t.value; $('#prows').innerHTML = procRows(); }
  if(t.dataset.compatwork !== undefined && ui.compat){ ui.compat.work = t.value; ui.compat.manual = true; ui.compat.done = false; compatRefresh(); }
  if(t.dataset.compat === 'note' && ui.compat) ui.compat.note = t.value;
  if(t.dataset.compat === 'titolo' && ui.compat) ui.compat.titolo = t.value;
  if(t.dataset.config === 'note'){
    const a = state.assoc.find(x => x.p === t.dataset.p && x.c === t.dataset.c);
    if(a){ a.note = t.value; commit(); }
  }
});


// MODIFICA #7: Scorciatoie da tastiera
document.addEventListener('keydown', e => {
  if(e.key === 'Tab' && e.target.matches && e.target.matches('textarea.code')){ e.preventDefault(); const ta = e.target; ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end'); return; }
  if(e.ctrlKey && e.key === 's' && ui.view === 'rdetail'){ e.preventDefault(); saveRepo(); return; }
  if(e.ctrlKey && e.key === 's' && ui.view === 'tfdetail'){ e.preventDefault(); tfSave(); return; }
  { const rt = ui.view === 'oggetti' ? ui.ogTab : ui.view; if(e.ctrlKey && e.key === 'n' && REPO[rt] && !REPO[rt].single || e.ctrlKey && e.key === 'n' && ui.view === 'analisi'){ e.preventDefault(); openRepo(rt, newRepo(rt), true); return; } }
  if(e.key === 'Escape' && ui.view === 'rdetail'){ if(confirm('Uscire senza salvare le modifiche?')){ const t = ui.rdraft.t; ui.rdraft = null; repoGo(t); render(); } return; }
  // v1.8.1: Esc chiude il pop-up intSQL; Invio nella ricerca della Home
  if(e.key === 'Escape' && ui.cenModal){ e.preventDefault(); cenClose(); return; }
  if(e.key === 'Escape' && ui.intModal){ e.preventDefault(); closeIntModal(); return; }
  if(e.key === 'Enter' && e.target && e.target.id === 'hsearch'){ e.preventDefault(); act('hsearch', {}); return; }
  // v1.21: Ctrl+\ apre/richiude la barra laterale
  if(e.ctrlKey && !e.altKey && (e.key === '\\' || e.code === 'Backslash') && ui.view !== 'home'){ e.preventDefault(); toggleNavMin(); return; }
  // Ctrl+Shift+T: Toggle tema
  if(e.ctrlKey && e.shiftKey && e.key === 'T'){
    e.preventDefault();
    toggleTheme();
    return;
  }
  
  // Ctrl+S: Salva query (solo se in dettaglio)
  if(e.ctrlKey && e.key === 's' && ui.view === 'procdetail'){ e.preventDefault(); saveProc(); return; }
  if(e.ctrlKey && e.key === 'n' && ui.view === 'proc'){ e.preventDefault(); openPDraft(newProc(), true); return; }
  if(e.key === 'Escape' && ui.view === 'procdetail'){
    if(confirm('Uscire senza salvare le modifiche?')){ ui.view = 'proc'; ui.pdraft = null; render(); }
    return;
  }
  if(e.ctrlKey && e.key === 's' && ui.view === 'detail'){
    e.preventDefault();
    saveQuery(false);
    return;
  }
  
  // Ctrl+N: Nuova query (solo se in elenco query)
  if(e.ctrlKey && e.key === 'n' && ui.view === 'query'){
    e.preventDefault();
    openDraft(newQuery(), true);
    return;
  }
  
  // Ctrl+F: Focus sulla ricerca (solo se in elenco query)
  if(e.ctrlKey && e.key === 'f' && ui.view === 'query'){
    e.preventDefault();
    const searchInput = $('[data-filter="text"]');
    if(searchInput) searchInput.focus();
    return;
  }
  
  // Escape: Torna indietro (se in dettaglio)
  if(e.key === 'Escape' && ui.view === 'detail'){
    if(confirm('Uscire senza salvare le modifiche?')){
      ui.view = 'query';
      ui.draft = null;
      render();
    }
    return;
  }
});


