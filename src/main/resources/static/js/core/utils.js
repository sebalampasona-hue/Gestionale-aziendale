'use strict';
/* ================= Utilità ================= */
const LS = 'repoQuerySQL.v1';
const FIELDS = [['utilizzo','Utilizzo','textarea'],['funzionalita','Funzionalità','textarea'],['tabelle','Tabelle','text'],['viste','Viste','text']];
const LOCKABLE_FIELDS = [['utilizzo','Utilizzo'],['funzionalita','Funzionalità'],['sql','Codice SQL']];
// v1.8.1: origine della query
const ORIGINI = [['','Non specificata'],['autore','Prodotta dall\'Author'],['workaround','Workaround aziendale']];
const origLbl = k => (ORIGINI.find(x => x[0] === (k || '')) || ['', ''])[1];
// MODIFICA #14: Colori disponibili per etichette
const TAG_COLORS = ['red','orange','yellow','green','blue','purple','pink','gray'];
const REPO_KEYS = ['procdb','funcdb','trigdb','stili','js','job','analisi','canali','mirth'];
const ND = () => ({id:'nd', nome:'Modulo non definito', descrizione:'Prodotti da assegnare al modulo corretto', phaseOut:false, sistema:true});

const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $ = (s, r = document) => r.querySelector(s);
const fmt = t => t ? new Date(t).toLocaleString('it-IT', {dateStyle:'short', timeStyle:'short'}) : '';
const maxRev = q => q.revisioni.reduce((m, r) => Math.max(m, r.n), 0);
let toastT;
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('show'),2200)}

// MODIFICA #6: Gestione tema
function initTheme(){
  const saved = localStorage.getItem('theme');
  if(saved) document.documentElement.setAttribute('data-theme', saved);
}
function toggleTheme(){
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : (current === 'light' ? '' : 'dark');
  if(next){
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('theme', next);
  } else {
    document.documentElement.removeAttribute('data-theme');
    localStorage.removeItem('theme');
  }
}
initTheme();

// MODIFICA #5: Validazione SQL
function validateSQL(sql){
  const warnings = [];
  if(!sql || !sql.trim()) return warnings;
  
  // Controllo parentesi bilanciate
  const open = (sql.match(/\(/g) || []).length;
  const close = (sql.match(/\)/g) || []).length;
  if(open !== close){
    warnings.push(`Parentesi non bilanciate: ${open} aperte, ${close} chiuse`);
  }
  
  // Controllo parole chiave pericolose
  const sqlUpper = sql.toUpperCase();
  if(/\bDROP\s+(TABLE|DATABASE|INDEX|VIEW)\b/.test(sqlUpper)){
    warnings.push('Query contiene DROP: operazione distruttiva');
  }
  if(/\bDELETE\b/.test(sqlUpper) && !/\bWHERE\b/.test(sqlUpper)){
    warnings.push('DELETE senza WHERE: cancellerà tutti i record');
  }
  if(/\bTRUNCATE\b/.test(sqlUpper)){
    warnings.push('Query contiene TRUNCATE: operazione distruttiva');
  }
  
  // Controllo SELECT senza LIMIT (potenziale performance issue)
  if(/\bSELECT\b/.test(sqlUpper) && !/\bLIMIT\b/.test(sqlUpper) && !/\bTOP\b/.test(sqlUpper)){
    warnings.push('SELECT senza LIMIT/TOP: potrebbe restituire molti record');
  }
  
  return warnings;
}

