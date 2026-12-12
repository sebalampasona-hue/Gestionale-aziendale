'use strict';
/* ================= v1.10: HL7 Transformation Studio ================= */
const H7_AUT = 'HL7 Studio';
const H7_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/xslt-polyfill/1.0.38/xslt-polyfill.min.js';
const H7_LS = 'repoQuerySQL.h7engine';
/* messaggio di esempio con dati inventati */
const H7_SAMPLE = ['MSH|^~\\&|ADT_APP|OSPEDALE_DEMO|LIS|LAB|20261205101500||ADT^A01|MSG0001|P|2.5',
  'EVN|A01|20261205101500',
  'PID|1||12345^^^OSP^PI~PRVAAA00A00A000A^^^MEF^NN||PROVA^PAZIENTE||19700101|F|||VIA DI PROVA 1^^CITTA^^00000',
  'PV1|1|I|MED^101^1|||||||||||||||VIS001'].join('\n');
const H7_NAMES = {
  MSH:{1:'Separatore campi',2:'Caratteri di codifica',3:'Applicazione mittente',4:'Struttura mittente',5:'Applicazione ricevente',6:'Struttura ricevente',7:'Data/ora messaggio',9:'Tipo messaggio',10:'ID controllo',11:'Processing ID',12:'Versione HL7'},
  EVN:{1:'Codice evento',2:'Data/ora registrazione',6:'Data/ora evento'},
  PID:{1:'Progressivo',2:'ID paziente (esterno)',3:'Lista identificativi',5:'Nominativo',6:'Cognome madre',7:'Data di nascita',8:'Sesso',11:'Indirizzo',13:'Telefono casa',18:'Numero conto',19:'Codice fiscale / SSN',23:'Luogo di nascita'},
  PV1:{1:'Progressivo',2:'Classe paziente',3:'Ubicazione assegnata',4:'Tipo ricovero',7:'Medico curante',8:'Medico inviante',10:'Servizio ospedaliero',19:'Numero visita / nosologico',36:'Esito dimissione',44:'Data/ora ammissione',45:'Data/ora dimissione'},
  ORC:{1:'Controllo ordine',2:'N. ordine richiedente',3:'N. ordine esecutore',5:'Stato ordine',9:'Data/ora transazione',12:'Prescrittore'},
  OBR:{1:'Progressivo',2:'N. ordine richiedente',3:'N. ordine esecutore',4:'Prestazione',7:'Data/ora osservazione',16:'Prescrittore',22:'Data/ora referto',25:'Stato risultato'},
  OBX:{1:'Progressivo',2:'Tipo valore',3:'Identificativo osservazione',5:'Valore',6:'Unità',7:'Intervallo di riferimento',8:'Flag anomalia',11:'Stato risultato',14:'Data/ora osservazione'}
};
const xmlEsc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* ER7 (pipe) -> XML nello stile Mirth Connect */
function er7ToXml(text){
  const lines = String(text).replace(/[\x0b\x1c]/g, '').split(/\r\n|\r|\n/).filter(l => l.trim());
  if(!lines.length) throw new Error('Il messaggio è vuoto');
  if(!/^MSH.{5}/.test(lines[0])) throw new Error('Il messaggio deve iniziare con il segmento MSH');
  const F = lines[0][3], enc = lines[0].slice(4).split(F)[0], C = enc[0] || '^', R = enc[1] || '~', E = enc[2] || '\\', S = enc[3] || '&';
  const dec = v => { const m = {F, S:C, T:S, R, E}; let out = '', i = 0;
    while(i < v.length){ if(v[i] === E && v[i + 2] === E && m[v[i + 1]] !== undefined){ out += m[v[i + 1]]; i += 3; } else out += v[i++]; }
    return xmlEsc(out.replace(/[\x00-\x08\x0e-\x1f]/g, '')); };
  const el = (n, body) => `<${n}>${body}</${n}>`;
  const field = (n, v) => el(n, v.split(C).map((c, i) => { const cn = n + '.' + (i + 1), sub = c.split(S);
    return el(cn, sub.length > 1 ? sub.map((s, j) => el(cn + '.' + (j + 1), dec(s))).join('') : dec(c)); }).join(''));
  const segs = lines.map((l, k) => {
    const p = l.split(F), seg = p[0];
    if(!/^[A-Z][A-Z0-9]{2}$/.test(seg)) throw new Error('Riga ' + (k + 1) + ': nome segmento non valido «' + seg.slice(0, 10) + '»');
    let body = '', start = 1;
    if(seg === 'MSH'){ body = el('MSH.1', el('MSH.1.1', xmlEsc(F))) + el('MSH.2', el('MSH.2.1', xmlEsc(p[1] || ''))); start = 2; }
    for(let i = start; i < p.length; i++){ const n = seg + '.' + (seg === 'MSH' ? i + 1 : i); body += p[i].split(R).map(r => field(n, r)).join(''); }
    return '  ' + el(seg, body);
  });
  return '<HL7Message>\n' + segs.join('\n') + '\n</HL7Message>';
}
/* XML stile Mirth -> ER7 */
function xmlToEr7(doc){
  const root = doc.documentElement; if(!root || root.nodeName !== 'HL7Message') return null;
  const kids = n => [...n.children];
  const msh = kids(root).find(s => s.nodeName === 'MSH');
  const val = (n, d) => { const f = msh && kids(msh).find(x => x.nodeName === n); return f ? f.textContent.trim() : d; };
  const F = val('MSH.1', '|') || '|', enc = val('MSH.2', '^~\\&') || '^~\\&', C = enc[0], R = enc[1], E = enc[2], S = enc[3];
  const code = {[F]:'F', [C]:'S', [S]:'T', [R]:'R', [E]:'E'};
  const esc7 = v => [...v].map(ch => code[ch] ? E + code[ch] + E : ch === '\n' || ch === '\r' ? ' ' : ch).join('');
  const num = n => +n.nodeName.split('.').pop();
  const level = (node, seps) => {
    if(!node.children.length) return esc7(node.textContent);
    const a = []; kids(node).forEach(c => { const i = num(c) - 1; if(i >= 0) a[i] = level(c, seps.slice(1)); });
    return Array.from(a, x => x || '').join(seps[0] || '');
  };
  return kids(root).map(seg => {
    const a = [];
    kids(seg).forEach(f => { const i = num(f), v = seg.nodeName === 'MSH' && i <= 2 ? f.textContent.trim() : level(f, [C, S]); if(i > 0) (a[i] = a[i] || []).push(v); });
    const out = Array.from(a, x => x ? x.join(R) : '').slice(seg.nodeName === 'MSH' ? 2 : 1);
    return [seg.nodeName].concat(out).join(F);
  }).join('\n');
}

