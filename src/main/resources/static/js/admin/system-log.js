'use strict';
/* ================= v1.11.2: pagina Log di sistema ================= */
ui.logF = {cat: '', who: '', text: ''};
function logEvents(){
  const f = ui.logF, t = f.text.trim().toLowerCase();
  return recentActivity().filter(e => (!f.cat || e.cat === f.cat) && (!f.who || ukey(e.who) === ukey(f.who)) && (!t || (e.txt + ' ' + e.who).toLowerCase().includes(t)));
}
function logRows(){
  const ev = logEvents(), shown = ev.slice(0, 500);
  return (shown.map(e => `<tr ${e.act ? `data-act="${e.act}" data-id="${esc(e.id)}"${e.rt ? ` data-t="${e.rt}"` : ''}` : ''}><td style="white-space:nowrap">${esc(fmt(e.t))}</td><td><span class="badge">${esc(logCatLbl(e.cat))}</span></td><td>${e.who ? esc(e.who) : '<span class="muted">—</span>'}</td><td>${e.ico} ${esc(e.txt)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Nessun evento.</td></tr>')
    + (ev.length > shown.length ? `<tr><td colspan="4" class="muted">Mostrati i 500 eventi più recenti su ${ev.length}: usa i filtri o esporta il CSV.</td></tr>` : '');
}
function viewLog(){
  const whos = [...new Set(recentActivity().map(e => e.who).filter(Boolean))].sort((a, b) => a.localeCompare(b)), f = ui.logF;
  return `<h2>Log di sistema</h2>
  <p class="muted">Modifiche principali del repository con data, categoria e utente. Quelle fatte prima dell'introduzione degli utenti, o ricavate dai dati, possono non avere l'utente. Le categorie da registrare si scelgono in «Impostazioni e dati».</p>
  <div class="row"><input data-lf="text" placeholder="🔎 Cerca nell'evento o nell'utente" value="${esc(f.text)}"><select data-lf="cat"><option value="">Tutte le categorie</option>${LOG_CATS.map(([k]) => `<option value="${k}" ${f.cat === k ? 'selected' : ''}>${esc(logCatLbl(k))}</option>`).join('')}</select><select data-lf="who"><option value="">Tutti gli utenti</option>${whos.map(w => `<option value="${esc(w)}" ${ukey(f.who) === ukey(w) ? 'selected' : ''}>${esc(w)}</option>`).join('')}</select><button data-lact="csv">⬇ Esporta CSV</button></div>
  <table><thead><tr><th>Data e ora</th><th>Categoria</th><th>Utente</th><th>Evento</th></tr></thead><tbody class="click" id="logrows">${logRows()}</tbody></table>`;
}
function logFilter(t){ ui.logF[t.dataset.lf] = t.value; const b = $('#logrows'); if(b) b.innerHTML = logRows(); }
document.addEventListener('input', e => { if(e.target.dataset && e.target.dataset.lf === 'text') logFilter(e.target); });
document.addEventListener('change', e => { if(e.target.dataset && e.target.dataset.lf && e.target.tagName === 'SELECT') logFilter(e.target); });
document.addEventListener('click', e => {
  const b = e.target.closest('[data-lact]'); if(!b) return;
  if(b.dataset.lact === 'clear'){
    if(!confirm('Svuotare gli eventi registrati nel log? Creazioni e modifiche si ricavano comunque dai dati.')) return;
    state.attivita = []; commit(); render(); toast('Log svuotato');
  }
  if(b.dataset.lact === 'csv'){
    const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const csv = '﻿Data;Categoria;Utente;Evento\r\n' + logEvents().map(e => [fmt(e.t), logCatLbl(e.cat), e.who, e.txt].map(q).join(';')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
    a.download = 'log-repository-' + new Date().toISOString().slice(0, 10) + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
});

