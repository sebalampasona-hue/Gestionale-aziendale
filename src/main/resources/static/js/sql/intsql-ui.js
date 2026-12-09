'use strict';
/* ---- intSQL: interfaccia (pannello nella scheda query + vista dedicata) ---- */
const INT_ESITO = {completa: ['Analisi completa', 'bd-ok'], incertezze: ['Con incertezze', 'bd-w'], 'non analizzata': ['Non analizzata', 'bd-e'], vuota: ['Nessun SQL', '']};
const INT_ICON = {grave: '⛔', parz: '⚠️', info: 'ℹ️'};
const INT_LV = {alto: ['Alto', 'bd-e'], medio: ['Medio', 'bd-w'], info: ['Info', '']};
const INT_CAT = {dati: 'dati', prestazioni: 'prestazioni', qualita: 'qualità'};
const intBadge = e => { const x = INT_ESITO[e] || [e, '']; return `<span class="badge ${x[1]}">${x[0]}</span>`; };
const intCache = new Map();
const intOpts = () => ({chiavi: state.settings.intChiavi ? state.chiaviDb : null});
function analyzeCached(sql){
  const k = (state.settings.intChiavi ? JSON.stringify(state.chiaviDb) : '') + '\u0001' + String(sql || '');
  if(!intCache.has(k)){ if(intCache.size > 400) intCache.clear(); intCache.set(k, intSQL.analyze(String(sql || ''), intOpts())); }
  return intCache.get(k);
}
const intSplit = s => String(s || '').split(',').map(x => x.trim()).filter(Boolean);
const isFalso = (qid, key) => state.falsiAllarmi.some(f => f.q === qid && f.key === key);
const rischiAttivi = (res, qid) => res.rischi.filter(r => !isFalso(qid, r.key));

function intTipoSelect(nome){
  const cur = state.oggettiDb[nome] || '', sug = intSQL.suggerisciTipo(nome);
  return `<select data-oggtipo="${esc(nome)}"><option value="">da classificare${sug ? ' (suggerito: ' + sug + ')' : ''}</option><option value="tabella" ${cur === 'tabella' ? 'selected' : ''}>Tabella</option><option value="vista" ${cur === 'vista' ? 'selected' : ''}>Vista</option></select>`;
}
const intChiaveInput = nome => `<input data-chiave="${esc(nome)}" value="${esc((state.chiaviDb[nome] || []).join(', '))}" placeholder="es. id oppure id_a, id_b" style="min-width:140px">`;
function intOrigin(c){
  if(c.star) return `<span class="muted">tutte le colonne di</span> ${c.origini.map(x => esc(x.tabella)).join(', ') || '—'}`;
  let h = c.origini.map(x => `${esc(x.tabella)}.${esc(x.colonna)}${x.via && x.via.length ? ` <span class="muted">(via ${x.via.map(esc).join(' › ')})</span>` : ''}`).join('<br>');
  if(!h) h = '<span class="muted">—</span>';
  if(c.incerta) h += `<br><span style="color:var(--warn)">⚠ origine incerta${c.cand ? ': ' + c.cand.map(esc).join(' / ') : ''}</span>`;
  else if(c.dedotta) h += ' <span class="muted">(dedotta)</span>';
  return h;
}