/* ---- modelli XSLT ---- */
const h7Sheet = (body, method, ver) => `<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="${ver || '1.0'}" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
  <xsl:output method="${method || 'xml'}" encoding="UTF-8" indent="yes"/>

${body}
</xsl:stylesheet>
`;
const H7_ID = `  <!-- copia identica di tutto ciò che non è ridefinito sotto -->
  <xsl:template match="@*|node()">
    <xsl:copy><xsl:apply-templates select="@*|node()"/></xsl:copy>
  </xsl:template>
`;
const H7_TPL = [
  ['identity', 'Copia identica (base HL7 → HL7)', () => h7Sheet(H7_ID)],
  ['html', 'HL7 → riepilogo HTML paziente', () => h7Sheet(`  <xsl:template match="/HL7Message">
    <html><body>
      <h3>Messaggio <xsl:value-of select="MSH/MSH.9/MSH.9.1"/>^<xsl:value-of select="MSH/MSH.9/MSH.9.2"/></h3>
      <p><b>Paziente: </b><xsl:value-of select="concat(PID/PID.5/PID.5.1, ' ', PID/PID.5/PID.5.2)"/></p>
      <table border="1" cellpadding="4">
        <tr><th>Identificativo</th><th>Tipo</th></tr>
        <xsl:for-each select="PID/PID.3">
          <tr><td><xsl:value-of select="PID.3.1"/></td><td><xsl:value-of select="PID.3.5"/></td></tr>
        </xsl:for-each>
      </table>
    </body></html>
  </xsl:template>`, 'html')],
  ['group2', 'XSLT 2.0 — identificativi raggruppati per tipo', () => h7Sheet(`  <xsl:template match="/HL7Message">
    <Identificativi generato="{format-date(current-date(), '[D01]/[M01]/[Y0001]')}">
      <xsl:for-each-group select="PID/PID.3" group-by="string(PID.3.5)">
        <Tipo codice="{current-grouping-key()}">
          <xsl:value-of select="current-group()/PID.3.1" separator=", "/>
        </Tipo>
      </xsl:for-each-group>
    </Identificativi>
  </xsl:template>`, 'xml', '2.0')],
  ['csv', 'HL7 → testo / CSV', () => h7Sheet(`  <xsl:template match="/HL7Message">
    <xsl:value-of select="MSH/MSH.10/MSH.10.1"/><xsl:text>;</xsl:text>
    <xsl:value-of select="PID/PID.5/PID.5.1"/><xsl:text>;</xsl:text>
    <xsl:value-of select="PID/PID.5/PID.5.2"/><xsl:text>;</xsl:text>
    <xsl:value-of select="PID/PID.7/PID.7.1"/>
  </xsl:template>`, 'text')]
];
const H7_SNIP = [
  ['group', 'XSLT 2.0 — raggruppa (for-each-group)', `<xsl:for-each-group select="/HL7Message/OBX" group-by="string(OBX.3/OBX.3.1)">\n  <xsl:value-of select="current-grouping-key()"/>: <xsl:value-of select="count(current-group())"/>\n</xsl:for-each-group>\n`],
  ['token', 'XSLT 2.0 — dividi un testo (tokenize)', `<xsl:for-each select="tokenize(/HL7Message/PID/PID.5/PID.5.1, '\\s+')">\n  <parte><xsl:value-of select="."/></parte>\n</xsl:for-each>\n`],
  ['field', 'Sostituisci un campo', `  <xsl:template match="MSH.5/MSH.5.1">\n    <MSH.5.1>NUOVO_VALORE</MSH.5.1>\n  </xsl:template>\n`],
  ['delseg', 'Elimina un segmento', `  <xsl:template match="PV1"/>\n`],
  ['map', 'Transcodifica un valore', `  <xsl:template match="PID.8/PID.8.1">\n    <PID.8.1>\n      <xsl:choose>\n        <xsl:when test=". = 'M'">1</xsl:when>\n        <xsl:when test=". = 'F'">2</xsl:when>\n        <xsl:otherwise>9</xsl:otherwise>\n      </xsl:choose>\n    </PID.8.1>\n  </xsl:template>\n`],
  ['date', 'Data HL7 → gg/mm/aaaa', `<xsl:variable name="d" select="PID/PID.7/PID.7.1"/>\n<xsl:value-of select="concat(substring($d,7,2), '/', substring($d,5,2), '/', substring($d,1,4))"/>\n`],
  ['each', 'Ciclo sui segmenti OBX', `<xsl:for-each select="/HL7Message/OBX">\n  <xsl:value-of select="OBX.3/OBX.3.1"/>: <xsl:value-of select="OBX.5/OBX.5.1"/>\n</xsl:for-each>\n`],
  ['if', 'Condizione', `<xsl:if test="MSH/MSH.9/MSH.9.2 = 'A01'">\n  \n</xsl:if>\n`]
];
const H7_XSLW = ['<xsl:template match="">', '<xsl:apply-templates select=""/>', '<xsl:value-of select=""/>', '<xsl:for-each select="">', '<xsl:if test="">', '<xsl:choose>', '<xsl:when test="">', '<xsl:otherwise>', '<xsl:variable name="" select=""/>', '<xsl:call-template name="">', '<xsl:with-param name="" select=""/>', '<xsl:text></xsl:text>', '<xsl:copy-of select=""/>', '<xsl:element name="">', '<xsl:attribute name="">', '<xsl:sort select=""/>'];

function h7State(){
  return ui.hl7 || (ui.hl7 = {msg: H7_SAMPLE, xsl: H7_TPL[0][2](), srcId: '', titolo: '', descr: '', dirty: false, out: '', er7: null, xml: '', tab: 'out', status: '', ok: true, xpath: 'PID/PID.5/PID.5.1', xres: ''});
}
function h7InputXml(){ const m = h7State().msg.trim(); return m.startsWith('<') ? m : er7ToXml(m); }
/* formato del messaggio nel riquadro: 'xml', 'er7' (pipe), '' (vuoto) o '?' (non riconosciuto) */
function h7Fmt(msg){ const m = String(msg || '').replace(/^\uFEFF/, '').trim(); return !m ? '' : m.startsWith('<') ? 'xml' : /^MSH.{5}/.test(m) ? 'er7' : '?'; }
function h7FmtBadge(){ const f = h7Fmt(h7State().msg); return f === 'xml' ? '<span class="badge bd-ok">XML</span>' : f === 'er7' ? '<span class="badge bd-ok">HL7 v2 (pipe)</span>' : f === '?' ? '<span class="badge bd-w">formato non riconosciuto</span>' : ''; }
function h7Parse(src, what){
  const doc = new DOMParser().parseFromString(src, 'application/xml'), er = doc.getElementsByTagName('parsererror')[0];
  if(er){ const t = er.textContent.split('Below is a rendering')[0], m = t.match(/line (\d+)[^:]*: ([^\n]*)/); throw Object.assign(new Error(what + ' non è XML valido' + (m ? ' (riga ' + m[1] + '): ' + m[2] : ': ' + t.slice(0, 200))), {line: m ? +m[1] : 0}); }
  return doc;
}

