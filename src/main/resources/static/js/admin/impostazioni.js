'use strict';
/* ---- Impostazioni ---- */
function viewImpo(){
  return `<h2>Impostazioni e dati</h2>
  <h3>Salvataggio dei dati</h3><div class="card">
    <p style="margin-top:0">I dati sono salvati automaticamente nel <b>database locale</b> di questo computer (cartella <code>.repository</code> nella tua home): ogni utente ha il proprio. Per backup o scambio dati usa l'export JSON.</p>
    <p>Stato: ${dbStat.s === 'ok' ? 'database collegato' : dbStat.s === 'err' ? 'non raggiungibile' : dbStat.s === 'conflict' ? 'modificato da un\'altra scheda (ricarica)' : 'in connessione…'}${dbLast ? ' · ultimo salvataggio ' + fmt(dbLast) : ''} · applicazione ${esc(appVer || 'sviluppo')}</p>
    <div class="bar" style="margin:0">
      <button data-act="export">Esporta backup JSON</button><button data-act="import">Importa JSON…</button><button data-act="nav" data-v="unione">🔀 Unisci JSON…</button>
    </div>
    <p class="muted" style="margin-bottom:0">Per condividere i dati con un collega: esporta il JSON e fallo importare (o unire) nella sua installazione.</p>
  </div>
  <h3>Lucchetti predefiniti per le nuove query</h3><div class="card">
    <p class="muted" style="margin-top:0">I campi spuntati partono bloccati (non compilabili) nelle nuove query; in ogni query puoi sbloccarli o bloccarli col lucchetto accanto al campo.</p>
    ${LOCKABLE_FIELDS.map(([f, l]) => `<label class="chk"><input type="checkbox" data-lockdef="${f}" ${state.settings.lockDefault[f] ? 'checked' : ''}> ${l}</label>`).join('')}
    <hr style="border:0;border-top:1px solid var(--bd);margin:12px 0">
    <label class="chk"><input type="checkbox" data-lockonsave ${state.settings.lockOnSave ? 'checked' : ''}> <b>Blocca tutti i campi quando salvo una query</b></label>
    <p class="muted" style="margin:4px 0 0">Dopo ogni salvataggio i campi si bloccano (🔒); per modificarli si sblocca il lucchetto accanto al campo.</p>
  </div>
  <h3>Log di sistema</h3><div class="card">
    <p class="muted" style="margin-top:0">Scegli quali modifiche principali registrare. Ogni evento riporta data, categoria e <b>utente attivo</b>. Le categorie disattivate non vengono più registrate né mostrate.</p>
    ${LOG_CATS.map(([k, l]) => `<label class="chk"><input type="checkbox" data-logcat="${k}" ${logOn(k) ? 'checked' : ''}> ${l}</label>`).join('')}
    <div class="bar" style="margin:10px 0 0"><button class="pri" data-act="nav" data-v="log">Apri il log di sistema</button><button class="dng" data-lact="clear">Svuota gli eventi registrati</button></div>
    <p class="muted" style="margin:6px 0 0">Si conservano gli ultimi 1000 eventi registrati; creazioni e modifiche precedenti si ricavano comunque dai dati.</p>
  </div>
  <h3>Manuale utente</h3><div class="card"><div class="bar" style="margin:0"><button class="pri" data-act="mandl">⬇ Scarica il manuale</button><button data-act="nav" data-v="manuale">Leggi nell'applicazione</button></div></div>
  <h3>Versione del repository · v${CHANGELOG[0].v}</h3><div class="card">
    <p class="muted" style="margin-top:0">Registro delle modifiche e delle funzionalità introdotte nel repository.</p>
    ${CHANGELOG.map((c, i) => `<details ${i === 0 ? 'open' : ''} style="margin-bottom:8px"><summary style="cursor:pointer"><b>v${esc(c.v)}</b> · ${esc(c.titolo)} <span class="muted">${c.data ? '· ' + esc(c.data) : ''}</span></summary><ul style="margin:6px 0 0">${c.voci.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>`).join('')}
  </div>
  <h3>Applicazione</h3><div class="card"><p class="muted" style="margin-top:0">Repository gira in background su questo computer, senza finestra. Per chiuderlo usa il pulsante <b>⏻ Chiudi l'applicazione</b> nella Home: è l'uscita prevista. Se chiudi l'ultima scheda del browser, l'applicazione si ferma comunque da sola dopo pochi secondi, così il processo Java non resta attivo. Le modifiche sono già salvate nel database.</p><button data-act="nav" data-v="home">Vai alla Home</button></div>
  <h3>Zona pericolosa</h3><div class="card"><button class="dng" data-act="reset">Cancella tutti i dati</button></div>`;
}

const msLabel = (n, tot, unit='clienti') => {
  if(!tot) return unit === 'versioni' ? 'Nessuna versione disponibile' : 'Nessun cliente disponibile';
  if(!n) return unit === 'versioni' ? 'Seleziona versioni…' : 'Seleziona clienti…';
  if(unit === 'versioni') return n + ' version' + (n > 1 ? 'i selezionate' : 'e selezionata');
  return n + ' client' + (n > 1 ? 'i selezionati' : 'e selezionato');
};
function msUpdate(det, unit){
  const selAttr = unit === 'versioni' ? 'data-vp' : unit === 'rver' ? 'data-rv' : 'data-selc';
  const allAttr = unit === 'versioni' ? 'data-vpall' : unit === 'rver' ? 'data-rvall' : 'data-selall';
  const boxes = [...det.querySelectorAll(`input[${selAttr}]`)];
  const n = boxes.filter(b => b.checked).length;
  det.querySelector('summary').textContent = msLabel(n, boxes.length, unit === 'rver' ? 'versioni' : unit);
  const all = det.querySelector(`[${allAttr}]`);
  if(all) all.checked = boxes.length > 0 && n === boxes.length;
}
document.addEventListener('click', e => { document.querySelectorAll('details.ms[open]').forEach(d => { if(!d.contains(e.target)) d.open = false; }); });

