'use strict';
/* ================= v1.11: Gestore utenti ================= */
function authorField(q){
  const cur = findUser(q.author), sel = authorSel(), opts = sel.slice();
  if(cur && !opts.includes(cur)) opts.push(cur);          // un Author già presente resta visibile anche se non selezionabile
  opts.sort((a, b) => a.nome.localeCompare(b.nome));
  const unknown = q.author && !cur;
  return `<select name="author"><option value="">— Nessuno —</option>${opts.map(u => `<option value="${esc(u.nome)}" ${cur && cur.id === u.id ? 'selected' : ''}>${esc(u.nome)}${sel.includes(u) ? '' : ' (già presente)'}</option>`).join('')}${unknown ? `<option value="${esc(q.author)}" selected>${esc(q.author)}</option>` : ''}</select>`
    + (sel.length ? '' : `<div class="muted" style="font-size:11px;margin-top:4px">Nessun utente selezionabile come Author (servono i flag Author e User). <a href="#" data-act="nav" data-v="utenti">Apri Utenti</a></div>`);
}
const usoAuthor = u => state.query.filter(q => findUser(q.author) === u).length;
function parseAlias(txt, nome){
  const out = []; String(txt || '').split(/[;,\n]/).map(x => x.trim()).filter(Boolean).forEach(a => { if(ukey(a) !== ukey(nome) && !out.some(o => ukey(o) === ukey(a))) out.push(a); });
  return out;
}
function uClash(nome, alias, exceptId){
  for(const n of [nome].concat(alias)){ const u = findUserIn(state.utenti.filter(x => x.id !== exceptId), n); if(u) return {n, u}; }
  return null;
}
function viewUtenti(){
  const list = [...state.utenti].sort((a, b) => a.nome.localeCompare(b.nome)), act = activeUser();
  return `<h2>Utenti</h2>
  <p class="muted">Anagrafica delle persone che compaiono nel repository. <b>User</b>: può essere scelto come utente attivo per i log applicativi (e quindi nei campi Author). <b>Author</b>: compare come Author delle query. Un utente con il solo flag Author non è selezionabile e resta visibile soltanto nei campi Author dove è già presente; per essere scelto in un campo Author servono entrambi i flag.</p>
  <div class="card"><b>Utente attivo (log applicativi)</b>
    <div class="row" style="margin:8px 0 0"><select data-uactive="1"><option value="">— Nessuno —</option>${userSel().sort((a, b) => a.nome.localeCompare(b.nome)).map(u => `<option value="${u.id}" ${act && act.id === u.id ? 'selected' : ''}>${esc(u.nome)}</option>`).join('')}</select>
    <span class="muted">Le attività registrate (creazioni, eliminazioni, import…) riportano questo nome${userSel().length ? '' : ' · nessun utente con flag User: abilitane uno nell\'elenco'}.</span></div></div>
  <h3>Nuovo utente</h3>
  <form data-uform="add" class="row"><input name="nome" placeholder="Nome (es. Mario Rossi)" required><input name="alias" placeholder="Alias separati da virgola (facoltativi)"><label class="chk"><input type="checkbox" name="author" checked> Author</label><label class="chk"><input type="checkbox" name="user" checked> User</label><button class="pri">Aggiungi</button></form>
  <h3>Elenco utenti</h3>
  <table><thead><tr><th>Nome</th><th>Alias</th><th style="text-align:center">Author</th><th style="text-align:center">User</th><th>Query come Author</th><th>Note</th><th></th></tr></thead><tbody>
  ${list.map(u => `<tr><td><input data-uedit="nome" data-uid="${u.id}" value="${esc(u.nome)}" style="font-weight:600">${act && act.id === u.id ? ' <span class="badge">attivo</span>' : ''}</td>
    <td><input data-uedit="alias" data-uid="${u.id}" value="${esc(u.alias.join(', '))}" placeholder="nessun alias"></td>
    <td style="text-align:center"><input type="checkbox" data-uflag="author" data-uid="${u.id}" ${u.author ? 'checked' : ''}></td>
    <td style="text-align:center"><input type="checkbox" data-uflag="user" data-uid="${u.id}" ${u.user ? 'checked' : ''}></td>
    <td>${usoAuthor(u) || '<span class="muted">0</span>'}</td>
    <td><input data-uedit="note" data-uid="${u.id}" value="${esc(u.note)}"></td>
    <td style="white-space:nowrap">${list.length > 1 ? `<select data-umerge="1" data-uid="${u.id}" title="Unisce questo utente in un altro: nome e alias diventano alias di quello scelto"><option value="">Unisci in…</option>${list.filter(x => x.id !== u.id).map(x => `<option value="${x.id}">${esc(x.nome)}</option>`).join('')}</select> ` : ''}<button class="sm dng" data-uact="udel" data-uid="${u.id}">Elimina</button></td></tr>`).join('') || '<tr><td colspan="7" class="muted">Nessun utente censito.</td></tr>'}
  </tbody></table>
  <p class="muted">Gli Author già presenti nelle query vengono riconosciuti automaticamente: il testo originale resta come alias dell'utente. Rinominando un utente il vecchio nome diventa un alias.</p>`;
}
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-uform]'); if(!f) return; e.preventDefault();
  const fd = new FormData(f), nome = String(fd.get('nome') || '').trim(), alias = parseAlias(fd.get('alias'), nome);
  const author = fd.get('author') === 'on', user = fd.get('user') === 'on';
  if(!nome){ toast('Il nome è obbligatorio'); return; }
  if(!author && !user){ toast('Seleziona almeno un flag: Author o User'); return; }
  const c = uClash(nome, alias, null); if(c){ toast('«' + c.n + '» è già usato dall\'utente «' + c.u.nome + '»'); return; }
  const u = {id: uid(), nome, alias, author, user, note: ''};
  state.utenti.push(u);
  if(user && !activeUser()) setActiveUser(u.id);
  logAct('➕', 'Nuovo utente «' + nome + '»', '', 'utenti');
  commit(); render();
});
document.addEventListener('change', e => {
  const t = e.target, d = t.dataset;
  if(d.uactive){ setActiveUser(t.value); commit(); render(); return; }
  if(!d.uid) return;
  const u = state.utenti.find(x => x.id === d.uid); if(!u) return;
  if(d.uedit === 'nome'){
    const v = t.value.trim();
    if(!v){ render(); return; }
    if(ukey(v) === ukey(u.nome)){ u.nome = v; commit(); render(); return; }
    const c = uClash(v, [], u.id); if(c){ toast('«' + v + '» è già usato dall\'utente «' + c.u.nome + '»'); render(); return; }
    const old = u.nome; u.alias = u.alias.filter(a => ukey(a) !== ukey(v)); u.alias.push(old); u.nome = v;   // il vecchio nome resta riconosciuto come alias
    if(state.settings.currentUserId === u.id) state.settings.lastAuthor = v;
    logAct('✏️', 'Utente rinominato «' + old + '» → «' + v + '»', '', 'utenti'); commit(); render(); return;
  }
  if(d.uedit === 'alias'){
    const alias = parseAlias(t.value, u.nome), c = uClash(u.nome, alias, u.id);
    if(c){ toast('«' + c.n + '» è già usato dall\'utente «' + c.u.nome + '»'); render(); return; }
    u.alias = alias; commit(); render(); return;
  }
  if(d.uedit === 'note'){ u.note = t.value; commit(); return; }
  if(d.uflag){
    const nv = t.checked, a = d.uflag === 'author' ? nv : u.author, us = d.uflag === 'user' ? nv : u.user;
    if(!a && !us){ toast('Un utente deve avere almeno un flag: Author o User'); render(); return; }
    u.author = a; u.user = us;
    if(!us && state.settings.currentUserId === u.id) setActiveUser('');
    commit(); render(); return;
  }
  if(d.umerge){
    const tgt = state.utenti.find(x => x.id === t.value); if(!tgt){ render(); return; }
    if(!confirm('Unire «' + u.nome + '» in «' + tgt.nome + '»? Nome e alias di «' + u.nome + '» diventeranno alias di «' + tgt.nome + '» e l\'utente «' + u.nome + '» verrà rimosso.')){ render(); return; }
    uNames(u).forEach(n => { if(ukey(n) !== ukey(tgt.nome) && !tgt.alias.some(a => ukey(a) === ukey(n))) tgt.alias.push(n); });
    tgt.author = tgt.author || u.author; tgt.user = tgt.user || u.user; if(!tgt.note) tgt.note = u.note;
    if(state.settings.currentUserId === u.id) setActiveUser(tgt.user ? tgt.id : '');
    state.utenti = state.utenti.filter(x => x.id !== u.id);
    logAct('🔀', 'Utente «' + u.nome + '» unito in «' + tgt.nome + '»', '', 'utenti'); commit(); render(); return;
  }
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-uact]'); if(!b) return;
  const u = state.utenti.find(x => x.id === b.dataset.uid); if(!u) return;
  if(b.dataset.uact === 'udel'){
    const n = usoAuthor(u);
    if(n){ alert('Impossibile eliminare «' + u.nome + '»: è l\'Author di ' + n + (n === 1 ? ' query' : ' query') + '. Uniscilo ad un altro utente (colonna «Unisci in…»).'); return; }
    if(!confirm('Eliminare l\'utente «' + u.nome + '»?')) return;
    if(state.settings.currentUserId === u.id) setActiveUser('');
    state.utenti = state.utenti.filter(x => x.id !== u.id);
    logAct('🗑️', 'Utente eliminato «' + u.nome + '»', '', 'utenti'); commit(); render();
  }
});