/* ---- vista ---- */
function h7Hl(src){
  return xmlEsc(src).replace(/(&lt;!--[\s\S]*?(?:--&gt;|$))|(&lt;[\/?]?[\w:.-]+)((?:[^&"']|"[^"]*"|'[^']*'|&(?!gt;))*?)([\/?]?&gt;)/g, (m, com, open, attrs, close) => {
    if(com) return `<i class="h7c">${com}</i>`;
    const cls = open.includes('xsl:') ? 'h7x' : 'h7t';
    return `<b class="${cls}">${open}</b>${attrs.replace(/([\w:.-]+)(\s*=\s*)("[^"]*"|'[^']*')/g, '<span class="h7a">$1</span>$2<span class="h7s">$3</span>')}<b class="${cls}">${close}</b>`;
  }) + '\n ';
}
/* ricerca nei messaggi: q = testo, parte del nome campo (PID.5) o «campo=valore» (PID.8.1=F) */
function h7Match(q, name, desc, val){
  q = String(q || '').trim().toLowerCase(); if(!q) return true;
  const nm = String(name).toLowerCase(), v = String(val).toLowerCase(), i = q.indexOf('=');
  if(i > 0){ const l = q.slice(0, i).trim(), r = q.slice(i + 1).trim(); return nm.startsWith(l) && v.includes(r); }
  return nm.includes(q) || String(desc || '').toLowerCase().includes(q) || v.includes(q);
}
function h7Leaves(msg){
  try{
    const t = String(msg || '').trim(), doc = h7Parse(t.startsWith('<') ? t : er7ToXml(t), 'Il messaggio'), out = [];
    [...doc.documentElement.children].forEach(seg => { const sn = seg.nodeName;
      (function walk(e){ if(!e.children.length){ if(e.textContent !== '') out.push({name: e.nodeName, desc: (H7_NAMES[sn] || {})[+e.nodeName.split('.')[1]] || '', val: e.textContent}); } else [...e.children].forEach(walk); })(seg); });
    return out;
  }catch(e){ return null; }
}
function h7FindAll(q){
  const res = [], add = (sid, stit, mid, mname, msg) => {
    const L = h7Leaves(msg), hits = L ? L.filter(x => h7Match(q, x.name, x.desc, x.val)).map(x => x.name + (x.desc ? ' ' + x.desc : '') + ' = ' + x.val)
      : String(msg || '').split(/\r?\n|\r/).filter(l => l.toLowerCase().includes(q.trim().toLowerCase()));
    if(hits.length) res.push({sid, stit, mid, mname, hits}); };
  add('', '', '', 'Messaggio nel riquadro', h7State().msg);
  state.repo.stili.slice().sort((a, b) => a.titolo.localeCompare(b.titolo)).forEach(o => (o.msgProva || []).forEach(m => add(o.id, o.titolo, m.id, m.nome, m.msg)));
  return res;
}
function h7FindRes(){
  const q = (h7State().qa || '').trim(); if(!q) return '<p class="muted" style="margin:6px 0 0">Scrivi per cercare.</p>';
  const R = h7FindAll(q), tot = state.repo.stili.reduce((n, o) => n + (o.msgProva || []).length, 0) + 1;
  if(!R.length) return `<p class="muted" style="margin:6px 0 0">Nessun risultato in ${tot} messaggi.</p>`;
  return `<p class="muted" style="margin:6px 0">${R.length} messagg${R.length === 1 ? 'io' : 'i'} su ${tot}</p><div style="overflow:auto"><table><thead><tr><th>Foglio di stile</th><th>Messaggio</th><th>Trovato</th><th></th></tr></thead><tbody>${R.slice(0, 100).map(r => `<tr><td>${esc(r.stit) || '<span class="muted">—</span>'}</td><td><b>${esc(r.mname)}</b></td>
    <td>${r.hits.slice(0, 4).map(x => `<code>${esc(String(x).slice(0, 110))}</code>`).join('<br>')}${r.hits.length > 4 ? `<br><span class="muted">… altri ${r.hits.length - 4}</span>` : ''}</td>
    <td>${r.sid ? `<button class="sm" data-act="h7fopen" data-sid="${r.sid}" data-id="${r.mid}">Apri</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
}
function h7FindHtml(){
  const h = h7State();
  return `<div class="card"><div class="row" style="margin:0"><b>Cerca nei messaggi</b><input id="h7qa" value="${esc(h.qa || '')}" placeholder="testo, campo o valore: ROSSI, PID.5, PID.8.1=F" style="flex:2"></div>
    <p class="muted" style="margin:6px 0 0">Cerca nel messaggio del riquadro e in tutti i messaggi di prova di tutti i fogli di stile. «Apri» carica il messaggio (e il suo foglio) nell'editor.</p><div id="h7finds">${h7FindRes()}</div></div>`;
}
function h7Tree(){
  let doc; try{ doc = h7Parse(h7InputXml(), 'Il messaggio'); }catch(e){ return `<span class="muted">${esc(e.message)}</span>`; }
  if(doc.documentElement.nodeName !== 'HL7Message') return '<span class="muted">L\'albero dei campi è disponibile per messaggi HL7 v2.</span>';
  const count = {}, q = (h7State().q || '').trim(); let found = 0;
  const html = [...doc.documentElement.children].map(seg => {
    const sn = seg.nodeName, n = count[sn] = (count[sn] || 0) + 1, rep = {};
    const rows = [...seg.children].flatMap(f => {
      const fn = f.nodeName, r = rep[fn] = (rep[fn] || 0) + 1, idx = +fn.split('.')[1], many = [...seg.children].filter(x => x.nodeName === fn).length > 1;
      return [...f.children].filter(c => c.textContent !== '').map(c => {
        const leaf = (c.children.length ? [...c.children] : [c]).filter(x => h7Match(q, x.nodeName, (H7_NAMES[sn] || {})[idx], x.textContent));
        found += leaf.length;
        return leaf.map(x => { const path = `${sn}${n > 1 ? '[' + n + ']' : ''}/${fn}${many ? '[' + r + ']' : ''}/${c.nodeName}${x !== c ? '/' + x.nodeName : ''}`;
          return `<button type="button" class="h7f" data-act="h7ins" data-p="${path}" title="Inserisci ${path}"><code>${x.nodeName}</code> <span class="muted">${esc((H7_NAMES[sn] || {})[idx] || '')}</span> <b>${esc(x.textContent.slice(0, 40))}</b></button>`; }).join('');
      });
    }).join('');
    return q && !rows ? '' : `<details ${sn === 'PID' || q ? 'open' : ''}><summary><b>${sn}</b>${n > 1 ? ' #' + n : ''}</summary>${rows}</details>`;
  }).join('');
  return q ? (found ? `<div class="muted" style="margin-bottom:4px">${found} camp${found === 1 ? 'o' : 'i'} trovat${found === 1 ? 'o' : 'i'}</div>` + html : '<span class="muted">Nessun campo corrisponde.</span>') : html;
}
function h7OutHtml(){
  const h = h7State();
  const tabs = [['out', 'Risultato'], ['er7', 'HL7 (pipe)'], ['prev', 'Anteprima HTML'], ['xml', 'XML in ingresso']];
  const body = h.tab === 'prev' ? (h.out ? `<iframe sandbox="" class="h7prev" srcdoc="${esc(h.out)}"></iframe>` : '<p class="muted">Esegui la trasformazione per vedere l\'anteprima.</p>')
    : `<pre class="h7pre" id="h7res">${esc(h.tab === 'out' ? h.out : h.tab === 'xml' ? h.xml : (h.er7 === null ? 'Disponibile quando il risultato ha radice <HL7Message>.' : h.er7))}</pre>`;
  return `<div class="bar" style="margin:0 0 8px">${tabs.map(([k, l]) => `<button class="sm ${h.tab === k ? 'pri' : ''}" data-act="h7tab" data-t="${k}">${l}</button>`).join('')}<span class="sp"></span><button class="sm" data-act="h7copy">Copia</button><button class="sm" data-act="h7dl" title="Scarica il contenuto della scheda come file">⬇ Scarica</button></div>${body}`;
}
/* ---- v1.21: convertitore pipe ⇄ XML, separato dal transformer XSLT ---- */
const H7_SEPS = [['cr', 'CR (standard HL7)', '\r'], ['crlf', 'CR+LF (Windows)', '\r\n'], ['lf', 'LF', '\n']];
const h7Sep = () => (H7_SEPS.find(x => x[0] === h7State().csep) || H7_SEPS[0])[2];
/* XML indentato: un elemento per riga; gli elementi con solo testo restano su una riga */
function h7PrettyXml(src){
  const doc = h7Parse(String(src).replace(/^\uFEFF/, '').trim(), 'Il testo nel riquadro XML'), ser = new XMLSerializer();
  const attrs = n => [...n.attributes].map(a => ` ${a.name}="${xmlEsc(a.value).replace(/"/g, '&quot;')}"`).join('');
  const walk = (n, ind) => {
    if(n.nodeType === 3) return n.data.trim() ? ind + xmlEsc(n.data.trim()) : '';
    if(n.nodeType !== 1) return ind + ser.serializeToString(n);
    const kids = [...n.childNodes], els = kids.filter(k => k.nodeType === 1), txt = kids.filter(k => k.nodeType === 3 && k.data.trim());
    if(!kids.length) return `${ind}<${n.nodeName}${attrs(n)}/>`;
    if(!els.length && kids.every(k => k.nodeType === 3 || k.nodeType === 4)) return ind + ser.serializeToString(n);
    if(txt.length) return ind + ser.serializeToString(n);          // contenuto misto: lasciato com'è
    return `${ind}<${n.nodeName}${attrs(n)}>\n` + kids.map(k => walk(k, ind + '  ')).filter(Boolean).join('\n') + `\n${ind}</${n.nodeName}>`;
  };
  const decl = /^\s*<\?xml[^>]*\?>/.exec(src);
  return (decl ? decl[0].trim() + '\n' : '') + [...doc.childNodes].map(k => walk(k, '')).filter(Boolean).join('\n');
}
function h7ConvHtml(){
  const h = h7State(), side = (v, lbl, id, val, ph) => `<div><div class="bar" style="margin:0 0 6px"><b>${lbl}</b><span class="sp"></span><button class="sm" data-act="h7cload" data-v="${v}" title="Apri un file dal computer">📂 Apri file</button><button class="sm" data-act="h7ccopy" data-v="${v}">Copia</button><button class="sm" data-act="h7cdl" data-v="${v}">⬇ Scarica</button><button class="sm" data-act="h7cclear" data-v="${v}">Svuota</button></div>
    <textarea id="${id}" class="code" spellcheck="false" wrap="off" placeholder="${esc(ph)}" aria-label="${esc(lbl)}">${esc(val)}</textarea></div>`;
  return `<div class="card"><p class="muted" style="margin:0 0 10px">Converte un messaggio HL7 v2 dal formato pipe (ER7) all'XML nello stile Mirth Connect (<code>HL7Message/PID/PID.5/PID.5.1</code>) e viceversa. È indipendente dal transformer: non servono motore XSLT né foglio di stile. Ctrl+Invio converte il riquadro in cui si trova il cursore.</p>
  <div class="h7cgrid">${side('p', 'HL7 v2 (pipe)', 'h7cp', h.cp || '', 'MSH|^~\\&|…')}
    <div class="h7cmid"><button class="pri" data-act="h7c2x" title="Converte il pipe a sinistra in XML">Pipe → XML ▶</button><button class="pri" data-act="h7c2p" title="Converte l'XML a destra in pipe">◀ XML → Pipe</button><button data-act="h7csample">Esempio</button></div>
    ${side('x', 'XML (stile Mirth)', 'h7cx', h.cx || '', '<HL7Message>…</HL7Message>')}</div>
  <div class="row" style="margin:10px 0 0;align-items:center"><label class="chk" style="flex:0 0 auto;white-space:nowrap"><input type="checkbox" id="h7cind" ${h.cind === false ? '' : 'checked'}> XML indentato (un elemento per riga)</label>
    <label class="chk" style="flex:0 0 auto;white-space:nowrap">Fine segmento del pipe (copia/download) <select id="h7csep" style="width:auto">${H7_SEPS.map(([k, l]) => `<option value="${k}" ${(h.csep || 'cr') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <span class="sp"></span><button style="flex:0 0 auto" data-act="h7cuse" data-v="p" title="Porta il pipe nel messaggio di prova del transformer">Usa il pipe nel transformer</button><button style="flex:0 0 auto" data-act="h7cuse" data-v="x" title="Porta l'XML nel messaggio di prova del transformer">Usa l'XML nel transformer</button></div>
  <div id="h7cstat" class="${h.cok === false ? 'h7err' : 'muted'}" role="status" style="margin-top:8px">${esc(h.cstat || '')}</div></div>`;
}
function h7CStatus(msg, ok){ const h = h7State(); h.cstat = msg; h.cok = ok; const s = $('#h7cstat'); if(s){ s.textContent = msg; s.className = ok ? 'muted' : 'h7err'; } }
function h7ModesHtml(){
  const m = h7State().mode === 'conv' ? 'conv' : 'xslt', b = (k, l) => `<button role="tab" aria-selected="${m === k}" class="${m === k ? 'pri' : ''}" data-act="h7mode" data-v="${k}">${l}</button>`;
  return `<div class="h7modes" role="tablist" aria-label="Strumenti di HL7 Studio">${b('xslt', '🔁 Transformer XSLT')}${b('conv', '⇄ Convertitore pipe ⇄ XML')}</div>`;
}
function viewHl7(){
  if(h7State().mode === 'conv') return `<h2>HL7 Transformation Studio</h2>${h7ModesHtml()}${h7ConvHtml()}`;
  const h = h7State(), list = state.repo.stili.filter(o => o.tipo !== 'CSS').sort((a, b) => a.titolo.localeCompare(b.titolo));
  const src = state.repo.stili.find(o => o.id === h.srcId), own = h7CanUpdate(src), last = src && svLatest(src);
  return `<h2>HL7 Transformation Studio</h2>${h7ModesHtml()}
  <div id="h7engine">${h7EngineBox()}</div>
  <div class="card"><div class="row" style="margin:0">
    <select data-h7="open"><option value="">Apri un foglio di stile…</option>${list.map(o => `<option value="${o.id}" ${o.id === h.srcId ? 'selected' : ''}>${esc(o.titolo)}${o.autore === H7_AUT ? ' · ' + H7_AUT : ''}</option>`).join('')}</select>
    ${(() => { const o = state.repo.stili.find(x => x.id === h.srcId); return o && o.revisioni && o.revisioni.length ? `<select data-h7="rev" aria-label="Versione del foglio">${o.revisioni.slice().sort((a, b) => b.n - a.n).map(r => `<option value="${r.n}" ${r.n === h.revN ? 'selected' : ''}>v${r.n}${r.isDefault ? ' ⭐' : ''}</option>`).join('')}</select>` : ''; })()}
    <select data-h7="tpl"><option value="">Nuovo da modello…</option>${H7_TPL.map(t => `<option value="${t[0]}">${t[1]}</option>`).join('')}</select>
    <select data-h7="snip"><option value="">Inserisci frammento…</option>${H7_SNIP.map(t => `<option value="${t[0]}">${t[1]}</option>`).join('')}</select></div></div>
  <div class="h7grid">
    <div class="card"><div class="bar" style="margin:0 0 8px"><b>Messaggio di prova</b> <span id="h7fmt">${h7FmtBadge()}</span><span class="sp"></span><button class="sm" data-act="h7conv" title="Converte il messaggio nel riquadro: pipe → XML oppure XML → pipe">⇄ Converti</button><button class="sm" data-act="h7sample">Esempio</button></div>
      <textarea class="code h7msg" id="h7msg" rows="7" spellcheck="false" wrap="off">${esc(h.msg)}</textarea>
      <input id="h7q" value="${esc(h.q || '')}" placeholder="Filtra i campi: testo, campo o valore (es. PID.5, PID.8.1=F)" style="width:100%;margin-top:8px" aria-label="Filtra i campi del messaggio">
      <p class="muted" style="margin:6px 0">HL7 v2 (pipe) o XML: il formato è riconosciuto da solo e in entrambi i casi si trasforma con l'XSLT (il pipe viene prima convertito in XML, vedi la scheda «XML in ingresso»; il risultato compare nel riquadro sotto). Resta solo qui, a meno che tu non lo aggiunga al set di messaggi del foglio (più sotto).</p>
      <div class="h7tree" id="h7tree">${h7Tree()}</div></div>
    <div class="card"><div class="bar" style="margin:0 0 8px"><b>Editor XSLT</b><span class="muted">Ctrl+Invio esegue · Ctrl+Spazio suggerisce</span><span class="sp"></span><button class="sm" data-act="h7edfind" title="Cerca e sostituisci (Ctrl+F)">🔍 Cerca</button><button class="sm" data-act="h7check">Controlla</button><button class="sm pri" data-act="h7run">▶ Esegui</button></div>
      <div id="h7fbar" class="bar" style="margin:0 0 8px;${h.fopen ? '' : 'display:none'}"><input id="h7fq" value="${esc(h.fq || '')}" placeholder="Cerca nell'XSLT" style="width:130px" aria-label="Cerca nell'XSLT"><label class="chk" title="Distingui maiuscole e minuscole"><input type="checkbox" id="h7fc" ${h.fcase ? 'checked' : ''}> Aa</label><span id="h7fcnt" class="muted" style="min-width:56px"></span><button class="sm" data-act="h7fprev" title="Precedente (Maiusc+F3)">↑</button><button class="sm" data-act="h7fnext" title="Successivo (F3 o Invio)">↓</button>
        <input id="h7rep" placeholder="Sostituisci con" value="${esc(h.frep || '')}" style="width:110px" aria-label="Sostituisci con"><button class="sm" data-act="h7frep">Sostituisci</button><button class="sm" data-act="h7frepall" title="Sostituisci tutto">Tutti</button><button class="sm" data-act="h7fclose" title="Chiudi (Esc)">✕</button></div>
      <div class="h7ed"><pre id="h7gut" aria-hidden="true"></pre><div class="h7area"><pre id="h7hl" aria-hidden="true"></pre><textarea id="h7xsl" spellcheck="false" wrap="off" aria-label="Codice XSLT">${esc(h.xsl)}</textarea></div></div>
      <div id="h7sug" class="h7sug" hidden></div>
      <div id="h7status" class="${h.ok ? 'muted' : 'h7err'}" role="status">${esc(h.status)}</div></div>
  </div>
  <div class="card"><div class="row" style="margin:0"><b>XPath</b><input id="h7xp" value="${esc(h.xpath)}" style="flex:2" placeholder="es. PID/PID.5/PID.5.1"><button data-act="h7xpath">Valuta sul messaggio</button></div><pre class="h7pre" id="h7xres" ${h.xres ? '' : 'hidden'}>${esc(h.xres)}</pre></div>
  <div class="card" id="h7out">${h7OutHtml()}</div>
  <div id="h7find">${h7FindHtml()}</div>
  <div id="h7set">${h7SetHtml()}</div>
  <div class="card"><b>Salva nei Fogli di stile</b> <span class="badge">autore: ${H7_AUT}</span>
    <div class="grid" style="margin-top:8px"><div class="fld"><label>Titolo / nome</label><input id="h7tit" value="${esc(h.titolo)}"></div><div class="fld"><label>Descrizione breve</label><input id="h7des" value="${esc(h.descr)}"></div></div>
    ${src ? `<div class="fld" style="margin-top:8px"><label>Note della versione</label><input id="h7vnote" value="${esc(h.vnote || '')}" placeholder="Cosa cambia"></div>` : ''}
    <div class="bar">${own ? `<button class="pri" data-act="h7save">Aggiorna v${last.n}</button>` : ''}${src ? `<button class="${own ? '' : 'pri'}" data-act="h7savever">Salva come nuova versione (v${last ? last.n + 1 : 1})</button>` : ''}<button class="${src ? '' : 'pri'}" data-act="h7savenew">Salva come nuovo foglio</button></div>
    ${src && !own ? '<p class="muted" style="margin:8px 0 0">Le versioni esistenti non vengono sovrascritte: puoi aggiungere una nuova versione o creare un nuovo foglio.</p>' : ''}</div>`;
}
function h7Paint(){
  const ta = $('#h7xsl'); if(!ta) return;
  $('#h7hl').innerHTML = h7Hl(ta.value);
  $('#h7gut').textContent = ta.value.split('\n').map((x, i) => i + 1).join('\n');
  h7Mark(); h7Scroll();
}
/* ricerca nell'editor: posizioni delle occorrenze e evidenziazione sul testo colorato */
function h7Matches(){
  const h = h7State(), q = h.fq || '', ta = $('#h7xsl'); if(!q || !ta) return [];
  const a = h.fcase ? ta.value : ta.value.toLowerCase(), n = h.fcase ? q : q.toLowerCase(), out = []; let i = 0;
  while((i = a.indexOf(n, i)) >= 0 && out.length < 5000){ out.push(i); i += n.length; }
  return out;
}
function h7Mark(){
  const h = h7State(), hl = $('#h7hl'), cnt = $('#h7fcnt'); if(!hl) return;
  const M = h.fopen ? h7Matches() : []; if(h.fi >= M.length || h.fi < 0) h.fi = 0;
  if(cnt) cnt.textContent = !h.fopen || !h.fq ? '' : M.length ? (h.fi + 1) + ' / ' + M.length : 'nessuna';
  if(!M.length) return;
  const len = h.fq.length, nodes = [], w = document.createTreeWalker(hl, NodeFilter.SHOW_TEXT), jobs = []; let pos = 0, nd;
  while((nd = w.nextNode())){ nodes.push({nd, s: pos, e: pos + nd.data.length}); pos += nd.data.length; }
  M.forEach((st, k) => nodes.forEach(x => { const en = st + len; if(x.e <= st || x.s >= en) return;
    const r = document.createRange(); r.setStart(x.nd, Math.max(st, x.s) - x.s); r.setEnd(x.nd, Math.min(en, x.e) - x.s); jobs.push([r, k]); }));
  for(let j = jobs.length - 1; j >= 0; j--){ const m = document.createElement('mark'); m.className = 'h7m' + (jobs[j][1] === h.fi ? ' cur' : ''); jobs[j][0].surroundContents(m); }
}
function h7FGo(k){
  const h = h7State(), ta = $('#h7xsl'), M = h7Matches(); if(!M.length){ h.fi = 0; h7Paint(); return; }
  h.fi = (k % M.length + M.length) % M.length; const st = M[h.fi], before = ta.value.slice(0, st), line = before.split('\n').length, col = st - before.lastIndexOf('\n') - 1;
  ta.scrollTop = Math.max(0, (line - 8) * 19.5); ta.scrollLeft = col < 60 ? 0 : Math.max(0, (col - 30) * 7.9);
  h7Paint();
}
function h7FOpen(){
  const h = h7State(), ta = $('#h7xsl'), q = $('#h7fq'), sel = ta.value.slice(ta.selectionStart, ta.selectionEnd);
  h.fopen = true; $('#h7fbar').style.display = ''; if(sel && !sel.includes('\n')){ h.fq = sel; q.value = sel; }
  q.focus(); q.select(); const M = h7Matches(); h7FGo(Math.max(0, M.findIndex(x => x >= ta.selectionStart)));
}
function h7FClose(){
  const h = h7State(), ta = $('#h7xsl'), M = h7Matches(), st = M[h.fi]; h.fopen = false; $('#h7fbar').style.display = 'none';
  h7Paint(); ta.focus(); if(st !== undefined) ta.setSelectionRange(st, st + h.fq.length);
}
function h7FRepl(all){
  const h = h7State(), ta = $('#h7xsl'), M = h7Matches(), r = $('#h7rep').value; if(!M.length){ toast('Nessuna occorrenza'); return; }
  if(all){ let out = '', last = 0; M.forEach(st => { out += ta.value.slice(last, st) + r; last = st + h.fq.length; }); out += ta.value.slice(last);
    ta.setSelectionRange(0, ta.value.length); h7Insert(out); toast(M.length + ' sostituzioni'); }
  else { const st = M[h.fi]; ta.setSelectionRange(st, st + h.fq.length); h7Insert(r); }
  h7FGo(h.fi);
}
function h7Scroll(){ const ta = $('#h7xsl'); $('#h7hl').style.transform = `translate(${-ta.scrollLeft}px,${-ta.scrollTop}px)`; $('#h7gut').scrollTop = ta.scrollTop; }
function h7Insert(text){
  const ta = $('#h7xsl'); ta.focus();
  if(!document.execCommand('insertText', false, text)) ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, 'end');   // execCommand mantiene Ctrl+Z
  h7State().xsl = ta.value; h7State().dirty = true; h7Paint();
}
/* suggerimenti: istruzioni XSLT e percorsi presenti nel messaggio */
function h7Suggest(){
  const ta = $('#h7xsl'), box = $('#h7sug'), word = (ta.value.slice(0, ta.selectionStart).match(/[<\w:.\/-]*$/) || [''])[0];
  let all = H7_XSLW;
  if(word && !word.startsWith('<')) all = [...new Set([...$('#h7tree').querySelectorAll('.h7f')].map(b => b.dataset.p))];
  const hit = all.filter(x => x.toLowerCase().includes(word.toLowerCase())).slice(0, 12);
  box.hidden = false; box.dataset.n = word.length;
  box.innerHTML = hit.length ? hit.map(x => `<button type="button" class="sm" data-act="h7pick" data-v="${esc(x)}">${esc(x)}</button>`).join('') : '<span class="muted">Nessun suggerimento</span>';
}
function h7Status(msg, ok){ const h = h7State(); h.status = msg; h.ok = ok; const s = $('#h7status'); if(s){ s.textContent = msg; s.className = ok ? 'muted' : 'h7err'; } }
function h7GotoLine(n){ const ta = $('#h7xsl'), L = ta.value.split('\n'); if(!n || n > L.length) return; const a = L.slice(0, n - 1).join('\n').length + (n > 1 ? 1 : 0); ta.focus(); ta.setSelectionRange(a, a + L[n - 1].length); ta.scrollTop = Math.max(0, (n - 4) * 19.5); h7Scroll(); }
function h7Check(){
  try{
    const doc = h7Parse(h7State().xsl, 'Il foglio'), r = doc.documentElement;
    if(r.namespaceURI !== 'http://www.w3.org/1999/XSL/Transform') throw new Error('L\'elemento radice deve essere xsl:stylesheet o xsl:transform');
    h7Status('XML ben formato. La correttezza XSLT si verifica eseguendo la trasformazione.', true); return doc;
  }catch(e){ h7Status(e.message, false); h7GotoLine(e.line); return null; }
}
/* ---- motori XSLT (v1.13): selezionabili e modificabili in ogni momento ---- */
const H7_NATIVE = typeof window.XSLTProcessor === 'function';
const H7_ENGINES = [['saxon', 'XSLT 2.0 — Saxon HE (integrato)'], ['cdn', 'XSLT 1.0 — xslt-polyfill da cdnjs'], ['file', 'XSLT 1.0 — xslt-polyfill da file'], ...(H7_NATIVE ? [['native', 'XSLT 1.0 — motore del browser']] : [])];
const h7Br = {info: '', err: ''};          // stato del motore Saxon integrato nell'applicazione
let h7Sel = '';
try{ h7Sel = localStorage.getItem(H7_LS) || ''; }catch(e){}
if(!H7_ENGINES.some(x => x[0] === h7Sel)) h7Sel = 'saxon';       // predefinito: XSLT 2.0 integrato
const h7HasPoly = () => typeof window.XSLTProcessor === 'function';
function h7SetEngine(v){
  h7Sel = v; h7Br.err = ''; try{ localStorage.setItem(H7_LS, v); }catch(e){}
  const h = h7State(); h.out = ''; h.er7 = null; h.status = ''; h.ok = true;
  if(v === 'cdn' && !h7HasPoly()) h7LoadEngine(H7_CDN);
  if(v === 'saxon') h7Ping();
  h7Refresh();
}
function h7LoadEngine(src){
  window.xsltUsePolyfillOnlyIfNeeded = true; window.xsltDontAutoloadXmlDocs = true;
  const s = document.createElement('script'); s.charset = 'utf-8'; s.src = src;
  s.onload = () => { toast(h7HasPoly() ? 'Motore XSLT 1.0 caricato' : 'Il file non ha attivato il motore XSLT'); h7Refresh(); };
  s.onerror = () => { s.remove(); toast('Motore XSLT non raggiungibile: controlla la rete, caricalo da file o scegli un altro motore'); };
  document.head.appendChild(s);
}
/* Saxon HE è un servizio dell'applicazione (stesso indirizzo): nessun ponte esterno né codice di accesso. */
async function h7Server(path, body){
  let r;
  try{ r = await fetch('/api/xslt' + path, body === undefined ? {cache: 'no-store'} : {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)}); }
  catch(e){ throw new Error('Motore Saxon non raggiungibile: l\'applicazione Repository non è in esecuzione.'); }
  const t = await r.text(); if(!r.ok) throw new Error(t || 'Errore ' + r.status); return t;
}
async function h7Ping(){
  try{ h7Br.info = await h7Server('/info'); h7Br.err = ''; }catch(e){ h7Br.info = ''; h7Br.err = e.message; }
  const x = $('#h7engine'); if(x && ui.view === 'hl7') x.innerHTML = h7EngineBox();
}
function h7EngineBox(){
  const sel = `<label class="chk"><b>Motore</b> <select data-h7eng><option value="">— scegli —</option>${H7_ENGINES.map(([k, l]) => `<option value="${k}" ${h7Sel === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`;
  let st = '', body = '';
  if(h7Sel === 'saxon'){
    st = h7Br.info ? `<span class="badge bd-ok">${esc(h7Br.info)}</span>` : h7Br.err ? '<span class="badge bd-w">non raggiungibile</span>' : '<span class="badge bd-w">verifica in corso…</span>';
    body = h7Br.err ? `<p class="h7err">${esc(h7Br.err)}</p>` : '<p class="muted" style="margin:8px 0 0">Motore incluso nell\'applicazione: nessuna installazione e nessun codice di accesso. I fogli XSLT 2.0 usano questo motore in automatico.</p>';
  } else if(h7Sel === 'cdn' || h7Sel === 'file'){
    st = h7HasPoly() ? '<span class="badge bd-ok">XSLT 1.0 attivo</span>' : '<span class="badge bd-w">non caricato</span>';
    if(!h7HasPoly()) body = h7Sel === 'cdn' ? '<div class="row" style="margin:8px 0 0"><button class="pri" data-act="h7cdn">Carica (serve Internet)</button></div>' : '<p><input type="file" accept=".js" data-h7file></p>';
  } else if(h7Sel === 'native') st = '<span class="badge bd-ok">XSLT 1.0 attivo</span>';
  else body = '<p class="muted" style="margin-bottom:0">Editor, controllo XML, conversione HL7 e XPath funzionano anche senza motore. Per eseguire le trasformazioni scegline uno.</p>';
  return `<div class="card"><div class="bar" style="margin:0">${sel} ${st}</div>${body}</div>`;
}
function h7Download(name, text){
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type: 'application/octet-stream'})); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function h7Transform(xsl, input, xslText, xmlText){
  const h = h7State();
  const ver = xsl.documentElement.getAttribute('version') || '1.0';
  const o = xsl.getElementsByTagNameNS('http://www.w3.org/1999/XSL/Transform', 'output')[0], method = o ? o.getAttribute('method') : '';
  // fogli XSLT 2.0 o superiori: sempre Saxon (integrato), anche se è scelto un altro motore
  if(h7Sel === 'saxon' || parseFloat(ver) >= 2) return h7Server('/transform', {xsl: xslText === undefined ? h.xsl : xslText, xml: xmlText === undefined ? h.xml : xmlText});
  if(!h7Sel || !h7HasPoly()) throw new Error('Per eseguire la trasformazione scegli e attiva un motore (riquadro in alto).');
  const p = new XSLTProcessor(); p.importStylesheet(xsl);
  const frag = p.transformToFragment(input, document.implementation.createDocument(null, null, null));
  if(!frag) throw new Error('Il motore XSLT non ha prodotto risultato: controlla istruzioni ed espressioni XPath.');
  return method === 'text' ? frag.textContent : [...frag.childNodes].map(n => new XMLSerializer().serializeToString(n)).join('');
}
async function h7Run(){
  const h = h7State(); h.out = ''; h.er7 = null;
  const xsl = h7Check();
  if(xsl){
    try{
      h.xml = h7InputXml(); const input = h7Parse(h.xml, 'Il messaggio');
      h7Status('Trasformazione in corso…', true);
      h.out = await h7Transform(xsl, input);
      const d = new DOMParser().parseFromString(h.out.replace(/^\s*<\?xml[^>]*\?>/, ''), 'application/xml');
      if(!d.getElementsByTagName('parsererror')[0] && d.documentElement.nodeName === 'HL7Message') h.er7 = xmlToEr7(d);
      h7Status('Trasformazione eseguita.', true);
    }catch(e){ h7Status(e.message, false); const m = e.message.match(/^riga (\d+)/); if(m) h7GotoLine(+m[1]); }
  }
  if($('#h7out')) $('#h7out').innerHTML = h7OutHtml();
}
function h7XPath(){
  const h = h7State();
  try{
    const doc = h7Parse(h7InputXml(), 'Il messaggio'), r = doc.evaluate(h.xpath, doc.documentElement, null, XPathResult.ANY_TYPE, null);
    if(r.resultType === 1) h.xres = String(r.numberValue); else if(r.resultType === 2) h.xres = r.stringValue; else if(r.resultType === 3) h.xres = String(r.booleanValue);
    else { const a = []; let n; while((n = r.iterateNext())) a.push(n.textContent); h.xres = a.length + ' risultat' + (a.length === 1 ? 'o' : 'i') + (a.length ? '\n' + a.join('\n') : ''); }
  }catch(e){ h.xres = 'Errore: ' + e.message; }
  const x = $('#h7xres'); x.hidden = false; x.textContent = h.xres;
}
const h7Discard = () => !h7State().dirty || confirm('Le modifiche all\'XSLT non salvate andranno perse. Continuare?');
function h7Open(id, n){
  const o = state.repo.stili.find(x => x.id === id); if(!o) return;
  const r = (o.revisioni || []).find(x => x.n === n) || svLatest(o);
  Object.assign(h7State(), {xsl: r ? r.codice : o.codice, revN: r ? r.n : null, vnote: '', srcId: id, titolo: o.titolo, descr: o.descrizione, dirty: false, out: '', er7: null, status: '', ok: true, sres: null, cres: null, sd: null, ca: '', cb: '', mname: ''});
}
function h7CanUpdate(src){ const r = src && svLatest(src); return !!r && r.n === h7State().revN && r.autore === H7_AUT; }
/* mode: 'upd' aggiorna l'ultima versione (solo se di HL7 Studio), 'ver' nuova versione, 'new' nuovo foglio */
function h7Save(mode){
  const h = h7State(), L = state.repo.stili, src = L.find(o => o.id === h.srcId);
  if(!src) mode = 'new'; else if(mode === 'upd' && !h7CanUpdate(src)) mode = 'ver';
  const tit = h.titolo.trim(); if(!tit){ toast('Il titolo è obbligatorio'); return; }
  if(!h7Check()) { toast('Salvataggio annullato: il foglio non è XML valido'); return; }
  if(L.some(o => (mode === 'new' || o !== src) && o.titolo.trim().toLowerCase() === tit.toLowerCase())){ toast('Esiste già un foglio con questo titolo: cambialo'); return; }
  let o = src;
  if(mode === 'ver'){ const last = svLatest(src); if(last && svNorm(last.codice) === svNorm(h.xsl)){ toast('Nessuna modifica rispetto alla v' + last.n); return; } }
  if(mode === 'new'){
    o = newRepo('stili'); o.revisioni = []; o.msgProva = [];
    if(src) ['prodotti', 'clienti', 'versioni', 'note', 'uso', 'msgProva'].forEach(k => { o[k] = JSON.parse(JSON.stringify(src[k] || (k === 'msgProva' ? [] : ''))); });
    L.push(o);
  }
  const last = svLatest(o);
  if(mode === 'upd') Object.assign(last, {codice: h.xsl, data: Date.now(), note: (h.vnote || '').trim() || last.note});
  else o.revisioni.push(svNew(last ? last.n + 1 : 1, h.xsl, {autore: H7_AUT, note: (h.vnote || '').trim(), verIds: last ? last.verIds.slice() : [], isDefault: !last}));
  Object.assign(o, {titolo: tit, descrizione: h.descr, tipo: 'XSL / XSLT', aggiornata: Date.now()}); svSync(o);
  if(!o.uso) o.uso = 'Trasformazione messaggio HL7';
  h.srcId = o.id; h.revN = svLatest(o).n; h.vnote = ''; h.dirty = false; h.sres = null; h.cres = null; h.sd = null; h.ca = ''; h.cb = '';
  logAct('🏥', (mode === 'new' ? 'Nuovo' : mode === 'ver' ? 'Nuova versione v' + h.revN + ' del' : 'Aggiornato') + ' foglio di stile «' + tit + '»', H7_AUT);
  commit(); render(); toast('Salvato: v' + h.revN + ' (autore ' + H7_AUT + ')');
}