/* ---- diagramma dei join (SVG) · v1.9 ---- */
const gTrunc = (s, n) => { s = String(s); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
let gSeq = 0;
const gBez = (p, t) => { const u = 1 - t; return {x: u * u * u * p[0] + 3 * u * u * t * p[2] + 3 * u * t * t * p[4] + t * t * t * p[6], y: u * u * u * p[1] + 3 * u * u * t * p[3] + 3 * u * t * t * p[5] + t * t * t * p[7]}; };
function intGraphSvg(blk){
  const N = blk.nodi, E = blk.archi, cnt = N.length;
  if(!cnt) return '<span class="muted">Nessuna sorgente nel FROM.</span>';
  const tipoDi = nd => nd.kind === 'table' ? (state.oggettiDb[nd.name] === 'vista' ? 'vista' : state.oggettiDb[nd.name] === 'tabella' ? 'tabella' : 'da classificare') : nd.kind === 'cte' ? 'CTE' : nd.kind === 'func' ? 'funzione' : 'sottoquery';
  const clsDi = nd => nd.kind === 'table' ? (state.oggettiDb[nd.name] === 'vista' ? 'n-view' : state.oggettiDb[nd.name] === 'tabella' ? 'n-tab' : 'n-unk') : nd.kind === 'cte' ? 'n-cte' : 'n-sub';
  const info = N.map(nd => {
    const sub = tipoDi(nd) + (nd.alias && nd.alias !== nd.name ? ' · ' + nd.alias : '');
    const usa = nd.star ? '★ tutte le colonne' : (nd.usate.length ? 'usa: ' + gTrunc(nd.usate.slice(0, 3).join(', ') + (nd.usate.length > 3 ? ' +' + (nd.usate.length - 3) : ''), 34) : '');
    const lab = gTrunc(nd.label, 30);
    const w = Math.min(250, Math.max(130, lab.length * 7.4 + 24, sub.length * 6.2 + 24, usa.length * 6.2 + 24));
    return {nd, lab, sub, usa, w, h: 12 + (2 + (usa ? 1 : 0)) * 16 + 6};
  });

  /* 1 · livelli: ricerca in ampiezza dal primo elemento del FROM, una volta per ogni gruppo di tabelle collegate */
  const adj = N.map(() => new Set()); E.forEach(e => { adj[e.da].add(e.a); adj[e.a].add(e.da); });
  const layer = new Array(cnt).fill(-1), comps = [];
  for(let s = 0; s < cnt; s++){
    if(layer[s] >= 0) continue;
    const members = [s]; layer[s] = 0;
    for(let h = 0; h < members.length; h++){ const i = members[h]; [...adj[i]].sort((x, y) => x - y).forEach(j => { if(layer[j] < 0){ layer[j] = layer[i] + 1; members.push(j); } }); }
    comps.push(members);
  }
  /* 2 · ordine dentro i livelli: media delle posizioni dei vicini (riduce gli incroci) */
  const order = new Array(cnt).fill(0);
  const compL = comps.map(members => {
    const L = []; members.slice().sort((x, y) => x - y).forEach(i => { (L[layer[i]] = L[layer[i]] || []).push(i); });
    const num = () => L.forEach(l => l.forEach((i, k) => { order[i] = k; }));
    const bary = (l, ref) => {
      const key = i => { const nb = [...adj[i]].filter(j => layer[j] === ref); return nb.length ? nb.reduce((s, j) => s + order[j], 0) / nb.length : order[i]; };
      const ks = new Map(l.map(i => [i, key(i)])); l.sort((x, y) => ks.get(x) - ks.get(y) || x - y); l.forEach((i, k) => { order[i] = k; });
    };
    num();
    for(let it = 0; it < 4; it++){ for(let c = 1; c < L.length; c++) bary(L[c], c - 1); for(let c = L.length - 2; c >= 0; c--) bary(L[c], c + 1); }
    return L;
  });
  const nc = Math.max(...compL.map(L => L.length));

  /* 3 · etichette e spazio tra i livelli */
  const loopCnt = {}, loopK = E.map(e => { if(layer[e.da] !== layer[e.a]) return -1; const c = layer[e.da]; return (loopCnt[c] = (loopCnt[c] || 0) + 1) - 1; });
  const labs = E.map(e => {
    const kind = String(e.tipo).replace('NATURAL ', ''), bad = e.tipo === 'CARTESIANO' || e.tipo === 'CROSS';
    const l1 = (e.tipo === 'CARTESIANO' ? 'NESSUN LEGAME' : e.tipo) + (e.incerta ? ' ?' : '');
    const c0 = e.cond[0] || (e.extra[0] ? '⚙ ' + e.extra[0] : '');
    const l2 = gTrunc(c0, 30) + (e.cond.length + e.extra.length > 1 ? '  +' + (e.cond.length + e.extra.length - 1) : '') + (e.cond.length && e.extra.length ? '  ⚙' : '');
    return {kind, bad, l1, l2, lw: Math.max(l1.length * 6.6, l2.length * 6.1) + 12, lh: l2 ? 31 : 18, full: l1 + ': ' + [].concat(e.cond, e.extra).join(' AND ')};
  });
  const gap = new Array(nc).fill(150), hasLoop = new Array(nc).fill(false);
  E.forEach((e, k) => {
    const c = Math.min(layer[e.da], layer[e.a]);
    if(loopK[k] >= 0){ hasLoop[c] = true; gap[c] = Math.max(gap[c], 0.75 * (38 + 26 * loopK[k]) + labs[k].lw / 2 + 24); }
    else gap[c] = Math.max(gap[c], labs[k].lw + 44);
  });

  /* 4 · coordinate: colonne di larghezza uniforme, gruppi non collegati impilati */
  const colW = Array.from({length: nc}, (_, c) => Math.max(0, ...compL.map(L => L[c] ? Math.max(...L[c].map(i => info[i].w)) : 0)));
  const PAD = 14, RG = 26, CG = 44;
  const colX = []; let xx = PAD; colW.forEach((w, c) => { colX[c] = xx; xx += w + gap[c]; });
  const pos = new Array(cnt); let y0 = PAD;
  compL.forEach(L => {
    const hs = L.map(l => l.reduce((s, i) => s + info[i].h, 0) + (l.length - 1) * RG), Hc = Math.max(...hs);
    L.forEach((l, c) => { let y = y0 + (Hc - hs[c]) / 2; l.forEach(i => { pos[i] = {x: colX[c], y, w: colW[c], h: info[i].h, c}; y += info[i].h + RG; }); });
    y0 += Hc + CG;
  });
  const W = Math.ceil(colX[nc - 1] + colW[nc - 1] + (hasLoop[nc - 1] ? gap[nc - 1] : 0) + PAD), H = Math.ceil(y0 - CG + PAD);

  /* 5 · punti di attacco distinti sul bordo di ogni riquadro, ordinati per posizione del vicino */
  const side = N.map(() => ({L: [], R: []})), ports = {};
  E.forEach((e, ei) => {
    const A = e.da, B = e.a;
    if(layer[A] === layer[B]){ side[A].R.push({ei, other: B}); side[B].R.push({ei, other: A}); }
    else { const l = layer[A] < layer[B] ? A : B, r = l === A ? B : A; side[l].R.push({ei, other: r}); side[r].L.push({ei, other: l}); }
  });
  side.forEach((s, i) => ['L', 'R'].forEach(k => {
    const arr = s[k].sort((p, q) => (pos[p.other].y + pos[p.other].h / 2) - (pos[q.other].y + pos[q.other].h / 2) || p.ei - q.ei);
    arr.forEach((it, j) => { ports[it.ei + '|' + i] = pos[i].y + pos[i].h * (j + 1) / (arr.length + 1); });
  }));

  /* 6 · collegamenti ed etichette (senza sovrapposizioni) */
  const mid = 'gm' + (++gSeq);
  const placed = [], nodeR = pos.map(p => ({x: p.x, y: p.y, w: p.w, h: p.h}));
  const hit = (r, o) => r.x < o.x + o.w + 3 && o.x < r.x + r.w + 3 && r.y < o.y + o.h + 3 && o.y < r.y + r.h + 3;
  let edges = '', labels = '';
  E.forEach((e, ei) => {
    const lb = labs[ei], sameC = layer[e.da] === layer[e.a];
    const X = (sameC || layer[e.da] < layer[e.a]) ? e.da : e.a, Y = X === e.da ? e.a : e.da, PX = pos[X], PY = pos[Y];
    const y1 = ports[ei + '|' + X], y2 = ports[ei + '|' + Y];
    let p;
    if(sameC){ const off = 38 + 26 * loopK[ei], xr = PX.x + PX.w; p = [xr, y1, xr + off, y1, xr + off, y2, xr, y2]; }
    else { const x1 = PX.x + PX.w, x2 = PY.x, dx = Math.max(50, (x2 - x1) * 0.45); p = [x1, y1, x1 + dx, y1, x2 - dx, y2, x2, y2]; }
    const opt = new Set();
    if(lb.kind === 'FULL'){ opt.add(e.da); opt.add(e.a); }
    else if(lb.kind === 'LEFT' && (e.jn === e.da || e.jn === e.a)) opt.add(e.jn);
    else if(lb.kind === 'RIGHT' && (e.jn === e.da || e.jn === e.a)) opt.add(e.jn === e.da ? e.a : e.da);
    const outer = ['LEFT', 'RIGHT', 'FULL'].includes(lb.kind);
    const ecls = lb.bad ? 'e-bad' : e.tipo === 'WHERE' ? 'e-where' : outer ? 'e-out' : 'e-in';
    const mk = (opt.has(X) ? ` marker-start="url(#${mid})"` : '') + (opt.has(Y) ? ` marker-end="url(#${mid})"` : '');
    const d = `M${p[0]},${p[1]} C${p[2]},${p[3]} ${p[4]},${p[5]} ${p[6]},${p[7]}`;
    /* posizione dell'etichetta: prova diversi punti della curva, poi sposta in verticale */
    const at = (pt, dy) => ({x: pt.x - lb.lw / 2, y: pt.y - lb.lh / 2 + dy, w: lb.lw, h: lb.lh});
    const free = r => !placed.some(o => hit(r, o)) && !nodeR.some(o => hit(r, o));
    let r = null;
    for(const t of [0.5, 0.4, 0.6, 0.3, 0.7]){ const c = at(gBez(p, t), 0); if(free(c)){ r = c; break; } }
    if(!r){ const pt = gBez(p, 0.5); for(let k = 0; k < 40 && !r; k++){ const c = at(pt, (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 8); if(free(c)) r = c; } }
    if(!r) r = at(gBez(p, 0.5), 0);
    placed.push(r);
    const da = `data-e="${ei}" data-a="${e.da}" data-b="${e.a}"`;
    edges += `<path class="ge ${ecls}" ${da} d="${d}"${mk}><title>${esc(lb.full)}</title></path>`;
    labels += `<g class="glabg" ${da}><title>${esc(lb.full)}</title><rect class="glab" x="${r.x}" y="${r.y}" width="${lb.lw}" height="${lb.lh}" rx="4"/><text class="gl1${lb.bad ? ' bad' : ''}" x="${r.x + lb.lw / 2}" y="${r.y + (lb.l2 ? 12.5 : 13)}" text-anchor="middle">${esc(lb.l1)}</text>${lb.l2 ? `<text class="gl2" x="${r.x + lb.lw / 2}" y="${r.y + 25.5}" text-anchor="middle">${esc(lb.l2)}</text>` : ''}</g>`;
  });
  const boxes = info.map((o, i) => { const p = pos[i];
    return `<g class="gnode" data-n="${i}"><title>${esc(o.nd.name + ' · ' + o.sub + (o.nd.usate.length ? ' · colonne usate: ' + o.nd.usate.join(', ') : ''))}</title><rect class="gbox ${clsDi(o.nd)}" x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="7"/><text class="gt" x="${p.x + 10}" y="${p.y + 20}">${esc(o.lab)}</text><text class="gs" x="${p.x + 10}" y="${p.y + 36}">${esc(o.sub)}</text>${o.usa ? `<text class="gs" x="${p.x + 10}" y="${p.y + 52}">${esc(o.usa)}</text>` : ''}</g>`; }).join('');
  const defs = `<defs><marker id="${mid}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path class="garrow" d="M0,0 L10,5 L0,10 z"/></marker></defs>`;
  return `<svg class="gsvg" data-w="${W}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="max-width:none" role="img" aria-label="Diagramma dei join">${defs}${edges}${boxes}${labels}</svg>`;
}
/* evidenziazione al passaggio del mouse */
let gHot = null;
function gClear(svg){ svg.classList.remove('hl'); svg.querySelectorAll('.on').forEach(x => x.classList.remove('on')); }
function gApply(svg, g){
  gClear(svg);
  const nodes = new Set(), edges = new Set();
  if(g.classList.contains('gnode')){
    const n = g.dataset.n; nodes.add(n);
    svg.querySelectorAll('[data-e]').forEach(x => { if(x.dataset.a === n || x.dataset.b === n){ edges.add(x.dataset.e); nodes.add(x.dataset.a); nodes.add(x.dataset.b); } });
  } else { edges.add(g.dataset.e); nodes.add(g.dataset.a); nodes.add(g.dataset.b); }
  svg.querySelectorAll('[data-e]').forEach(x => { if(edges.has(x.dataset.e)) x.classList.add('on'); });
  svg.querySelectorAll('.gnode').forEach(x => { if(nodes.has(x.dataset.n)) x.classList.add('on'); });
  svg.classList.add('hl');
}
document.addEventListener('mouseover', e => {
  const g = e.target.closest ? e.target.closest('.gnode,.glabg,.ge') : null, svg = g ? g.closest('svg.gsvg') : null;
  if(gHot && gHot !== svg){ gClear(gHot); gHot = null; }
  if(svg){ gApply(svg, g); gHot = svg; }
});
/* esportazione SVG autonoma (stili risolti con i colori del tema corrente) */
function gExport(svg, name){
  const cs = getComputedStyle(document.documentElement), v = k => cs.getPropertyValue(k).trim() || '#888';
  const css = `.gbox{fill:${v('--card')};stroke-width:1.7}.n-tab{stroke:${v('--pri')}}.n-view{stroke:${v('--ok')}}.n-cte{stroke:${v('--warn')}}.n-sub{stroke:${v('--warn')};stroke-dasharray:5 3}.n-unk{stroke:${v('--mut')};stroke-dasharray:4 3}.gt{fill:${v('--tx')};font:600 12.5px sans-serif}.gs{fill:${v('--mut')};font:11px sans-serif}.ge{fill:none;stroke:${v('--mut')};stroke-width:1.7}.e-in{stroke:${v('--pri')}}.e-out{stroke:${v('--warn')};stroke-dasharray:7 4}.e-bad{stroke:${v('--err')};stroke-dasharray:2 3}.e-where{stroke-width:1.2}.glab{fill:${v('--card')};stroke:${v('--bd')}}.gl1{fill:${v('--tx')};font:600 10.5px sans-serif}.gl1.bad{fill:${v('--err')}}.gl2{fill:${v('--mut')};font:10.5px monospace}.garrow{fill:${v('--warn')}}`;
  const c = svg.cloneNode(true); c.removeAttribute('style'); gClear(c);
  const s = new XMLSerializer().serializeToString(c).replace(/^<svg([^>]*)>/, '<svg$1><style>' + css + '</style><rect width="100%" height="100%" fill="' + v('--card') + '"/>');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([s], {type: 'image/svg+xml'}));
  a.download = 'join-' + String(name || 'diagramma').replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 40) + '.svg'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function intGraphHtml(res, qid){
  if(!res.grafo.length) return '<span class="muted">Nessun diagramma: la query non contiene una SELECT riconoscibile.</span>';
  const legend = '<div class="muted" style="font-size:12px;margin-bottom:8px">Riquadri: <b style="color:var(--pri)">tabella</b> · <b style="color:var(--ok)">vista</b> · grigio tratteggiato = da classificare · <b style="color:var(--warn)">CTE / sottoquery</b>. Linee: <b style="color:var(--pri)">azzurra piena = INNER</b> · <b style="color:var(--warn)">arancione tratteggiata = join esterno</b> (la freccia punta al lato che può restare vuoto, cioè NULL) · <b style="color:var(--err)">rossa puntinata = nessun legame</b> · grigia sottile = legame nel WHERE. ⚙ = condizioni aggiuntive oltre all\'uguaglianza tra colonne. Passa il mouse su un riquadro o un collegamento per evidenziarlo.</div>';
  return legend + res.grafo.map(b => {
    const nr = rischiAttivi({rischi: res.rischi.filter(r => r.dove === b.titolo)}, qid).length;
    const foot = [b.filtri.length ? 'Filtri: ' + b.filtri.map(esc).join(' · ') + (b.nFiltri > b.filtri.length ? ' · …' : '') : '', b.group.length ? 'Raggruppa per: ' + b.group.map(esc).join(', ') : '', b.distinct ? 'DISTINCT' : '', 'Esce: ' + b.uscita.map(esc).join(', ') + (b.nUscita > b.uscita.length ? ' · …' : '')].filter(Boolean).join('<br>');
    return `<div class="gblock"><div class="bar" style="margin:0 0 6px;align-items:center"><b>${esc(b.titolo)}</b>${nr ? ` <span class="badge bd-w">⚠ ${nr} da controllare</span>` : ''}<span class="sp"></span><button type="button" class="sm" data-act="gz" data-d="-" title="Riduci">−</button><button type="button" class="sm" data-act="gz" data-d="+" title="Ingrandisci">+</button><button type="button" class="sm" data-act="gz" data-d="fit" title="Adatta alla larghezza">Adatta</button><button type="button" class="sm" data-act="gz" data-d="1" title="Dimensione reale">100%</button><button type="button" class="sm" data-act="gsvg" data-t="${esc(b.titolo)}" title="Scarica il diagramma in SVG">⬇ SVG</button></div><div style="overflow:auto">${intGraphSvg(b)}</div><div class="muted" style="font-size:12px;margin-top:6px">${foot}</div></div>`;
  }).join('');
}

/* ---- rischi sui dati ---- */
function intRischiHtml(res, qid){
  const att = res.rischi.filter(r => !isFalso(qid, r.key)), ign = res.rischi.filter(r => isFalso(qid, r.key));
  const li = (r, falso) => `<li class="int-r"><div><span class="badge ${INT_LV[r.lvl][1]}">${INT_LV[r.lvl][0]}</span> <b>${esc(r.titolo)}</b> <span class="badge">${INT_CAT[r.cat] || r.cat}</span> <span class="muted">· ${esc(r.dove)}</span></div><div>${esc(r.msg)}</div><div style="margin-top:4px">${falso ? `<button type="button" class="sm" data-act="falsoundo" data-key="${esc(r.key)}">Ripristina</button>` : `<button type="button" class="sm" data-act="falso" data-key="${esc(r.key)}" data-code="${esc(r.code)}" data-titolo="${esc(r.titolo)}" title="Questa segnalazione non è un problema: non verrà più contata per questa query">Falso allarme</button>`}</div></li>`;
  let h = att.length ? `<ul class="int-ul" style="list-style:none;margin-left:0">${att.map(r => li(r, false)).join('')}</ul>` : `<span class="muted">${res.rischi.length ? 'Tutte le segnalazioni sono state classificate come falso allarme.' : 'Nessun rischio rilevato dalle regole attuali. Non significa che la query sia corretta: i controlli lavorano solo sul testo.'}</span>`;
  if(ign.length) h += `<details data-int="fal" ${ui.intOpen.fal ? 'open' : ''} style="margin-top:10px"><summary style="cursor:pointer" class="muted">Segnalati come falso allarme (${ign.length})</summary><ul class="int-ul" style="list-style:none;margin-left:0">${ign.map(r => li(r, true)).join('')}</ul></details>`;
  return {html: h, att};
}

function intHtml(res, qid){
  const O = ui.intOpen;

  if(res.empty) return '<span class="muted">Scrivi il codice SQL per vedere l\'analisi.</span>';
  const rk = intRischiHtml(res, qid), nAlto = rk.att.filter(r => r.lvl === 'alto').length, nMed = rk.att.filter(r => r.lvl === 'medio').length;
  const head = `<div style="margin-bottom:10px">${intBadge(res.esito)} <b>${esc(res.kind)}</b> <span class="muted">· ${res.objects.length} oggetti · ${res.columns.length} colonne in uscita${res.params.length ? ' · parametri: ' + res.params.map(esc).join(', ') : ''}</span> ${nAlto ? `<span class="badge bd-e">${nAlto} ${nAlto === 1 ? 'rischio alto' : 'rischi alti'}</span>` : ''}${nMed ? `<span class="badge bd-w">${nMed} ${nMed === 1 ? 'medio' : 'medi'}</span>` : ''}</div>`;
  const avv = res.warnings.length
    ? `<ul class="int-ul" style="list-style:none;margin-left:0">${res.warnings.map(w => `<li>${INT_ICON[w.lvl] || ''} ${esc(w.msg)}</li>`).join('')}</ul>`
    : '<span class="muted">Nessun avviso: tutto il testo è stato riconosciuto.</span>';
  const nUn = res.objects.filter(o => !state.oggettiDb[o.nome]).length, kOn = !!state.settings.intChiavi;
  const ogg = res.objects.length
    ? `<table class="int-t"><thead><tr><th>Oggetto</th><th>Uso</th><th style="width:230px">Tipo (lo scegli tu)</th>${kOn ? '<th>Chiave unica (facoltativa)</th>' : ''}</tr></thead><tbody>${res.objects.map(o => `<tr><td><b>${esc(o.nome)}</b></td><td>${o.ruoli.map(r => `<span class="badge">${esc(r)}</span>`).join('')}</td><td>${intTipoSelect(o.nome)}</td>${kOn ? `<td>${intChiaveInput(o.nome)}</td>` : ''}</tr>`).join('')}</tbody></table>
       <div class="muted" style="margin-top:8px">${nUn ? nUn + ' da classificare: finché non li classifichi non compaiono nei campi Tabelle e Viste. ' : 'Tutti gli oggetti sono classificati. '}I campi Tabelle e Viste della scheda si aggiornano da soli (e al salvataggio vengono memorizzati); la classificazione vale per tutto il repository e si salva subito.${kOn ? '' : ' Le chiavi uniche si attivano (facoltativo) nella sezione intSQL.'}</div>`
    : '<span class="muted">Nessuna tabella o vista rilevata.</span>';
  const col = res.columns.length
    ? `<div style="overflow:auto"><table class="int-t"><thead><tr><th>#</th><th>Colonna</th><th>Tipo</th><th>Origine</th><th>Significato funzionale</th><th>Espressione</th></tr></thead><tbody>${res.columns.map((c, i) => `<tr><td class="muted">${i + 1}</td><td>${c.nome ? '<b>' + esc(c.nome) + '</b>' : '<span class="muted">(espressione)</span>'}${c.unione ? ' <span class="badge">unione</span>' : ''}</td><td>${esc(c.tipo)}</td><td>${intOrigin(c)}</td><td>${glCell(c)}</td><td class="muted" style="font-family:ui-monospace,Consolas,monospace;font-size:12px">${esc(c.expr || '')}</td></tr>`).join('')}</tbody></table></div>${glMissingHtml(res)}`
    : '<span class="muted">Nessuna colonna in uscita (istruzione senza SELECT finale).</span>';
  const log = res.logic.map(s => `<div style="margin-bottom:8px"><b>${esc(s.titolo)}</b><ol class="int-ul">${s.righe.map(r => `<li>${esc(r)}</li>`).join('')}</ol></div>`).join('') || '<span class="muted">—</span>';
  const S = [
    ['risc', 'Rischi e miglioramenti', () => rk.html, rk.att.length, nAlto ? 'bd-e' : nMed ? 'bd-w' : ''],
    ['graf', 'Diagramma dei join', () => intGraphHtml(res, qid), res.grafo.length, ''],
    ['ogg', 'Oggetti', () => ogg, res.objects.length, ''],
    ['col', 'Colonne', () => col, res.columns.length, ''],
    ['log', 'Logica', () => log, undefined, ''],
    ['avv', 'Avvisi', () => avv, res.warnings.length, '']];
  let cur = ui.intModalTab; if(!S.some(x => x[0] === cur)) cur = 'risc';
  const tabs = `<div class="bar" style="margin:0 0 12px">${S.map(([k, l, , n, x]) => `<button type="button" class="${k === cur ? 'pri' : ''}" data-act="inttab2" data-k="${k}">${l}${n !== undefined ? ` <span class="badge ${x}">${n}</span>` : ''}</button>`).join('')}</div>`;
  return head + tabs + S.find(x => x[0] === cur)[2]();
}
function intPanel(){
  return `<h3>Analisi intSQL <span class="badge">sola lettura</span></h3><div class="card"><div class="row" style="margin:0"><div id="intsum" class="intsum"></div><button type="button" class="pri" data-act="intopen" style="flex:0 0 auto">🔍 Apri analisi intSQL</button></div></div>`;
}
function intSummary(res, qid){
  if(res.empty) return '<span class="muted">Nessun codice SQL: scrivilo nell\'editor per avere l\'analisi.</span>';
  const att = rischiAttivi(res, qid), a = att.filter(r => r.lvl === 'alto').length, m = att.filter(r => r.lvl === 'medio').length;
  return `${intBadge(res.esito)} <b>${esc(res.kind)}</b> <span class="muted">· ${res.objects.length} oggetti · ${res.columns.length} colonne</span>${a ? ` <span class="badge bd-e">${a} ${a === 1 ? 'rischio alto' : 'rischi alti'}</span>` : ''}${m ? ` <span class="badge bd-w">${m} ${m === 1 ? 'medio' : 'medi'}</span>` : ''}${!att.length && !res.rischi.length ? ' <span class="badge bd-ok">nessun rischio rilevato</span>' : ''}`;
}
function openIntModal(){
  if(!ui.draft || !$('#imodal')) return;
  ui.intModal = true;
  $('#imodal').innerHTML = `<div class="modal-bg" onclick="if(event.target===this)closeIntModal()"><div class="modal" role="dialog" aria-modal="true" aria-label="Analisi intSQL"><div class="modal-h"><b>🔍 Analisi intSQL</b><span class="badge">sola lettura</span><span class="muted">${esc(ui.draft.q.titolo || 'Nuova query')}</span><span class="sp"></span><button type="button" data-act="intclose">✕ Chiudi (Esc)</button></div><div class="modal-b"><p class="muted" style="margin-top:0">Analizza il testo dell'editor in locale, senza modificare nulla: versioni e varianti restano intatte. I controlli sono indicativi (lavorano solo sul testo, senza conoscere i dati): ciò che non è un problema si può segnalare come falso allarme.</p><div id="intout"></div></div></div></div>`;
  document.body.style.overflow = 'hidden';
  updateInt();
}
function closeIntModal(){
  ui.intModal = false; const m = $('#imodal'); if(m) m.innerHTML = '';
  document.body.style.overflow = '';
}
function updateInt(){
  if(!ui.draft) return;
  const ta = $('#sql'), sql = ta ? ta.value : (ui.draft.sql || ''), res = analyzeCached(sql);
  const out = $('#intout'); if(out) out.innerHTML = intHtml(res, ui.draft.q.id);
  const sm = $('#intsum'); if(sm) sm.innerHTML = intSummary(res, ui.draft.q.id);
  const f = $('#qform'), D = intDerive(sql);
  if(f && D && f.elements.tabelle && f.elements.viste){ f.elements.tabelle.value = D.tabelle; f.elements.viste.value = D.viste; }
}
function intRefresh(){ if(ui.view === 'detail') updateInt(); else render(); }
function intSetTipo(nome, val){
  if(val) state.oggettiDb[nome] = val; else delete state.oggettiDb[nome];
  intSyncAll(); commit(); intRefresh();
}
function intSetChiave(nome, val){
  const cols = intSplit(val).map(x => x.toLowerCase());
  if(cols.length) state.chiaviDb[nome] = cols; else delete state.chiaviDb[nome];
  commit(); intRefresh();
}
function intFalso(key, code, titolo){
  const qid = ui.draft ? ui.draft.q.id : null; if(!qid || isFalso(qid, key)) return;
  state.falsiAllarmi.push({q: qid, key, code: code || key.split('|')[0], titolo: titolo || '', quando: Date.now()});
  commit(); intRefresh(); toast('Segnalato come falso allarme');
}
function intFalsoUndo(key, qid){
  qid = qid || (ui.draft ? ui.draft.q.id : null);
  state.falsiAllarmi = state.falsiAllarmi.filter(f => !(f.q === qid && f.key === key));
  commit(); intRefresh();
}
/* campi Tabelle/Viste: derivati dagli oggetti classificati. Restituisce {tabelle:[], viste:[], nUn} */
function intListe(res){
  const add = {tabella: [], vista: []}; let nUn = 0;
  res.objects.forEach(o => { const t = state.oggettiDb[o.nome]; if(t) add[t].push(o.nome); else nUn++; });
  return {tabelle: add.tabella, viste: add.vista, nUn};
}
function intDerive(sql){
  const res = analyzeCached(sql); if(!res.objects.length) return null;
  const L = intListe(res);
  if(L.nUn === res.objects.length) return null;   // nessun oggetto ancora classificato: i valori già presenti restano com'è
  return {tabelle: L.tabelle.join(', '), viste: L.viste.join(', '), nUn: L.nUn};
}
/* Tabelle/Viste di ogni query = oggetti rilevati nel SQL corrente e classificati. Si aggiorna da solo; restituisce quante query sono cambiate */
function intSyncAll(){
  let ch = 0;
  state.query.forEach(q => {
    const r = q.revisioni.find(x => x.n === maxRev(q)); if(!r) return;
    const D = intDerive(r.sql);
    if(!D || D.nUn) return;                 // classificazione incompleta o SQL non analizzabile: non tocca i campi
    if(D.tabelle !== (q.tabelle || '') || D.viste !== (q.viste || '')){ q.tabelle = D.tabelle; q.viste = D.viste; ch++; }
  });
  return ch;
}
document.addEventListener('toggle', e => { const k = e.target && e.target.dataset && e.target.dataset.int; if(k) ui.intOpen[k] = e.target.open; }, true);

/* ---- vista intSQL: copertura, rischi e catalogo oggetti su tutto il repository ---- */
function viewIntPano(){
  const rows = state.query.map(q => { const r = q.revisioni.find(x => x.n === maxRev(q)); const res = analyzeCached(r ? r.sql : ''); return {q, res, att: rischiAttivi(res, q.id)}; });
  const ord = {'non analizzata': 0, incertezze: 1, vuota: 2, completa: 3};
  rows.sort((a, b) => (ord[a.res.esito] - ord[b.res.esito]) || a.q.titolo.toLowerCase().localeCompare(b.q.titolo.toLowerCase()));
  const cnt = e => rows.filter(r => r.res.esito === e).length;
  const cat = new Map();
  rows.forEach(({q, res}) => res.objects.forEach(o => { const c = cat.get(o.nome) || {nome: o.nome, qs: []}; if(!c.qs.includes(q)) c.qs.push(q); cat.set(o.nome, c); }));
  const objs = [...cat.values()].sort((a, b) => a.nome.localeCompare(b.nome));
  const nUn = objs.filter(o => !state.oggettiDb[o.nome]).length, kOn = !!state.settings.intChiavi;
  const tot = {alto: 0, medio: 0, info: 0}; rows.forEach(r => r.att.forEach(x => tot[x.lvl]++));
  const regole = new Map();
  rows.forEach(({q, res}) => res.rischi.forEach(r => { const g = regole.get(r.code) || {code: r.code, titolo: r.titolo, lvl: r.lvl, att: 0, fal: 0}; if(isFalso(q.id, r.key)) g.fal++; else g.att++; regole.set(r.code, g); }));
  state.falsiAllarmi.forEach(f => { if(!regole.has(f.code)) regole.set(f.code, {code: f.code, titolo: f.titolo || f.code, lvl: 'info', att: 0, fal: 0}); });
  const orfani = state.falsiAllarmi.filter(f => !rows.some(r => r.q.id === f.q)).length;
  const listaRegole = [...regole.values()].sort((a, b) => (b.fal - a.fal) || (b.att - a.att));
  const falsiTot = state.falsiAllarmi.length;
  return `<h2>intSQL · copertura, rischi e oggetti</h2>
  <p class="muted">Analisi eseguita in locale sulla versione corrente di ogni query. Serve a capire quanto il testo viene compreso, a vedere i rischi sui dati e a classificare una volta sola le tabelle e le viste.</p>
  <div class="card"><b>${rows.length}</b> query analizzate · <span class="badge bd-ok">${cnt('completa')} complete</span> <span class="badge bd-w">${cnt('incertezze')} con incertezze</span> <span class="badge bd-e">${cnt('non analizzata')} non analizzate</span> <span class="badge">${cnt('vuota')} vuote</span><br>
  <span style="display:inline-block;margin-top:6px">Rischi attivi: <span class="badge bd-e">${tot.alto} ${tot.alto === 1 ? 'alto' : 'alti'}</span> <span class="badge bd-w">${tot.medio} ${tot.medio === 1 ? 'medio' : 'medi'}</span> <span class="badge">${tot.info} info</span> · falsi allarmi segnalati: <b>${falsiTot}</b></span></div>
  <div class="card"><label class="chk"><input type="checkbox" data-intopt="chiavi" ${kOn ? 'checked' : ''}> <b>Usa le chiavi uniche dichiarate</b> (facoltativo)</label>
  <div class="muted" style="margin-top:4px">Se attivo, nel catalogo qui sotto puoi indicare per ogni tabella le colonne che la identificano in modo unico. intSQL le usa per capire se un join può duplicare le righe (e gonfiare i totali). Se lasci spento, i controlli sulla cardinalità restano generici.</div></div>
  <h3>Copertura e rischi per query</h3>
  <table><thead><tr><th>Query</th><th>DBMS</th><th>Esito</th><th>Rischi</th><th>Note di analisi</th><th></th></tr></thead><tbody>
  ${rows.map(({q, res, att}) => { const a = att.filter(x => x.lvl === 'alto').length, m = att.filter(x => x.lvl === 'medio').length, i = att.length - a - m;
    return `<tr><td><b>${esc(q.titolo)}</b>${q.baseId ? ' <span class="badge var">variante</span>' : ''}</td><td>${esc(nm('dbms', q.dbmsId))}</td><td>${intBadge(res.esito)}</td>
    <td>${a ? `<span class="badge bd-e">${a} ${a === 1 ? 'alto' : 'alti'}</span>` : ''}${m ? `<span class="badge bd-w">${m} ${m === 1 ? 'medio' : 'medi'}</span>` : ''}${i ? `<span class="badge">${i} info</span>` : ''}${att.length ? '' : '<span class="muted">—</span>'}</td>
    <td class="muted">${res.warnings.filter(w => w.lvl !== 'info').slice(0, 3).map(w => esc(w.msg)).join('<br>') || '—'}</td>
    <td><button class="sm" data-act="openq" data-id="${q.id}">Apri</button></td></tr>`; }).join('') || '<tr><td colspan="6" class="muted">Nessuna query nel repository.</td></tr>'}
  </tbody></table>
  <h3>Regole: segnalazioni e falsi allarmi <span class="badge">${listaRegole.length}</span></h3>
  <p class="muted" style="margin-top:0">Serve a mettere a punto le regole: se una regola ha molti falsi allarmi va resa più prudente. Qui si vedono solo codici e conteggi, mai il testo delle query.</p>
  <table><thead><tr><th>Regola</th><th>Codice</th><th>Segnalazioni attive</th><th>Falsi allarmi</th></tr></thead><tbody>
  ${listaRegole.map(g => `<tr><td>${esc(g.titolo)}</td><td class="muted">${esc(g.code)}</td><td>${g.att}</td><td>${g.fal ? `<span class="badge bd-w">${g.fal}</span>` : '0'}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Nessuna segnalazione.</td></tr>'}
  </tbody></table>
  ${falsiTot ? `<div class="bar" style="margin-top:8px"><button class="sm" data-act="falsoclear" title="Rimuove tutte le classificazioni come falso allarme">Ripristina tutti i falsi allarmi (${falsiTot})</button>${orfani ? `<span class="muted" style="align-self:center">${orfani} riferiti a query non più presenti</span>` : ''}</div>` : ''}
  <h3>Oggetti rilevati nel repository <span class="badge">${objs.length}</span></h3>
  <p class="muted" style="margin-top:0">${nUn} da classificare. La scelta Tabella / Vista vale per tutte le query che usano quell'oggetto. I campi Tabelle e Viste delle query si aggiornano da soli (solo per le query con tutti gli oggetti classificati).</p>
  <table><thead><tr><th>Oggetto</th><th style="width:230px">Tipo</th>${kOn ? '<th>Chiave unica (facoltativa)</th>' : ''}<th>Query che lo usano</th></tr></thead><tbody>
  ${objs.map(o => `<tr><td><b>${esc(o.nome)}</b></td><td>${intTipoSelect(o.nome)}</td>${kOn ? `<td>${intChiaveInput(o.nome)}</td>` : ''}<td>${o.qs.slice(0, 6).map(q => `<span class="badge" data-act="openq" data-id="${q.id}" style="cursor:pointer" title="Apri query">${esc(q.titolo)}</span>`).join('')}${o.qs.length > 6 ? ` <span class="muted">+${o.qs.length - 6}</span>` : ''}</td></tr>`).join('') || `<tr><td colspan="${kOn ? 4 : 3}" class="muted">Nessun oggetto rilevato.</td></tr>`}
  </tbody></table>`;
}
