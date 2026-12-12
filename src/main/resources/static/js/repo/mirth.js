'use strict';
/* ================= v1.21: Export canali Mirth (Repository integrazioni) =================
   Ogni elemento conserva in `codice` l'XML esportato da Mirth Connect (Channels › Export Channel) così com'è:
   si riscarica con «⬇ XML» e si reimporta in Mirth (Channels › Import Channel).
   I campi ID canale, versione, revisione e connettori sono letti dall'XML a ogni importazione e a ogni salvataggio. */

const mirthKid = (el, name) => el ? [...el.children].find(c => c.nodeName === name) || null : null;
const mirthTxt = el => el ? el.textContent.trim() : '';

/** Legge i dati principali da un export di Mirth (canale singolo o gruppo di canali). Lancia un errore se l'XML non è valido. */
function mirthMeta(xml){
  const src = String(xml || '').replace(/^﻿/, '').trim();
  if(!src) throw new Error('L\'XML è vuoto');
  const doc = new DOMParser().parseFromString(src, 'application/xml'), er = doc.getElementsByTagName('parsererror')[0];
  if(er){ const t = er.textContent.split('Below is a rendering')[0], m = t.match(/line (\d+)[^:]*: ([^\n]*)/); throw new Error('Il file non è XML valido' + (m ? ' (riga ' + m[1] + '): ' + m[2] : '')); }
  const root = doc.documentElement;
  const all = root.nodeName === 'channel' ? [root] : [...root.getElementsByTagName('channel')].filter(c => mirthKid(c, 'name') && mirthKid(c, 'sourceConnector'));
  if(!all.length) throw new Error('Non sembra un export di canale Mirth: manca l\'elemento <channel>');
  const ch = all[0];
  const src0 = mirthKid(ch, 'sourceConnector');
  const conn = c => { const n = mirthTxt(mirthKid(c, 'name')), tr = mirthTxt(mirthKid(c, 'transportName')); return n && tr && n !== tr ? n + ' (' + tr + ')' : n || tr; };
  const dests = [...(mirthKid(ch, 'destinationConnectors') || {children: []}).children].filter(c => c.nodeName === 'connector').map(conn).filter(Boolean);
  // abilitazione: Mirth 3.x in exportData/metadata/enabled, versioni precedenti direttamente in channel/enabled
  const en = mirthKid(mirthKid(mirthKid(ch, 'exportData'), 'metadata'), 'enabled') || mirthKid(ch, 'enabled');
  return {
    tipo: root.nodeName === 'channel' ? 'canale' : root.nodeName === 'channelGroup' ? 'gruppo' : root.nodeName,
    canali: all.length,
    gruppo: root.nodeName === 'channelGroup' ? mirthTxt(mirthKid(root, 'name')) : '',
    id: mirthTxt(mirthKid(ch, 'id')),
    nome: mirthTxt(mirthKid(ch, 'name')),
    descrizione: mirthTxt(mirthKid(ch, 'description')),
    versione: ch.getAttribute('version') || root.getAttribute('version') || '',
    revisione: mirthTxt(mirthKid(ch, 'revision')),
    sorgente: src0 ? mirthTxt(mirthKid(src0, 'transportName')) : '',
    destinazioni: dests,
    abilitato: en ? mirthTxt(en) === 'true' : null
  };
}
/** Riporta nell'elemento i dati letti dall'XML. `importato`: il file è appena stato caricato (aggiorna anche lo stato e il nome file). */
function mirthApply(o, m, importato, fileName){
  o.channelId = m.id; o.versioneMirth = m.versione; o.revisione = m.revisione; o.sorgente = m.sorgente;
  o.destinazioni = m.destinazioni.join(', ');
  if(!String(o.titolo || '').trim()) o.titolo = m.tipo === 'gruppo' && m.gruppo ? m.gruppo : m.nome;
  if(!String(o.descrizione || '').trim()) o.descrizione = m.descrizione.split(/\r?\n/)[0].slice(0, 300);
  if(importato){
    if(m.abilitato !== null) o.stato = m.abilitato ? 'Attivo' : 'Disattivo';
    if(fileName) o.nomeFile = fileName;
  }
  if(!String(o.nomeFile || '').trim()) o.nomeFile = (m.tipo === 'gruppo' && m.gruppo ? m.gruppo : m.nome || 'canale') + '.xml';
}
/** Chiamata da saveRepo(): l'XML è obbligatorio e deve essere ben formato. */
function mirthBeforeSave(o){
  if(!String(o.codice || '').trim()){ toast('Importa il file XML del canale o incollane il contenuto'); return false; }
  try{ mirthApply(o, mirthMeta(o.codice), false); }
  catch(e){ toast('Salvataggio annullato: ' + e.message); return false; }
  return true;
}
function mirthFileName(o){
  let n = String(o.nomeFile || o.titolo || 'canale-mirth').trim().replace(/[\\/:*?"<>|\x00-\x1f]+/g, '_');
  if(!/\.xml$/i.test(n)) n += '.xml';
  return n;
}
function mirthDownload(o){
  if(!String(o.codice || '').trim()){ toast('Nessun XML da scaricare'); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([o.codice], {type: 'application/xml;charset=utf-8'}));
  a.download = mirthFileName(o); document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Scaricato ' + a.download);
}
function mirthPickFile(cb){
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.xml,text/xml,application/xml';
  i.onchange = () => { const f = i.files[0]; if(f) f.text().then(t => cb(t, f.name), () => toast('Impossibile leggere il file')); };
  i.click();
}
/** Riquadro in testa al dettaglio: importa, scarica, copia e riepilogo di ciò che è stato letto dall'XML. */
function mirthDetailBar(o){
  let info = '';
  if(String(o.codice || '').trim()){
    try{
      const m = mirthMeta(o.codice), kb = new Blob([o.codice]).size / 1024;
      const cell = (l, v) => `<div><b>${l}</b>${v ? esc(v) : '<span class="muted">—</span>'}</div>`;
      info = `<div class="mirth-meta">${cell('Canale', m.nome)}${cell('Contenuto', m.tipo === 'gruppo' ? 'Gruppo «' + m.gruppo + '», ' + m.canali + ' canal' + (m.canali === 1 ? 'e' : 'i') : m.tipo === 'canale' ? 'Canale singolo' : m.tipo + ' (' + m.canali + ' canal' + (m.canali === 1 ? 'e' : 'i') + ')')}${cell('Destinazioni', String(m.destinazioni.length))}${cell('Abilitato nell\'export', m.abilitato === null ? '' : m.abilitato ? 'sì' : 'no')}${cell('Dimensione', kb < 1024 ? kb.toFixed(1) + ' KB' : (kb / 1024).toFixed(2) + ' MB')}</div>`;
    }catch(e){ info = `<p class="h7err" style="margin:8px 0 0">${esc(e.message)}</p>`; }
  } else info = '<p class="muted" style="margin:8px 0 0">Nessun XML: importa il file esportato da Mirth (Channels › Export Channel) oppure incollalo nel riquadro del codice.</p>';
  return `<div class="card"><div class="bar" style="margin:0"><button type="button" class="pri" data-act="mirthimp">📂 Importa file XML…</button><button type="button" data-act="mirthdlcur" title="Scarica l'XML nel riquadro (anche se non ancora salvato)">⬇ Scarica XML</button><button type="button" data-act="mirthcopy">Copia XML</button></div>${info}</div>`;
}
function mirthAct(a, ds){
  switch(a){
    case 'mirthdl': { const o = state.repo.mirth.find(x => x.id === ds.id); if(o) mirthDownload(o); break; }
    case 'mirthdlcur': syncRepo(); mirthDownload(ui.rdraft.o); break;
    case 'mirthcopy': { syncRepo(); const t = ui.rdraft.o.codice; if(!t){ toast('Niente da copiare'); return; } navigator.clipboard.writeText(t).then(() => toast('Copiato'), () => toast('Copia non consentita dal browser')); break; }
    case 'mirthimp': {
      syncRepo();
      mirthPickFile((text, name) => {
        let m; try{ m = mirthMeta(text); }catch(e){ toast(e.message); return; }
        const o = ui.rdraft && ui.rdraft.o; if(!o) return;
        if(String(o.codice || '').trim() && o.codice !== text && !confirm('Sostituire l\'XML attuale con il file «' + name + '»?')) return;
        o.codice = text; mirthApply(o, m, true, name); render();
        toast('XML caricato: premi «Salva» per conservarlo');
      });
      break;
    }
    case 'mirthnewfile':
      mirthPickFile((text, name) => {
        let m; try{ m = mirthMeta(text); }catch(e){ toast(e.message); return; }
        const same = m.id && state.repo.mirth.find(x => x.channelId === m.id);
        if(same && confirm('Esiste già un export di questo canale: «' + same.titolo + '».\nOK = aggiornalo con questo file · Annulla = crea un nuovo elemento')){
          const o = JSON.parse(JSON.stringify(same)); o.codice = text; mirthApply(o, m, true, name); openRepo('mirth', o, false);
        } else {
          const o = newRepo('mirth'); o.codice = text; mirthApply(o, m, true, name); openRepo('mirth', o, true);
        }
        toast('XML caricato: controlla i dati e premi «Salva»');
      });
      break;
  }
}
