'use strict';
/* ================= v1.13: unione di due repository ================= */
const MG_TXT = new Set(['msg', 'out', 'conclusioni', 'atteso', 'impianto', 'codice', 'sql', 'note', 'titolo', 'descrizione', 'passi', 'nome', 'txt', 'utilizzo', 'funzionalita', 'significato']);
const mgClone = x => JSON.parse(JSON.stringify(x));
const mgKey = s => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
const mgEmpty = v => v === undefined || v === null || v === '';
const mgCanon = (o, skip) => JSON.stringify(o, (k, v) => skip.includes(k) ? undefined : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(x => [x, v[x]])) : typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim() : v);
const mgStrip = o => o.revisioni ? Object.assign({}, o, {revisioni: o.revisioni.map(r => Object.assign({}, r, {data: 0}))}) : o;
const mgSame = (a, b) => mgCanon(mgStrip(a), ['id', 'creata', 'aggiornata', 'lock']) === mgCanon(mgStrip(b), ['id', 'creata', 'aggiornata', 'lock']);
/* abbina gli elementi di B a quelli di A: prima per id, poi per nome; riporta in map gli id da riscrivere */
function mgMatch(A, B, key, map){
  const taken = new Set(), ids = new Set(A.map(a => a.id)), bIds = new Set(B.map(b => b.id)), pairs = new Map();
  B.forEach(b => { if(ids.has(b.id)){ pairs.set(b, A.find(a => a.id === b.id)); taken.add(b.id); } });
  B.forEach(b => { if(pairs.has(b)) return; const k = key(b); if(!k) return;
    const a = A.find(a => !taken.has(a.id) && !bIds.has(a.id) && key(a) === k); if(a){ pairs.set(b, a); taken.add(a.id); map.set(b.id, a.id); } });
  return pairs;
}
function mgRemap(x, map){
  if(typeof x === 'string') return map.get(x) || x;
  if(Array.isArray(x)) return x.map(v => mgRemap(v, map));
  if(x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, MG_TXT.has(k) && typeof v === 'string' ? v : mgRemap(v, map)]));
  return x;
}
function mgUnion(a, b, key){ const seen = new Set((a || []).map(key)); const out = (a || []).slice(); (b || []).forEach(x => { if(!seen.has(key(x))){ seen.add(key(x)); out.push(mgClone(x)); } }); return out; }
function mgFill(a, b, label, notes, skip){
  Object.keys(b).forEach(k => {
    if(k === 'id' || (skip || []).includes(k)) return;
    if(mgEmpty(a[k])) a[k] = mgClone(b[k] === undefined ? '' : b[k]);
    else if(typeof a[k] !== 'object' && !mgEmpty(b[k]) && String(a[k]).trim() !== String(b[k]).trim()) notes.push(`${label}: «${k}» diverso, tenuto il valore di base (${String(a[k]).slice(0, 40)} / ${String(b[k]).slice(0, 40)})`);
  });
}
function mgQueryUnion(a, b, f){
  f = f || 'sql';
  const newer = (b.aggiornata || 0) > (a.aggiornata || 0), o = mgClone(newer ? b : a);
  o.id = a.id; o.revisioni = mgClone(a.revisioni);
  const norm = s => String(s || '').replace(/\r\n/g, '\n').trim();
  let n = o.revisioni.reduce((m, r) => Math.max(m, r.n), 0);
  b.revisioni.slice().sort((x, y) => x.n - y.n).forEach(r => {
    const same = o.revisioni.find(x => norm(x[f]) === norm(r[f])), vk = f === 'sql' ? 'verProdIds' : 'verIds';
    if(same) same[vk] = [...new Set([...(same[vk] || []), ...(r[vk] || [])])];
    else o.revisioni.push(Object.assign(mgClone(r), {n: ++n, isDefault: false}));
  });
  if(o.revisioni.length && !o.revisioni.some(r => r.isDefault)) o.revisioni[o.revisioni.length - 1].isDefault = true;
  o.prodotti = mgUnion(a.prodotti, b.prodotti, x => x); o.clienti = mgUnion(a.clienti, b.clienti, x => x.p + '|' + x.c);
  if(f === 'sql') o.tags = mgUnion(a.tags, b.tags, x => mgKey(x.nome));
  else { o.versioni = mgUnion(a.versioni, b.versioni, x => x.p + '|' + x.v); o.links = mgUnion(a.links, b.links, x => x.t + '|' + x.id); o.msgProva = mgUnion(a.msgProva, b.msgProva, x => mgKey(x.nome) + '|' + mgKey(x.msg)); svSync(o); }
  o.creata = Math.min(a.creata || Date.now(), b.creata || Date.now()); o.aggiornata = Math.max(a.aggiornata || 0, b.aggiornata || 0);
  return o;
}
/* template di test: i test di B che mancano in A (stessa area e descrizione) vengono aggiunti in coda */
function mgTplUnion(a, b){
  const o = mgClone((b.aggiornata || 0) > (a.aggiornata || 0) ? b : a); o.id = a.id;
  o.voci = mgUnion(a.voci, b.voci, v => mgKey(v.area) + '|' + mgKey(v.descrizione));
  o.creata = Math.min(a.creata || Date.now(), b.creata || Date.now()); o.aggiornata = Math.max(a.aggiornata || 0, b.aggiornata || 0);
  return o;
}
/* Funzione pura: unisce B in A. choices: chiave conflitto -> 'a' | 'b' | 'both' | 'merge' */
function mergeRepo(baseA, otherB, choices){
  const A = normalize(mgClone(baseA)); let B = normalize(mgClone(otherB));
  const map = new Map(), notes = [], stats = [], conflicts = [];
  const byName = x => mgKey(x.nome);
  /* 1. anagrafiche: abbinamento e riscrittura degli id */
  mgMatch(A.dbms, B.dbms, byName, map);
  mgMatch(A.anaProd, B.anaProd, byName, map);
  mgMatch(A.clienti, B.clienti, byName, map);
  const names = u => [u.nome, ...(u.alias || [])].map(mgKey);
  mgMatch(A.utenti, B.utenti, u => { const h = A.utenti.find(a => names(a).some(n => names(u).includes(n))); return h ? mgKey(h.nome) : mgKey(u.nome); }, map);
  ['prodotti', 'middleware'].forEach(k => mgMatch(A[k], B[k], byName, map).forEach((a, b) => mgMatch(a.versioni, b.versioni, byName, map)));
  const tagA = new Map(); A.query.forEach(q => q.tags.forEach(t => tagA.set(mgKey(t.nome), t.id)));
  B.query.forEach(q => q.tags.forEach(t => { const id = tagA.get(mgKey(t.nome)); if(id && id !== t.id) map.set(t.id, id); }));
  const rm = v => map.get(v) || v;
  /* 2. contenuti: abbinamento per titolo (e DBMS per le query) */
  mgMatch(A.query, B.query, q => mgKey(q.titolo) && mgKey(q.titolo) + '|' + rm(q.dbmsId || ''), map);
  mgMatch(A.procedure, B.procedure, q => mgKey(q.titolo), map);
  REPO_KEYS.forEach(k => mgMatch(A.repo[k], B.repo[k], q => mgKey(q.titolo), map));
  mgMatch(A.testTpl, B.testTpl, t => mgKey(t.nome), map);
  mgMatch(A.glossario, B.glossario, g => mgKey(g.nome) && mgKey(g.nome) + '|' + mgKey(g.tabella), map);
  mgMatch(A.testRep, B.testRep, r => mgKey(r.titolo) && [mgKey(r.titolo), r.data, rm(r.clienteId || ''), rm(r.prodottoId || '')].join('|'), map);
  B = mgRemap(B, map);
  const stat = (lbl, n, s, c) => { if(n || s || c) stats.push({lbl, nuovi: n, uguali: s, diversi: c}); };
  const anag = (lbl, la, lb, after) => { let n = 0, s = 0, d = 0; lb.forEach(b => { const a = la.find(x => x.id === b.id); if(!a){ la.push(mgClone(b)); n++; return; }
    const before = mgCanon(a, []); mgFill(a, b, lbl + ' «' + a.nome + '»', notes, ['nome', 'sistema', 'versioni', 'alias', 'padreId', 'phaseOut', 'author', 'user']);
    if(mgKey(a.nome) !== mgKey(b.nome)) notes.push(`${lbl}: «${b.nome}» riconosciuto come «${a.nome}»`);
    if(after) after(a, b); if(mgCanon(a, []) === before) s++; else d++; }); stat(lbl, n, s, d); };
  const versions = (a, b) => b.versioni.forEach(v => { const x = a.versioni.find(y => y.id === v.id); if(!x) a.versioni.push(mgClone(v)); else mgFill(x, v, 'Versione ' + a.nome + ' ' + x.nome, notes, ['nome']); });
  anag('DBMS', A.dbms, B.dbms);
  anag('Moduli', A.anaProd, B.anaProd);
  anag('Clienti', A.clienti, B.clienti);
  anag('Utenti', A.utenti, B.utenti, (a, b) => { a.alias = mgUnion(a.alias, [b.nome, ...b.alias].filter(x => mgKey(x) !== mgKey(a.nome)), mgKey); a.author = a.author || b.author; a.user = a.user || b.user; });
  anag('Prodotti', A.prodotti, B.prodotti, (a, b) => { versions(a, b);
    if(a.padreId === 'nd' && b.padreId !== 'nd') a.padreId = b.padreId; else if(b.padreId !== 'nd' && a.padreId !== b.padreId) notes.push(`Prodotto «${a.nome}»: modulo diverso, tenuto quello di base`);
    if(!!a.phaseOut !== !!b.phaseOut) notes.push(`Prodotto «${a.nome}»: Phase out diverso, tenuto il valore di base`); });
  anag('Middleware', A.middleware, B.middleware, versions);
  const links = (lbl, la, lb) => { let n = 0, s = 0, d = 0; lb.forEach(b => { const a = la.find(x => x.p === b.p && x.c === b.c); if(!a){ la.push(mgClone(b)); n++; return; }
    if(mgSame(a, b)){ s++; return; } d++; const nm = (A.clienti.find(c => c.id === a.c) || {}).nome || a.c; mgFill(a, b, lbl + ' (cliente ' + nm + ')', notes, ['p', 'c', 'cam']);
    if(a.cam !== b.cam) notes.push(`${lbl} (cliente ${nm}): CAM diverso, tenuto il valore di base`); }); stat(lbl, n, s, d); };
  links('Prodotti-clienti', A.assoc, B.assoc);
  links('Middleware-clienti', A.assocMw, B.assocMw);
  const items = (sec, lbl, la, lb, isQ, merger) => { isQ = isQ || sec === 'stili' || !!merger; let n = 0, s = 0, d = 0; const add = [];
    lb.forEach(b => { const i = la.findIndex(x => x.id === b.id); if(i < 0){ add.push(mgClone(b)); n++; return; } const a = la[i];
      if(mgSame(a, b)){ s++; return; } d++;
      const tk = a.titolo === undefined && a.nome !== undefined ? 'nome' : 'titolo', key = sec + ':' + a.id, def = isQ ? 'merge' : (b.aggiornata || 0) > (a.aggiornata || 0) ? 'b' : 'a', ch = (choices || {})[key] || def;
      conflicts.push({key, lbl, titolo: a[tk], ta: a.aggiornata, tb: b.aggiornata, isQ, ch, mlbl: merger ? 'Unisci i test' : ''});
      if(ch === 'b') la[i] = mgClone(b);
      else if(ch === 'merge') la[i] = merger ? merger(a, b) : mgQueryUnion(a, b, sec === 'stili' ? 'codice' : 'sql');
      else if(ch === 'both') add.push(Object.assign(mgClone(b), {id: uid(), [tk]: b[tk] + ' (da unione)'})); });
    la.push(...add); stat(lbl, n, s, d); };
  items('query', 'Query', A.query, B.query, true);
  items('procedure', 'Procedure', A.procedure, B.procedure);
  REPO_KEYS.forEach(k => items(k, REPO[k].lbl, A.repo[k], B.repo[k]));
  items('testTpl', 'Template di test', A.testTpl, B.testTpl, false, mgTplUnion);
  items('testRep', 'Rapporti di test', A.testRep, B.testRep);
  items('glossario', 'Glossario colonne', A.glossario, B.glossario);
  /* 3. dati di servizio */
  ['oggettiDb', 'chiaviDb'].forEach(k => Object.entries(B[k]).forEach(([n, v]) => { if(!(n in A[k])) A[k][n] = v; else if(mgCanon(A[k][n], []) !== mgCanon(v, [])) notes.push(`intSQL «${n}»: classificazione o chiave diversa, tenuta quella di base`); }));
  A.falsiAllarmi = mgUnion(A.falsiAllarmi, B.falsiAllarmi, x => x.q + '|' + x.key);
  A.attivita = mgUnion(A.attivita, B.attivita, x => x.t + '|' + x.txt).sort((x, y) => x.t - y.t).slice(-1000);
  A.assocViste = mgUnion(A.assocViste, B.assocViste, x => mgKey(x.nome));
  return {state: normalize(A), stats, conflicts, notes};
}
const MG_CH = {merge: 'Unisci le versioni', a: 'Tieni la base', b: 'Prendi il secondo', both: 'Tieni entrambi'};
const mgState = () => ui.mg || (ui.mg = {mode: 'cur', a: null, b: null, an: '', bn: '', choices: {}});
function mgRun(){ const m = mgState(), base = m.mode === 'cur' ? state : m.a; return base && m.b ? mergeRepo(base, m.b, m.choices) : null; }
function viewUnione(){
  const m = mgState(); let r = null, err = '';
  try{ r = mgRun(); }catch(e){ console.error(e); err = e.message; }
  const file = (k, name) => `<input type="file" accept=".json,application/json" data-mgfile="${k}">${name ? ` <b>${esc(name)}</b>` : ''}`;
  return `<h2>Unisci repository</h2>
  <p class="muted">Aggiunge al repository di base ciò che c'è nel secondo file. Elementi uguali non vengono duplicati; ciò che è stato eliminato in un solo repository ricompare.</p>
  <div class="card">
    <h3 style="margin-top:0">1 · Repository di base</h3>
    <label class="chk"><input type="radio" name="mgmode" data-mgmode="cur" ${m.mode === 'cur' ? 'checked' : ''}> Quello aperto adesso</label>
    <label class="chk"><input type="radio" name="mgmode" data-mgmode="file" ${m.mode === 'file' ? 'checked' : ''}> Un file JSON</label>
    ${m.mode === 'file' ? `<p>${file('a', m.an)}</p>` : ''}
    <h3>2 · Repository da unire</h3><p style="margin-bottom:0">${file('b', m.bn)}</p>
  </div>
  ${err ? `<div class="sql-warning">Unione non riuscita: ${esc(err)}</div>` : ''}
  ${!r ? '<p class="muted">Scegli i file per vedere l\'anteprima. Nulla viene modificato finché non confermi.</p>' : `
  <h3>3 · Anteprima</h3><div class="card mgt"><table><thead><tr><th>Sezione</th><th>Nuovi</th><th>Uguali</th><th>Diversi o integrati</th></tr></thead><tbody>${r.stats.map(s => `<tr><td>${esc(s.lbl)}</td><td>${s.nuovi}</td><td>${s.uguali}</td><td>${s.diversi}</td></tr>`).join('') || '<tr><td colspan="4">Il secondo repository è vuoto.</td></tr>'}</tbody></table></div>
  ${r.conflicts.length ? `<h3>Conflitti (${r.conflicts.length})</h3><div class="card mgt">
    <div class="bar" style="margin:0 0 8px"><span class="muted">Per tutti:</span>${['a', 'b', 'both'].map(k => `<button class="sm" data-act="mgall" data-v="${k}">${MG_CH[k]}</button>`).join('')}<button class="sm" data-act="mgall" data-v="">Proposta iniziale</button></div>
    <table><thead><tr><th>Sezione</th><th>Titolo</th><th>Modificato (base / secondo)</th><th>Cosa fare</th></tr></thead><tbody>${r.conflicts.map(c => `<tr><td>${esc(c.lbl)}</td><td>${esc(c.titolo)}</td><td>${fmt(c.ta) || '—'} / ${fmt(c.tb) || '—'}</td><td><select data-mgch="${esc(c.key)}">${Object.keys(MG_CH).filter(k => k !== 'merge' || c.isQ).map(k => `<option value="${k}" ${c.ch === k ? 'selected' : ''}>${k === 'merge' && c.mlbl ? c.mlbl : MG_CH[k]}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>` : ''}
  ${r.notes.length ? `<details class="card"><summary><b>Differenze nelle anagrafiche (${r.notes.length})</b></summary><ul>${r.notes.slice(0, 300).map(n => `<li>${esc(n)}</li>`).join('')}</ul></details>` : ''}
  <h3>4 · Risultato</h3><div class="bar"><button class="pri" data-act="mgdl">⬇ Scarica il JSON unificato</button>${m.mode === 'cur' ? '<button data-act="mgapply">Applica al repository aperto</button>' : ''}</div>
  <p class="muted">${m.mode === 'cur' ? '«Applica» scarica prima un backup dei dati attuali.' : 'Con due file il repository aperto non viene toccato.'}</p>`}`;
}
function mgDownload(obj, name){
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], {type: 'application/json'}));
  a.download = name + '-' + new Date().toISOString().slice(0, 10) + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function mgAct(a, ds){
  const m = mgState();
  if(a === 'mgall'){ const r = mgRun(); m.choices = {}; if(ds.v) r.conflicts.forEach(c => { m.choices[c.key] = ds.v; }); render(); return; }
  const r = mgRun(); if(!r) return;
  if(a === 'mgdl'){ r.state.meta.savedAt = Date.now(); mgDownload(r.state, 'repository-unificato'); toast('File unificato scaricato'); return; }
  if(a === 'mgapply'){
    if(!confirm('Applicare l\'unione al repository aperto?' + (fileHandle ? ' Anche il file collegato verrà aggiornato.' : ''))) return;
    mgDownload(state, 'backup-prima-unione');
    state = r.state; logAct('🔀', 'Unito il repository «' + m.bn + '»', '', 'dati'); intSyncAll(); commit(); ui.mg = null; ui.view = 'impo'; render(); toast('Repository unificati');
  }
}
document.addEventListener('change', e => {
  if(ui.view !== 'unione') return; const t = e.target, m = mgState();
  if(t.dataset.mgmode){ m.mode = t.dataset.mgmode; m.choices = {}; render(); return; }
  if(t.dataset.mgch){ m.choices[t.dataset.mgch] = t.value; render(); return; }
  const k = t.dataset.mgfile; if(!k || !t.files[0]) return;
  const f = t.files[0];
  f.text().then(txt => { const o = JSON.parse(txt); if(!o || !Array.isArray(o.query)) throw new Error('non è un repository'); m[k] = o; m[k + 'n'] = f.name; m.choices = {}; render(); })
    .catch(x => { m[k] = null; m[k + 'n'] = ''; render(); toast('File non valido: ' + x.message); });
});

