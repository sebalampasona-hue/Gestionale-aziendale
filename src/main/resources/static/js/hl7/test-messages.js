'use strict';
/* ================= v1.17: set di messaggi di prova per foglio di stile ================= */
/* i messaggi sono salvati nel foglio (o.msgProva) e valgono per tutte le sue versioni; il riferimento è l'output atteso */
const h7Src = () => { const o = state.repo.stili.find(x => x.id === h7State().srcId) || null; if(o && !Array.isArray(o.msgProva)) o.msgProva = []; return o; };
const h7Cmp = s => String(s || '').replace(/\r\n/g, '\n').split('\n').map(l => l.replace(/\s+$/, '')).join('\n').trim();
const h7Pretty = s => { s = String(s || '').replace(/\r\n/g, '\n'); return s.trim().startsWith('<') ? s.replace(/>\s*</g, '>\n<') : s; };
async function h7RunOne(xslText, msgText){
  const xsl = h7Parse(xslText, 'Il foglio'), t = String(msgText || '').trim();
  if(!t) throw new Error('Messaggio vuoto');
  const xml = t.startsWith('<') ? t : er7ToXml(t), input = h7Parse(xml, 'Il messaggio');
  return h7Transform(xsl, input, xslText, xml);
}
/* testo XSLT di una versione: 'editor' è il testo nell'editor */
function h7Side(v){
  const h = h7State(), s = h7Src();
  if(v === 'editor') return {l: 'Editor', code: h.xsl};
  const r = s && (s.revisioni || []).find(x => String(x.n) === String(v));
  return r ? {l: 'v' + r.n, code: r.codice} : {l: '?', code: ''};
}
function h7CmpSel(){
  const h = h7State(), s = h7Src(), revs = s ? s.revisioni.slice().sort((a, b) => a.n - b.n) : [];
  const cur = String(h.revN || (revs.length ? revs[revs.length - 1].n : 'editor')), before = revs.filter(r => r.n < +cur).pop();
  return {a: h.ca || (before ? String(before.n) : cur), b: h.cb || cur, revs};
}
const H7_ST = {ok: ['bd-ok', 'Uguale al riferimento'], diff: ['bd-e', 'Diverso dal riferimento'], nuovo: ['', 'Nessun riferimento'], err: ['bd-e', 'Errore'], same: ['bd-ok', 'Output uguale'], dif: ['bd-w', 'Output diverso']};
const h7Badge = (st, err) => `<span class="badge ${H7_ST[st][0]}">${H7_ST[st][1]}</span>${err ? ` <span class="muted">${esc(err.slice(0, 160))}</span>` : ''}`;
function h7SetHtml(){
  const h = h7State(), s = h7Src();
  if(!s) return `<div class="card"><b>Set di messaggi di prova</b><p class="muted" style="margin:6px 0 0">Apri o salva un foglio di stile per associargli un set di messaggi di prova, da rilanciare dopo ogni modifica.</p></div>`;
  const M = s.msgProva, R = h.sres || [], C = h.cres || [], cs = h7CmpSel();
  const rs = id => R.find(x => x.id === id), cnt = k => R.filter(x => x.st === k).length;
  const opts = sel => cs.revs.map(r => `<option value="${r.n}" ${String(r.n) === String(sel) ? 'selected' : ''}>v${r.n}${r.isDefault ? ' ⭐' : ''}</option>`).join('') + `<option value="editor" ${sel === 'editor' ? 'selected' : ''}>Editor (testo attuale)</option>`;
  return `<div class="card"><div class="bar" style="margin:0 0 8px"><b>Set di messaggi di prova</b><span class="badge">${esc(s.titolo)} · ${M.length} messagg${M.length === 1 ? 'io' : 'i'}</span><span class="sp"></span>
      <input id="h7mname" placeholder="Nome del messaggio" style="width:200px" value="${esc(h.mname || '')}"><button class="sm" data-act="h7madd" title="Aggiunge al set il messaggio scritto sopra">＋ Aggiungi il messaggio sopra</button></div>
    <p class="muted" style="margin:0 0 8px">I messaggi vengono salvati nel foglio di stile (e nel backup JSON) e valgono per tutte le sue versioni. Usa solo messaggi inventati o resi anonimi.</p>
    ${M.length ? `<div class="bar" style="margin:0 0 8px"><button class="sm pri" data-act="h7mrun">▶ Esegui tutti con l'editor</button><button class="sm" data-act="h7mrefall" title="Salva come riferimento l'output di tutti i messaggi">Imposta i riferimenti</button>
      ${R.length ? `<span class="muted">${cnt('ok')} uguali · ${cnt('diff')} diversi · ${cnt('nuovo')} senza riferimento · ${cnt('err')} errori</span>` : ''}</div>
      <div style="overflow:auto"><table><thead><tr><th>Messaggio</th><th>Riferimento</th><th>Esito</th><th></th></tr></thead><tbody>${M.map(m => { const r = rs(m.id); return `<tr><td><b>${esc(m.nome)}</b><br><span class="muted" style="display:block;max-width:320px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(m.msg.trim().split(/\r?\n|\r/)[0].slice(0, 120))}</span></td>
        <td>${m.rif ? `<span class="muted">${esc(m.rif.da)} · ${esc(fmt(m.rif.data))}</span>` : '—'}</td><td>${r ? h7Badge(r.st, r.err) : '<span class="muted">—</span>'}</td>
        <td><button class="sm" data-act="h7mload" data-id="${m.id}" title="Carica il messaggio nel riquadro sopra">Carica</button> ${r && r.st === 'diff' ? `<button class="sm" data-act="h7mdiff" data-id="${m.id}">Diff</button> ` : ''}<button class="sm" data-act="h7mref" data-id="${m.id}" title="Imposta come riferimento l'output ottenuto con l'editor">Riferimento</button> <button class="sm" data-act="h7mupd" data-id="${m.id}" title="Sostituisce il testo con il messaggio scritto sopra">Aggiorna testo</button> <button class="sm dng" data-act="h7mdel" data-id="${m.id}">Elimina</button></td></tr>`; }).join('')}</tbody></table></div>
      <h3 style="margin-bottom:6px">Confronto tra versioni</h3>
      <div class="row" style="margin:0 0 8px"><select data-h7c="ca" aria-label="Versione A">${opts(cs.a)}</select><span>→</span><select data-h7c="cb" aria-label="Versione B">${opts(cs.b)}</select><button class="sm pri" data-act="h7mcmp">Confronta gli output di tutti i messaggi</button>
        ${C.length ? `<span class="muted">${C.filter(x => x.st === 'same').length} uguali · ${C.filter(x => x.st === 'dif').length} diversi · ${C.filter(x => x.st === 'err').length} errori</span>` : ''}</div>
      ${C.length ? `<table><thead><tr><th>Messaggio</th><th>${esc(h.cla || '')} → ${esc(h.clb || '')}</th><th></th></tr></thead><tbody>${C.map(x => `<tr><td><b>${esc(x.nome)}</b></td><td>${h7Badge(x.st, x.err)}</td><td>${x.st === 'dif' ? `<button class="sm" data-act="h7mcdiff" data-id="${x.id}">Diff</button>` : ''}</td></tr>`).join('')}</tbody></table>` : ''}
      ${h.sd ? `<h3 id="h7sdh" style="margin-bottom:6px">${esc(h.sd.titolo)}</h3><div class="muted" style="margin-bottom:6px">${esc(h.sd.la)} → ${esc(h.sd.lb)}</div><div style="font-weight:600;margin-bottom:6px">${h.sd.r.summary}</div><div style="overflow:auto">${h.sd.r.html}</div>` : ''}`
    : '<p class="muted" style="margin:0">Nessun messaggio nel set. Scrivi un messaggio nel riquadro sopra, dagli un nome e premi «＋ Aggiungi».</p>'}</div>`;
}
const h7SetPaint = () => { const e = $('#h7set'); if(e) e.innerHTML = h7SetHtml(); };
function h7ShowDiff(titolo, a, b, la, lb){
  const h = h7State(); h.sd = {titolo, la, lb, r: buildDiff(h7Pretty(a), h7Pretty(b), Object.assign({}, ui.diffOpt, {ws: true}))};
  h7SetPaint(); const t = $('#h7sdh'); if(t) t.scrollIntoView();
}
async function h7SetAct(a, ds){
  const h = h7State(), s = h7Src(); if(!s) return;
  const m = ds.id ? s.msgProva.find(x => x.id === ds.id) : null, label = () => h.dirty ? 'editor (non salvato)' : 'v' + h.revN;
  const run = async (xsl, msg) => { try{ return {out: await h7RunOne(xsl, msg)}; }catch(e){ return {err: e.message}; } };
  if(a === 'h7madd'){
    if(!h.msg.trim()){ toast('Il messaggio è vuoto'); return; }
    const nome = ($('#h7mname').value.trim() || 'Messaggio ' + (s.msgProva.length + 1));
    s.msgProva.push({id: uid(), nome, msg: h.msg, rif: null, creata: Date.now()}); h.mname = ''; h.sres = null;
    logAct('🏥', 'Foglio di stile «' + s.titolo + '»: aggiunto messaggio di prova «' + nome + '»', H7_AUT); commit(); render(); toast('Messaggio aggiunto al set'); return;
  }
  if(a === 'h7mload' && m){ h.msg = m.msg; h.out = ''; h.er7 = null; render(); window.scrollTo(0, 0); return; }
  if(a === 'h7mupd' && m){ if(!h.msg.trim() || !confirm('Sostituire il testo di «' + m.nome + '» con il messaggio scritto sopra? Il riferimento resta com\'è.')) return; m.msg = h.msg; h.sres = null; commit(); render(); toast('Testo aggiornato'); return; }
  if(a === 'h7mdel' && m){ if(!confirm('Eliminare il messaggio «' + m.nome + '» dal set?')) return; s.msgProva = s.msgProva.filter(x => x !== m); h.sres = null; commit(); render(); return; }
  if(a === 'h7mref' || a === 'h7mrefall'){
    const L = a === 'h7mref' ? [m] : s.msgProva; if(!L.length || !L[0]) return;
    if(a === 'h7mrefall' && !confirm('Impostare come riferimento l\'output di tutti i messaggi, ottenuto con ' + label() + '? I riferimenti attuali verranno sostituiti.')) return;
    let ko = 0; h7Status('Calcolo dei riferimenti…', true);
    for(const x of L){ const r = await run(h.xsl, x.msg); if(r.err){ ko++; continue; } x.rif = {out: r.out, da: label(), data: Date.now()}; }
    h.sres = null; commit(); render(); toast(ko ? 'Riferimenti impostati, ' + ko + ' con errore' : 'Riferimento impostato'); return;
  }
  if(a === 'h7mrun'){
    if(!h7Check()) return;
    h.sres = []; h.sd = null; h7Status('Esecuzione di ' + s.msgProva.length + ' messaggi…', true);
    for(const x of s.msgProva){ const r = await run(h.xsl, x.msg), res = {id: x.id, nome: x.nome};
      if(r.err) Object.assign(res, {st: 'err', err: r.err}); else Object.assign(res, {out: r.out, st: !x.rif ? 'nuovo' : h7Cmp(r.out) === h7Cmp(x.rif.out) ? 'ok' : 'diff'});
      h.sres.push(res); }
    h7Status('Eseguiti ' + h.sres.length + ' messaggi.', true); h7SetPaint(); return;
  }
  if(a === 'h7mdiff' && m){ const r = (h.sres || []).find(x => x.id === m.id); if(r && m.rif) h7ShowDiff('Messaggio «' + m.nome + '»', m.rif.out, r.out || '', 'riferimento (' + m.rif.da + ')', 'risultato con ' + label()); return; }
  if(a === 'h7mcmp'){
    const cs = h7CmpSel(), A = h7Side(cs.a), B = h7Side(cs.b); h.ca = cs.a; h.cb = cs.b; h.cla = A.l; h.clb = B.l; h.cres = []; h.sd = null; h.cdat = {};
    for(const x of s.msgProva){ const ra = await run(A.code, x.msg), rb = await run(B.code, x.msg), res = {id: x.id, nome: x.nome};
      if(ra.err || rb.err) Object.assign(res, {st: 'err', err: (ra.err ? A.l + ': ' + ra.err : '') + (ra.err && rb.err ? ' · ' : '') + (rb.err ? B.l + ': ' + rb.err : '')});
      else { res.st = h7Cmp(ra.out) === h7Cmp(rb.out) ? 'same' : 'dif'; h.cdat[x.id] = [ra.out, rb.out]; }
      h.cres.push(res); }
    h7SetPaint(); return;
  }
  if(a === 'h7mcdiff' && m && h.cdat && h.cdat[m.id]) h7ShowDiff('Messaggio «' + m.nome + '»', h.cdat[m.id][0], h.cdat[m.id][1], h.cla, h.clb);
}

