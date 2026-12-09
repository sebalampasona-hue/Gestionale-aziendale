'use strict';
/* ================= Banner ================= */
function renderBanner(){
  const b = $('#banner');
  if(dbStat.s === 'err'){
    b.innerHTML = `<div class="banner err"><span><b>Database locale non raggiungibile</b> (${esc(dbStat.msg)}). Le modifiche non vengono salvate: controlla che l'applicazione sia in esecuzione.</span><button data-act="savenow">Riprova</button></div>`;
    return;
  }
  if(dbStat.s === 'conflict'){
    b.innerHTML = `<div class="banner err"><span><b>I dati sono stati modificati in un'altra scheda o finestra.</b> Da questo momento le modifiche fatte qui non vengono salvate. Se ti servono, esporta prima il JSON; poi ricarica.</span><button data-act="export">Esporta JSON</button><button class="pri" data-act="reload">Ricarica</button></div>`;
    return;
  }
  // promemoria: backup JSON assente o vecchio (la copia più portabile dei dati)
  const gg = state.meta.lastExport ? Math.floor((Date.now() - state.meta.lastExport) / 86400000) : null;
  const haDati = state.query.length + state.procedure.length > 0;
  b.innerHTML = (haDati && !ui.hideBk && (gg === null || gg >= 14))
    ? `<div class="banner warn"><span>${gg === null ? 'Non hai ancora esportato un backup JSON.' : 'L\'ultimo backup JSON risale a ' + gg + ' giorni fa.'} Ogni tanto conviene salvarne uno: è la copia più portabile dei dati.</span><button data-act="export">Esporta ora</button><button data-act="hidebk">Nascondi</button></div>`
    : '';
}
