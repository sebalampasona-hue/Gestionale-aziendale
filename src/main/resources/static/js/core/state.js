'use strict';
/* ================= Stato ================= */
const defaultState = () => ({
  meta:{schema:1, savedAt:0, lastExport:0},
  clienti:[], prodotti:[],
  dbms:['Oracle','SQL Server','PostgreSQL','MySQL','SQLite','DB2'].map(nome => ({id:uid(), nome})),
  assoc:[], query:[], procedure:[], repo:Object.fromEntries(REPO_KEYS.map(k => [k, []])), anaProd:[ND()], middleware:[], assocMw:[], oggettiDb:{}, chiaviDb:{}, falsiAllarmi:[], attivita:[], utenti:[], assocViste:[], testRep:[], testTpl:[], glossario:[],
  settings:{lockDefault:{utilizzo:false, funzionalita:false, tabelle:false, viste:false, sql:false}, lockOnSave:true, intChiavi:false, intCambioDbms:false, lastAuthor:'', currentUserId:''}
});
// assegna al modulo il cui nome è l'inizio del nome del prodotto (es. «HERO CUP» → HERO); vale il nome più lungo
function autoPadre(p, anaProd){
  if(p.padreId && p.padreId !== 'nd') return;
  const n = String(p.nome || '').trim().toUpperCase();
  const m = anaProd.filter(a => !a.sistema && a.id !== 'nd' && a.nome.trim() && n.startsWith(a.nome.trim().toUpperCase())).sort((x, y) => y.nome.length - x.nome.length)[0];
  if(m) p.padreId = m.id;
}