function h7Refresh(){ if(ui.view === 'hl7') render(); }
/* v1.21: convertitore — to = 'x' (pipe → XML) oppure 'p' (XML → pipe) */
function h7ConvTo(to){
  const h = h7State();
  try{
    if(to === 'x'){
      const src = (h.cp || '').replace(/^\uFEFF/, '').trim(); if(!src) throw new Error('Il riquadro pipe è vuoto');
      if(src.startsWith('<')) throw new Error('Il riquadro pipe contiene XML: incollalo nel riquadro di destra');
      const x = er7ToXml(src); h.cx = h.cind === false ? x : h7PrettyXml(x);
      h7CStatus('Convertito in XML: ' + (x.match(/^  <[A-Z0-9]{3}>/gm) || []).length + ' segmenti.', true);
    } else {
      const src = (h.cx || '').replace(/^\uFEFF/, '').trim(); if(!src) throw new Error('Il riquadro XML è vuoto');
      const p = xmlToEr7(h7Parse(src, 'Il testo nel riquadro XML'));
      if(p === null) throw new Error('Si convertono in pipe solo gli XML con radice <HL7Message> (stile Mirth)');
      h.cp = p; h7CStatus('Convertito in pipe: ' + p.split('\n').length + ' segmenti.', true);
    }
  }catch(e){ h7CStatus(e.message, false); return; }
  const a = $('#h7cp'), b = $('#h7cx'); if(a) a.value = h.cp || ''; if(b) b.value = h.cx || '';
}
/* testo da copiare o scaricare: il pipe usa il fine segmento scelto */
function h7ConvText(v){ const h = h7State(); return v === 'p' ? (h.cp || '').replace(/\r\n|\r|\n/g, '\n').trim().split('\n').join(h7Sep()) : (h.cx || ''); }
function h7Act(a, ds){
  const h = h7State();
  switch(a){
    case 'h7mode': h.mode = ds.v === 'conv' ? 'conv' : 'xslt'; render(); break;
    case 'h7c2x': h7ConvTo('x'); break;
    case 'h7c2p': h7ConvTo('p'); break;
    case 'h7csample': h.cp = H7_SAMPLE; h.cx = ''; render(); h7ConvTo('x'); break;
    case 'h7cclear': h[ds.v === 'p' ? 'cp' : 'cx'] = ''; h7CStatus('', true); render(); break;
    case 'h7ccopy': { const t = h7ConvText(ds.v); if(!t){ toast('Niente da copiare'); return; } navigator.clipboard.writeText(t).then(() => toast('Copiato'), () => toast('Copia non consentita dal browser')); break; }
    case 'h7cdl': { const t = h7ConvText(ds.v); if(!t){ toast('Niente da scaricare'); return; } h7Download(ds.v === 'p' ? 'messaggio.hl7' : 'messaggio.xml', t); break; }
    case 'h7cload': {
      const i = document.createElement('input'); i.type = 'file'; i.accept = ds.v === 'p' ? '.hl7,.er7,.txt,text/plain' : '.xml,text/xml,application/xml';
      i.onchange = () => { const f = i.files[0]; if(!f) return; f.text().then(t => { h[ds.v === 'p' ? 'cp' : 'cx'] = t.replace(/^\uFEFF/, ''); h7CStatus('Caricato ' + f.name, true); render(); }, () => toast('Impossibile leggere il file')); };
      i.click(); break;
    }
    case 'h7cuse': {
      const t = (ds.v === 'p' ? h.cp : h.cx) || ''; if(!t.trim()){ toast('Il riquadro è vuoto'); return; }
      h.msg = t.replace(/\r\n|\r/g, '\n').trim(); h.out = ''; h.er7 = null; h.mode = 'xslt'; render(); window.scrollTo(0, 0); toast('Messaggio di prova aggiornato'); break;
    }
    case 'h7run': h7Run(); break;
    case 'h7check': h7Check(); break;
    case 'h7xpath': h7XPath(); break;
    case 'h7tab': h.tab = ds.t; if(ds.t === 'xml'){ try{ h.xml = h7InputXml(); }catch(e){ h.xml = e.message; } } $('#h7out').innerHTML = h7OutHtml(); break;
    case 'h7copy': { const t = h.tab === 'er7' ? (h.er7 || '').replace(/\n/g, '\r') : h.tab === 'xml' ? h.xml : h.out; if(!t){ toast('Niente da copiare'); return; } navigator.clipboard.writeText(t).then(() => toast('Copiato'), () => toast('Copia non consentita dal browser')); break; }
    case 'h7sample': h.msg = H7_SAMPLE; render(); break;
    case 'h7conv': {      // pipe → XML oppure XML → pipe, direttamente nel riquadro del messaggio
      const f = h7Fmt(h.msg);
      try{
        if(f === 'er7') h.msg = er7ToXml(h.msg);
        else if(f === 'xml'){
          const er7 = xmlToEr7(h7Parse(h.msg.trim(), 'Il messaggio'));
          if(er7 === null){ toast('Solo gli XML con radice <HL7Message> si convertono in pipe'); return; }
          h.msg = er7;
        } else { toast(f === '' ? 'Il messaggio è vuoto' : 'Formato non riconosciuto: serve HL7 v2 (MSH|…) oppure XML'); return; }
      }catch(e){ toast(e.message); return; }
      h.out = ''; h.er7 = null; render(); break;
    }
    case 'h7dl': {
      const t = h.tab === 'er7' ? (h.er7 || '').replace(/\n/g, '\r') : h.tab === 'xml' ? h.xml : h.out;
      if(!t){ toast('Niente da scaricare: esegui prima la trasformazione'); return; }
      const ext = h.tab === 'er7' ? 'hl7' : /^\s*<(!doctype html|html)/i.test(t) ? 'html' : /^\s*</.test(t) ? 'xml' : 'txt';
      h7Download('risultato-hl7.' + ext, t); break;
    }
    case 'h7ins': h.xpath = ds.p; $('#h7xp').value = ds.p; h7Insert(`<xsl:value-of select="/HL7Message/${ds.p}"/>`); break;
    case 'h7pick': { const ta = $('#h7xsl'), box = $('#h7sug'); ta.setSelectionRange(ta.selectionStart - +box.dataset.n, ta.selectionStart); box.hidden = true; h7Insert(ds.v); break; }
    case 'h7save': h7Save('upd'); break;
    case 'h7savever': h7Save('ver'); break;
    case 'h7savenew': { const src = state.repo.stili.find(o => o.id === h.srcId); if(src && h.titolo.trim() === src.titolo){ h.titolo = src.titolo + ' (HL7 Studio)'; $('#h7tit').value = h.titolo; } h7Save('new'); break; }
    case 'h7cdn': h7LoadEngine(H7_CDN); break;
    case 'h7edfind': h7FOpen(); break;
    case 'h7fnext': h7FGo(h.fi + 1); break;
    case 'h7fprev': h7FGo(h.fi - 1); break;
    case 'h7frep': h7FRepl(false); break;
    case 'h7frepall': h7FRepl(true); break;
    case 'h7fclose': h7FClose(); break;
    case 'h7fopen': { const sh = state.repo.stili.find(o => o.id === ds.sid), m = sh && sh.msgProva.find(x => x.id === ds.id); if(!m) break;
      if(ds.sid !== h.srcId){ if(!h7Discard()) break; h7Open(ds.sid); }
      h.msg = m.msg; h.out = ''; h.er7 = null; render(); window.scrollTo(0, 0); break; }
    default: if(/^h7m/.test(a)) h7SetAct(a, ds); break;
    case 'h7from': { if(!confirm('Aprire in HL7 Studio? Le modifiche non salvate in questa scheda andranno perse.')) return; if(!h7Discard()) return; const id = ui.rdraft.o.id, n = ui.rdraft.viewRev; ui.rdraft = null; h7Open(id, n); ui.view = 'hl7'; render(); window.scrollTo(0, 0); break; }
  }
}
function h7After(){
  if(ui.view !== 'hl7') return;
  if(!h7After.tried){ h7After.tried = true; if(h7Sel === 'cdn' && !h7HasPoly()) h7LoadEngine(H7_CDN); if(h7Sel === 'saxon') h7Ping(); }
  if(h7State().mode === 'conv') return;          // il convertitore non usa l'editor XSLT
  const ta = $('#h7xsl');
  ta.addEventListener('scroll', h7Scroll);
  ta.addEventListener('keydown', e => {
    if(e.key === 'Tab'){ e.preventDefault(); h7Insert('  '); }
    else if(e.ctrlKey && e.code === 'Space'){ e.preventDefault(); h7Suggest(); }
    else if(e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'f'){ e.preventDefault(); h7FOpen(); }
    else if(e.key === 'F3'){ e.preventDefault(); if(!h7State().fopen) h7FOpen(); else h7FGo(h7State().fi + (e.shiftKey ? -1 : 1)); }
    else if(e.key === 'Escape') $('#h7sug').hidden = true;
    else if(e.key === 'Enter' && !e.ctrlKey){ e.preventDefault(); const ind = ta.value.slice(0, ta.selectionStart).split('\n').pop().match(/^\s*/)[0]; h7Insert('\n' + ind); }
  });
  $('#h7fq').addEventListener('keydown', e => {
    if(e.key === 'Enter'){ e.preventDefault(); h7FGo(h7State().fi + (e.shiftKey ? -1 : 1)); }
    else if(e.key === 'Escape'){ e.preventDefault(); h7FClose(); }
    else if(e.key === 'F3'){ e.preventDefault(); h7FGo(h7State().fi + (e.shiftKey ? -1 : 1)); }
  });
  $('#h7rep').addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); h7FRepl(false); } else if(e.key === 'Escape'){ e.preventDefault(); h7FClose(); } });
  const end = ta.value.lastIndexOf('</xsl:stylesheet>'); if(end > 0) ta.setSelectionRange(end, end);
  h7Paint();
}
let h7T;
document.addEventListener('input', e => {
  if(ui.view !== 'hl7') return; const t = e.target, h = h7State();
  if(t.id === 'h7xsl'){ h.xsl = t.value; h.dirty = true; $('#h7sug').hidden = true; h7Paint(); }
  if(t.id === 'h7msg'){ h.msg = t.value; h.out = ''; h.er7 = null; { const b = $('#h7fmt'); if(b) b.innerHTML = h7FmtBadge(); } clearTimeout(h7T); h7T = setTimeout(() => { if($('#h7tree')){ $('#h7tree').innerHTML = h7Tree(); $('#h7out').innerHTML = h7OutHtml(); } const e = $('#h7finds'); if(e && h.qa) e.innerHTML = h7FindRes(); }, 300); }
  if(t.id === 'h7cp') h.cp = t.value;
  if(t.id === 'h7cx') h.cx = t.value;
  if(t.id === 'h7cind'){ h.cind = t.checked; if(h.cx && h7Fmt(h.cx) === 'xml'){ try{ h.cx = t.checked ? h7PrettyXml(h.cx) : h7PrettyXml(h.cx).replace(/>\s*\n\s*</g, '><'); $('#h7cx').value = h.cx; }catch(e){} } }
  if(t.id === 'h7csep') h.csep = t.value;
  if(t.id === 'h7xp') h.xpath = t.value;
  if(t.id === 'h7tit') h.titolo = t.value;
  if(t.id === 'h7des') h.descr = t.value;
  if(t.id === 'h7vnote') h.vnote = t.value;
  if(t.id === 'h7mname') h.mname = t.value;
  if(t.id === 'h7fq'){ h.fq = t.value; const M = h7Matches(), ta = $('#h7xsl'); h7FGo(Math.max(0, M.findIndex(x => x >= ta.selectionStart))); }
  if(t.id === 'h7fc'){ h.fcase = t.checked; h7FGo(0); }
  if(t.id === 'h7rep') h.frep = t.value;
  if(t.id === 'h7q'){ h.q = t.value; $('#h7tree').innerHTML = h7Tree(); }
  if(t.id === 'h7qa'){ h.qa = t.value; clearTimeout(h7T); h7T = setTimeout(() => { const e = $('#h7finds'); if(e) e.innerHTML = h7FindRes(); }, 250); }
});
document.addEventListener('change', e => {
  const t = e.target; if(ui.view !== 'hl7') return;
  if(t.dataset.h7eng !== undefined){ h7SetEngine(t.value); return; }
  if(t.dataset.h7c){ const h = h7State(); h[t.dataset.h7c] = t.value; h.cres = null; h.sd = null; h7SetPaint(); return; }
  if(t.dataset.h7file !== undefined && t.files[0]){ h7LoadEngine(URL.createObjectURL(new Blob([t.files[0]], {type: 'text/javascript;charset=utf-8'}))); return; }
  const k = t.dataset.h7, v = t.value; if(!k || !v) return;
  if(k === 'snip'){ h7Insert(H7_SNIP.find(x => x[0] === v)[2]); t.value = ''; return; }
  if(!h7Discard()){ t.value = ''; return; }
  if(k === 'open') h7Open(v);
  if(k === 'rev') h7Open(h7State().srcId, +v);
  if(k === 'tpl') Object.assign(h7State(), {xsl: H7_TPL.find(x => x[0] === v)[2](), srcId: '', titolo: '', descr: '', dirty: false, out: '', er7: null, status: '', ok: true});
  render();
});
document.addEventListener('keydown', e => {
  if(ui.view !== 'hl7' || !e.ctrlKey) return;
  if(h7State().mode === 'conv'){
    if(e.key === 'Enter'){ e.preventDefault(); const id = document.activeElement && document.activeElement.id; h7ConvTo(id === 'h7cx' ? 'p' : 'x'); }
    if(e.key === 's') e.preventDefault();
    return;
  }
  if(e.key === 'Enter'){ e.preventDefault(); h7Run(); }
  if(e.key === 's'){ e.preventDefault(); h7Save('upd'); }
});

