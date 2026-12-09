'use strict';
/* ================= v1.11: Utenti (Author / User) ================= */
const ukey = t => String(t == null ? '' : t).trim().toLowerCase();
const uNames = u => [u.nome].concat(u.alias || []).filter(Boolean);
function findUserIn(list, txt){ const k = ukey(txt); if(!k) return null; return list.find(u => uNames(u).some(n => ukey(n) === k)) || null; }
const findUser = txt => findUserIn(state.utenti || [], txt);
const authLbl = txt => { const u = findUser(txt); return u ? u.nome : (txt || ''); };      // nome dell'utente a cui il testo (nome o alias) appartiene
const userSel = () => (state.utenti || []).filter(u => u.user);                              // selezionabili per i log applicativi
const authorSel = () => (state.utenti || []).filter(u => u.user && u.author);                // selezionabili nei campi Author
const activeUser = () => { const u = (state.utenti || []).find(x => x.id === state.settings.currentUserId); return u && u.user ? u : null; };
const actorName = () => { const u = activeUser(); return u ? u.nome : ''; };
function setActiveUser(id){ const u = (state.utenti || []).find(x => x.id === id && x.user); state.settings.currentUserId = u ? u.id : ''; state.settings.lastAuthor = u ? u.nome : ''; }
// Compatibilità: i JSON creati con le versioni precedenti hanno l'Author come semplice testo.
// Ogni Author presente diventa un utente (flag Author) e il testo originale resta riconosciuto come alias.
function normUtenti(s){
  if(!Array.isArray(s.utenti)) s.utenti = [];
  const seen = new Set();
  s.utenti = s.utenti.filter(u => u && typeof u === 'object' && String(u.nome || '').trim()).map(u => {
    const nome = String(u.nome).trim();
    const alias = [...new Set((Array.isArray(u.alias) ? u.alias : []).map(a => String(a).trim()).filter(a => a && ukey(a) !== ukey(nome)))];
    return {id: u.id || uid(), nome, alias, author: !!u.author, user: !!u.user, note: u.note || ''};
  }).filter(u => { if(!u.author && !u.user) u.author = true; if(seen.has(u.id)) return false; seen.add(u.id); return true; });
  const add = txt => {
    const t = String(txt || '').trim(); if(!t || t === 'intSQL' || t === 'HL7 Studio') return null;
    let u = findUserIn(s.utenti, t);
    if(!u){ u = {id: uid(), nome: t, alias: [], author: true, user: false, note: ''}; s.utenti.push(u); }
    return u;
  };
  s.query.forEach(q => { const u = add(q.author); if(u) u.author = true; });
  const last = add(s.settings.lastAuthor);
  if(last && !s.settings.currentUserId){ last.user = true; s.settings.currentUserId = last.id; }
  const cur = s.utenti.find(u => u.id === s.settings.currentUserId);
  if(!cur || !cur.user) s.settings.currentUserId = '';
  s.settings.lastAuthor = cur && cur.user ? cur.nome : '';
}
function normalize(o){
  const d = defaultState(), s = Object.assign(d, o || {});
  ['clienti','prodotti','dbms','assoc','query','procedure'].forEach(k => { if(!Array.isArray(s[k])) s[k] = []; });
  s.meta = Object.assign({schema:1, savedAt:0, lastExport:0}, s.meta || {});
  if(!s.oggettiDb || typeof s.oggettiDb !== 'object' || Array.isArray(s.oggettiDb)) s.oggettiDb = {};
  if(!s.chiaviDb || typeof s.chiaviDb !== 'object' || Array.isArray(s.chiaviDb)) s.chiaviDb = {};
  if(!Array.isArray(s.falsiAllarmi)) s.falsiAllarmi = [];
  if(!Array.isArray(s.attivita)) s.attivita = [];
  s.settings = Object.assign({}, s.settings || {});
  s.settings.lockDefault = Object.assign({utilizzo:false, funzionalita:false, tabelle:false, viste:false, sql:false}, s.settings.lockDefault || {});
  s.settings.intChiavi = !!s.settings.intChiavi;
  s.settings.intCambioDbms = !!s.settings.intCambioDbms;
  s.settings.lastAuthor = s.settings.lastAuthor || '';
  s.settings.logCat = Object.assign(Object.fromEntries(LOG_CATS.map(c => [c[0], true])), s.settings.logCat || {});
  s.attivita.forEach(a => { if(!a.cat) a.cat = inferCat(a.txt); });
  s.settings.lockOnSave = s.settings.lockOnSave !== false; // di default attivo anche sui dati esistenti
  s.prodotti.forEach(p => {
    if(!Array.isArray(p.versioni)) p.versioni = [];
    p.versioni.forEach(v => { v.data = v.data || ''; v.stato = v.stato || 'attiva'; v.note = v.note || ''; });
  });
  s.assoc = s.assoc.map(a => ({
    id: a.id, p: a.p, c: a.c,
    versioneId: a.versioneId || '',
    note: a.note || '',
    cam: a.cam === undefined ? true : !!a.cam
  }));
  s.query.forEach(q => {
    q.prodotti = q.prodotti || []; q.clienti = q.clienti || []; q.revisioni = q.revisioni || [];
    q.lock = Object.assign({utilizzo:false, funzionalita:false, tabelle:false, viste:false, sql:false}, q.lock || {});
    q.baseId = q.baseId || null;
    // MODIFICA #14: Inizializzazione etichette
    q.tags = q.tags || [];
    q.author = q.author || ''; q.origine = q.origine || '';
    q.revisioni.forEach(r => {
      if(!Array.isArray(r.verProdIds)){
        r.verProdIds = r.verProdId ? [r.verProdId] : [];
      }
      delete r.verProdId;
      r.isDefault = !!r.isDefault;
      r.autore = r.autore || '';
    });
  });
  // Procedure: normalizzazione
  s.procedure.forEach(p => {
    p.prodotti = p.prodotti || []; p.clienti = p.clienti || []; p.queryIds = p.queryIds || [];
    p.descrizione = p.descrizione || ''; p.passi = p.passi || ''; p.note = p.note || '';
  });
  // v2.0: repository DB / applicativo / analisi codice e integrazioni
  if(!s.repo || typeof s.repo !== 'object' || Array.isArray(s.repo)) s.repo = {};
  REPO_KEYS.forEach(k => {
    if(!Array.isArray(s.repo[k])) s.repo[k] = [];
    s.repo[k].forEach(o => {
      o.prodotti = o.prodotti || []; o.clienti = o.clienti || []; o.versioni = o.versioni || []; o.links = o.links || [];
      ['titolo','descrizione','codice','note','dbmsId','prodottoId','clienteId','versioneId','autore'].forEach(f => { o[f] = o[f] || ''; });
      if(k === 'stili') svNormalize(o);
    });
  });
  if(!Array.isArray(s.anaProd)) s.anaProd = [];
  if(!s.anaProd.some(x => x.id === 'nd')) s.anaProd.unshift(ND());
  s.anaProd.forEach(x => { if(x.id === 'nd'){ x.nome = ND().nome; x.descrizione = ND().descrizione; } x.descrizione = x.descrizione || ''; x.sistema = x.id === 'nd'; x.phaseOut = x.id === 'nd' ? false : !!x.phaseOut; });
  s.prodotti.forEach(p => { if(!p.padreId || !s.anaProd.some(x => x.id === p.padreId)) p.padreId = 'nd'; });
  s.prodotti.forEach(p => autoPadre(p, s.anaProd));
  s.anaProd.forEach(a => { if(a.phaseOut && a.id !== 'nd'){ s.prodotti.forEach(p => { if(p.padreId === a.id) p.phaseOut = true; }); } a.phaseOut = false; });
  s.prodotti.forEach(p => { p.phaseOut = !!p.phaseOut; });
  ['middleware','assocMw'].forEach(k => { if(!Array.isArray(s[k])) s[k] = []; });
  s.middleware.forEach(m => { m.descrizione = m.descrizione || ''; if(!Array.isArray(m.versioni)) m.versioni = []; m.versioni.forEach(v => { v.data = v.data || ''; v.stato = v.stato || 'attiva'; v.note = v.note || ''; }); });
  s.assocMw = s.assocMw.map(a => ({id: a.id, p: a.p, c: a.c, versioneId: a.versioneId || '', host: a.host || '', note: a.note || ''}));
  s.settings.currentUserId = s.settings.currentUserId || '';
  if(!Array.isArray(s.assocViste)) s.assocViste = [];
  s.assocViste = s.assocViste.filter(v => v && v.nome && v.f && typeof v.f === 'object').map(v => ({id: v.id || uid(), nome: String(v.nome), f: Object.assign({tp: '', tc: '', mod: '', hide: false, ver: false}, v.f, {regola: Object.assign({p: '', op: 'has', v: ''}, v.f.regola || {})})}));
  normUtenti(s);
  tfNormalize(s);
  glNormalize(s);
  return s;
}
function loadLocal(){ return defaultState(); }   // lo stato vero arriva dal database (core/api.js)
let state = loadLocal();
const ui = {view:'home', intModal:false, intModalTab:'risc', actN:8, vprod:'', intTab:'pano', compat:null, compatSaved:null, intOpen:{risc:true, graf:true, avv:true, ogg:true, col:true, log:false, fal:false}, diffOpt:{ws:false, cs:false, all:false}, draft:null, pdraft:null, filters:{text:'', dbms:'', prodotto:'', cliente:'', tipo:'', tag:'', origine:''}, pfilters:{text:'', prodotto:'', cliente:''}};
ui.rdraft = null; ui.rfilters = {}; ui.addOpen = null; ui.openMods = new Set(); ui.prodFilter = ''; ui.ogTab = 'trigdb';

