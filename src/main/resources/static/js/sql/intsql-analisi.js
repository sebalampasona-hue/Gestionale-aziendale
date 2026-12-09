'use strict';
/* ===== intSQL: analisi statica del testo SQL (PostgreSQL / Oracle) =====
   Nessuna dipendenza. Parser tollerante: ciò che non riconosce viene segnalato negli avvisi,
   non produce risultati inventati. Non modifica mai alcun dato: restituisce solo un'analisi. */
const intSQL = (() => {
'use strict';
const VERSION = '1.2';

/* ---------- insiemi di parole ---------- */
const S = s => new Set(s.split(/\s+/));
const SKIP = S('CASE WHEN THEN ELSE END AND OR NOT IN IS NULL LIKE ILIKE BETWEEN EXISTS DISTINCT AS ASC DESC NULLS OVER PARTITION BY ORDER ROWS RANGE GROUPS UNBOUNDED PRECEDING FOLLOWING CURRENT FILTER WITHIN GROUP TRUE FALSE ALL ANY SOME INTERVAL ESCAPE COLLATE SIMILAR TO ON SELECT FROM WHERE HAVING USING ARRAY CURRENT_DATE CURRENT_TIMESTAMP CURRENT_TIME LOCALTIMESTAMP LOCALTIME SYSDATE SYSTIMESTAMP ROWNUM ROWID LEVEL CURRENT_USER SESSION_USER USER LATERAL OUTER INNER CROSS JOIN NATURAL UNION INTERSECT EXCEPT MINUS DEFAULT LIMIT OFFSET FETCH PRIOR NOCYCLE START WITH CONNECT EXCLUDE');
const AGG = S('COUNT SUM AVG MIN MAX STRING_AGG LISTAGG ARRAY_AGG GROUP_CONCAT MEDIAN STDDEV STDDEV_POP STDDEV_SAMP VARIANCE VAR_POP VAR_SAMP JSON_AGG JSONB_AGG BOOL_AND BOOL_OR EVERY XMLAGG COLLECT CORR COVAR_POP COVAR_SAMP PERCENTILE_CONT PERCENTILE_DISC MODE JSON_OBJECTAGG JSON_ARRAYAGG');
const DATEPARTS = S('YEAR MONTH DAY HOUR MINUTE SECOND EPOCH QUARTER WEEK DOW DOY DECADE CENTURY MILLISECONDS MICROSECONDS TIMEZONE');
const ALIAS_STOP = S('JOIN INNER LEFT RIGHT FULL CROSS NATURAL ON USING WHERE GROUP ORDER HAVING LIMIT OFFSET FETCH UNION INTERSECT EXCEPT MINUS WINDOW FOR OUTER LATERAL TABLESAMPLE PIVOT UNPIVOT SET VALUES RETURNING CONNECT START QUALIFY WITH WHEN');
const END_RESERVED = S('END NULL TRUE FALSE UNKNOWN DEFAULT CURRENT_DATE CURRENT_TIMESTAMP SYSDATE SYSTIMESTAMP ROWNUM ROWID LEVEL USER');
const OPKW = S('IS NOT AND OR IN LIKE ILIKE BETWEEN THEN ELSE WHEN CASE DISTINCT ALL ANY SOME EXISTS ON BY INTERVAL AS NULLS TO ESCAPE SIMILAR AT ZONE');
const JOINKW = S('JOIN INNER LEFT RIGHT FULL CROSS NATURAL');

/* ---------- tokenizer ---------- */
const R_NUM = /(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
const R_ID = /[A-Za-z_À-￿][\w$#À-￿]*/y;
const R_DOLLAR = /\$([A-Za-z_]\w*)?\$/y;
const R_PARAM = /(?::[A-Za-z_]\w*|:\d+|\$\d+|&&?[A-Za-z_]\w*|[$#]\{[^}]*\})/y;
const OPS3 = ['->>', '#>>', '!~*'];
const OPS2 = ['::', '||', '<=', '>=', '<>', '!=', '=>', ':=', '->', '#>', '@>', '<@', '~*', '!~', '**', '<<', '>>', '=~', '&&'];

function tokenize(s, warn){
  const T = [], n = s.length; let i = 0;
  const add = (t, v, st) => T.push({t, v, u: t === 'id' ? v.toUpperCase() : '', s: st, e: i});
  const ex = re => { re.lastIndex = i; return re.exec(s); };
  const scanQ = (j, esc) => {
    while(j < n){
      const ch = s[j];
      if(esc && ch === '\\'){ j += 2; continue; }
      if(ch === "'"){ if(s[j + 1] === "'"){ j += 2; continue; } return j + 1; }
      j++;
    }
    warn('stringa-aperta', 'Stringa non chiusa', 'grave'); return n;
  };
  while(i < n){
    const c = s[i], d = s[i + 1], st = i;
    if(/\s/.test(c)){ i++; continue; }
    if(c === '-' && d === '-'){ while(i < n && s[i] !== '\n') i++; continue; }
    if(c === '/' && d === '*'){
      const e = s.indexOf('*/', i + 2);
      if(e < 0){ warn('commento-aperto', 'Commento /* non chiuso', 'grave'); i = n; } else i = e + 2;
      continue;
    }
    if((c === 'q' || c === 'Q') && d === "'" && i + 2 < n && !/\s/.test(s[i + 2])){
      const dl = s[i + 2], cl = {'[': ']', '{': '}', '(': ')', '<': '>'}[dl] || dl, e = s.indexOf(cl + "'", i + 3);
      if(e >= 0){ i = e + 2; add('str', s.slice(st, i), st); continue; }
    }
    if(/[eEnNbBxXuU]/.test(c) && d === "'"){ i = scanQ(i + 2, c === 'e' || c === 'E'); add('str', s.slice(st, i), st); continue; }
    if(c === "'"){ i = scanQ(i + 1, false); add('str', s.slice(st, i), st); continue; }
    if(c === '$'){
      const mm = ex(R_DOLLAR);
      if(mm){
        const tag = mm[0], e = s.indexOf(tag, i + tag.length);
        if(e < 0){ warn('stringa-aperta', 'Blocco $$ non chiuso', 'grave'); i = n; } else i = e + tag.length;
        add('str', s.slice(st, i), st); continue;
      }
    }
    if(c === '"'){
      let j = i + 1;
      while(j < n){ if(s[j] === '"'){ if(s[j + 1] === '"'){ j += 2; continue; } break; } j++; }
      const v = s.slice(i + 1, j).replace(/""/g, '"'); i = j + 1; add('qid', v, st); continue;
    }
    if(c === '?'){ i++; add('param', '?', st); continue; }
    if((c === ':' && d !== ':' && d !== '=') || c === '$' || c === '&' || c === '#'){
      const mm = ex(R_PARAM);
      if(mm){ i += mm[0].length; add('param', mm[0], st); continue; }
    }
    if(/\d/.test(c) || (c === '.' && /\d/.test(d || ''))){
      const mm = ex(R_NUM);
      if(mm){ i += mm[0].length; add('num', mm[0], st); continue; }
    }
    if(/[A-Za-z_À-￿]/.test(c)){
      const mm = ex(R_ID);
      if(mm){ i += mm[0].length; add('id', mm[0], st); continue; }
    }
    const t3 = s.substr(i, 3), t2 = s.substr(i, 2);
    if(OPS3.includes(t3)){ i += 3; add('op', t3, st); continue; }
    if(OPS2.includes(t2)){ i += 2; add('op', t2, st); continue; }
    i++;
    add('()),;.'.includes(c) ? 'p' : 'op', c, st);
  }
  return T;
}

function pairParens(T, warn){
  const P = new Array(T.length), st = [];
  T.forEach((t, i) => {
    if(t.t !== 'p') return;
    if(t.v === '(') st.push(i);
    else if(t.v === ')'){
      if(st.length){ const o = st.pop(); P[o] = i; P[i] = o; }
      else warn('parentesi', 'Parentesi chiusa senza apertura', 'grave');
    }
  });
  if(st.length) warn('parentesi', 'Parentesi aperta senza chiusura (' + st.length + ')', 'grave');
  return P;
}

/* ---------- analisi ---------- */
function analyze(sqlIn, opts){
  const sql = String(sqlIn == null ? '' : sqlIn);
  const W = [];
  const warn = (code, msg, lvl) => { if(!W.some(w => w.code === code && w.msg === msg)) W.push({code, msg, lvl: lvl || 'parz'}); };
  const T = tokenize(sql, warn), P = pairParens(T, warn);
  const res = {warnings: W, statements: [], objects: [], columns: [], logic: [], params: [], grafo: [], rischi: [], kind: '', empty: false, esito: ''};
  if(!T.length){ res.empty = true; res.esito = 'vuota'; return res; }

  const kw = i => (T[i] && T[i].t === 'id') ? T[i].u : '';
  const isP = (i, v) => !!T[i] && T[i].t === 'p' && T[i].v === v;
  const isOp = (i, v) => !!T[i] && T[i].t === 'op' && T[i].v === v;
  const isId = i => !!T[i] && (T[i].t === 'id' || T[i].t === 'qid');
  const nameOf = i => T[i].v.toLowerCase();
  const txt = (a, b) => b > a ? sql.slice(T[a].s, T[b - 1].e).replace(/\s+/g, ' ').trim() : '';
  const short = (s, n) => { n = n || 110; return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const endOf = (i, hi) => (P[i] != null && P[i] < hi) ? P[i] : hi - 1;
  const isQueryStart = i => kw(i) === 'SELECT' || kw(i) === 'WITH' || (isP(i, '(') && isQueryStart(i + 1));
  const cteStack = [];   // Map nome -> definizione
  const findCte = name => { for(let k = cteStack.length - 1; k >= 0; k--) if(cteStack[k].has(name)) return cteStack[k].get(name); return null; };

  const splitComma = (a, b) => {
    const out = []; let st = a;
    for(let i = a; i < b; i++){
      if(isP(i, '(')){ i = endOf(i, b); continue; }
      if(isP(i, ',')){ out.push([st, i]); st = i + 1; }
    }
    out.push([st, b]);
    return out.filter(([x, y]) => y > x);
  };
  const splitAnd = (a, b) => {
    const out = []; let st = a, between = false;
    for(let i = a; i < b; i++){
      if(isP(i, '(')){ i = endOf(i, b); continue; }
      const k = kw(i);
      if(k === 'BETWEEN') between = true;
      else if(k === 'AND'){ if(between) between = false; else { out.push([st, i]); st = i + 1; } }
    }
    out.push([st, b]);
    return out.filter(([x, y]) => y > x);
  };
  const identList = (a, b) => splitComma(a, b).map(([x, y]) => y - x === 1 && isId(x) ? nameOf(x) : txt(x, y).toLowerCase());
  const chainAt = (i, b) => {
    if(!isId(i)) return null;
    const parts = [nameOf(i)]; let j = i + 1;
    while(j + 1 < b && isP(j, '.')){
      if(isId(j + 1)){ parts.push(nameOf(j + 1)); j += 2; }
      else if(T[j + 1].t === 'op' && T[j + 1].v === '*'){ parts.push('*'); j += 2; break; }
      else break;
    }
    return {parts, end: j};
  };
  const skipByContext = i => {
    const k = kw(i), p = kw(i - 1);
    if(k === 'ROW' && p === 'CURRENT') return true;
    if((k === 'FIRST' || k === 'LAST') && (p === 'NULLS' || p === 'FETCH' || p === 'KEEP')) return true;
    if(k === 'NEXT' && p === 'FETCH') return true;
    if(k === 'TIME' && p === 'AT') return true;
    if(k === 'ZONE' && p === 'TIME') return true;
    if((k === 'ROWS' || k === 'ROW') && (p === 'FIRST' || p === 'NEXT' || p.length === 0 && T[i - 1] && T[i - 1].t === 'num')) return true;
    if(k === 'ONLY' && (p === 'ROWS' || p === 'ROW')) return true;
    if((k === 'IGNORE' || k === 'RESPECT') && kw(i + 1) === 'NULLS') return true;
    if(k === 'NULLS' ) return true;
    if(k === 'DATE' || k === 'TIMESTAMP' || k === 'TIME') return T[i + 1] && T[i + 1].t === 'str';
    if(DATEPARTS.has(k) && (kw(i + 1) === 'FROM' || (T[i - 1] && T[i - 1].t === 'str'))) return true;
    return false;
  };

  /* ---- scansione di un'espressione: riferimenti a colonne, funzioni, sottoquery ---- */
  function scanExpr(lo, hi, node, ctx){
    const out = {refs: [], funcs: [], hasCase: false, subs: 0, oracleOuter: false};
    for(let i = lo; i < hi; i++){
      const t = T[i];
      if(isP(i, '(')){
        if(isQueryStart(i + 1)){
          const close = endOf(i, hi);
          const pk = kw(i - 1); let kind = 'scalare';
          if(pk === 'EXISTS') kind = kw(i - 2) === 'NOT' ? 'not exists' : 'exists';
          else if(pk === 'IN') kind = kw(i - 2) === 'NOT' ? 'not in' : 'in';
          else if(pk === 'ANY' || pk === 'SOME' || pk === 'ALL') kind = 'any';
          const qe = parseQueryExpr(i + 1, close);
          if(node) node.subs.push({ctx, kind, qe, text: short(txt(i, close + 1), 80)});
          out.subs++; i = close; continue;
        }
        if(T[i + 1] && T[i + 1].v === '+' && isP(i + 2, ')')){ out.oracleOuter = true; i += 2; continue; }
        continue;
      }
      if(t.t === 'id' && t.u === 'CASE') out.hasCase = true;
      if(t.t !== 'id' && t.t !== 'qid') continue;
      if(isOp(i - 1, '::')){ const c = chainAt(i, hi); if(c) i = c.end - 1; continue; }
      if(kw(i - 1) === 'AS' || kw(i - 1) === 'COLLATE'){ const c = chainAt(i, hi); if(c) i = c.end - 1; continue; }
      const c = chainAt(i, hi); if(!c) continue;
      const nextOpen = isP(c.end, '(');
      if(t.t === 'id' && !nextOpen && (c.parts.length === 1) && (SKIP.has(t.u) || skipByContext(i))){ i = c.end - 1; continue; }
      if(nextOpen && c.parts.length === 1 && t.t === 'id' && SKIP.has(t.u) && t.u !== 'LEFT' && t.u !== 'RIGHT'){ continue; }
      if(nextOpen){
        const open = c.end, close = endOf(open, hi); let j = close + 1, over = false;
        for(let g = 0; g < 4; g++){
          const k = kw(j);
          if((k === 'FILTER' || k === 'WITHIN') && (isP(j + 1, '(') || kw(j + 1) === 'GROUP')){
            j = k === 'WITHIN' ? (isP(j + 2, '(') ? endOf(j + 2, hi) + 1 : j + 2) : endOf(j + 1, hi) + 1; continue;
          }
          if(k === 'IGNORE' || k === 'RESPECT'){ j += 2; continue; }
          if(k === 'OVER') over = true;
          break;
        }
        out.funcs.push({name: c.parts[c.parts.length - 1].toUpperCase(), over});
        i = c.end - 1; continue;
      }
      const last = c.parts[c.parts.length - 1];
      out.refs.push({q: c.parts.length > 1 ? c.parts.slice(0, -1).join('.') : null, col: last, star: last === '*', at: i});
      i = c.end - 1;
    }
    return out;
  }

  /* ---- condizioni (ON / WHERE) ---- */
  function parseCond(a, b, node, ctx){
    const parts = splitAnd(a, b), pairs = [], list = []; let complex = 0, oracleOuter = false;
    parts.forEach(([x, y]) => {
      const sc = scanExpr(x, y, node, ctx);
      if(sc.oracleOuter) oracleOuter = true;
      const c1 = chainAt(x, y);
      let isPair = false;
      if(c1 && isOp(c1.end, '=')){
        let k = c1.end + 1; const c2 = chainAt(k, y);
        if(c2){
          let e = c2.end; if(isP(e, '(') && T[e + 1] && T[e + 1].v === '+' && isP(e + 2, ')')) e += 3;
          if(e >= y){
            const mk = c => ({q: c.parts.length > 1 ? c.parts.slice(0, -1).join('.') : null, col: c.parts[c.parts.length - 1]});
            pairs.push({l: mk(c1), r: mk(c2), text: txt(x, y)}); isPair = true;
          }
        }
      }
      if(!isPair) complex++;
      list.push({text: txt(x, y), pair: isPair, refs: sc.refs, funcs: sc.funcs, lo: x, hi: y});
    });
    return {text: txt(a, b), list, pairs, complex, oracleOuter};
  }

  /* ---- FROM ---- */
  function parseAlias(j, b){
    let had = false; if(kw(j) === 'AS'){ had = true; j++; }
    let alias = null, cols = null; const t = T[j];
    if(j < b && t && (t.t === 'qid' || (t.t === 'id' && (had || !ALIAS_STOP.has(t.u))))){
      alias = nameOf(j); j++;
      if(isP(j, '(') && j < b){ cols = identList(j + 1, endOf(j, b)); j = endOf(j, b) + 1; }
    }
    return {alias, cols, next: j};
  }
  function parseSource(i, b, node){
    let lateral = false;
    if(kw(i) === 'LATERAL'){ lateral = true; i++; }
    if(kw(i) === 'ONLY') i++;
    if(isP(i, '(')){
      const close = endOf(i, b);
      if(isQueryStart(i + 1)){
        const qe = parseQueryExpr(i + 1, close), al = parseAlias(close + 1, b);
        return {src: {kind: 'subquery', alias: al.alias, key: al.alias || '', qe, lateral, cols: al.cols}, next: al.next};
      }
      const inner = parseFrom(i + 1, close, node);
      const al = parseAlias(close + 1, b);
      return {group: inner, next: al.next};
    }
    if(isId(i)){
      const c = chainAt(i, b); let end = c.end; let name = c.parts.join('.');
      if(isOp(end, '@') && isId(end + 1)){ name += '@' + nameOf(end + 1); end += 2; }
      if(isP(end, '(')){
        const close = endOf(end, b), al = parseAlias(close + 1, b);
        return {src: {kind: 'func', name: c.parts.join('.'), alias: al.alias, key: al.alias || c.parts[c.parts.length - 1], cols: al.cols}, next: al.next};
      }
      if((kw(end) === 'PARTITION' || kw(end) === 'SAMPLE') && isP(end + 1, '(')) end = endOf(end + 1, b) + 1;
      const al = parseAlias(end, b);
      const last = c.parts[c.parts.length - 1];
      const cte = c.parts.length === 1 ? findCte(c.parts[0]) : null;
      if(cte) return {src: {kind: 'cte', name: c.parts[0], alias: al.alias, key: al.alias || c.parts[0], cteRef: cte, cols: al.cols}, next: al.next};
      return {src: {kind: 'table', name, alias: al.alias, key: al.alias || last, cols: al.cols}, next: al.next};
    }
    warn('non-riconosciuto', 'Elemento non riconosciuto in FROM: "' + txt(i, Math.min(b, i + 3)) + '"', 'grave');
    return null;
  }
  const isJoinStart = j => JOINKW.has(kw(j)) && !isP(j + 1, '(');
  function parseFrom(a, b, node){
    const out = []; let i = a, first = true;
    while(i < b){
      let jt = null;
      if(!first){
        if(isP(i, ',')){ jt = ','; i++; }
        else if(isJoinStart(i)){
          const st = i; let t = '';
          if(kw(i) === 'NATURAL'){ t = 'NATURAL '; i++; }
          const k = kw(i);
          if(['INNER', 'LEFT', 'RIGHT', 'FULL', 'CROSS'].includes(k)){ t += k; i++; if(kw(i) === 'OUTER') i++; } else t += 'INNER';
          if(kw(i) === 'JOIN') i++;
          else { warn('non-riconosciuto', 'Costrutto JOIN non gestito: "' + txt(st, Math.min(b, st + 3)) + '"', 'grave'); break; }
          jt = t;
        } else { warn('non-riconosciuto', 'Elemento non riconosciuto in FROM: "' + txt(i, Math.min(b, i + 3)) + '"', 'grave'); break; }
      }
      const r = parseSource(i, b, node); if(!r) break;
      i = r.next;
      const srcs = r.group || [r.src]; if(!srcs.length){ first = false; continue; }
      srcs[0].joinType = jt;
      if(!first && jt !== ','){
        if(kw(i) === 'ON'){
          let j = i + 1;
          while(j < b){
            if(isP(j, '(')){ j = endOf(j, b) + 1; continue; }
            if(isJoinStart(j) || isP(j, ',')) break;
            j++;
          }
          srcs[0].on = parseCond(i + 1, j, node, 'on'); i = j;
        } else if(kw(i) === 'USING' && isP(i + 1, '(')){
          const cl = endOf(i + 1, b); srcs[0].using = identList(i + 2, cl); i = cl + 1;
        }
      }
      out.push(...srcs); first = false;
    }
    return out;
  }

  /* ---- SELECT ---- */
  function implicitAlias(a, b){
    const last = T[b - 1], prev = T[b - 2];
    if(!last || !prev || b - a < 2) return false;
    if(!(last.t === 'id' || last.t === 'qid')) return false;
    if(last.t === 'id' && END_RESERVED.has(last.u)) return false;
    if(prev.t === 'op' || (prev.t === 'p' && prev.v !== ')')) return false;
    if(prev.t === 'id' && OPKW.has(prev.u)) return false;
    if(prev.t === 'str' && last.t === 'id' && DATEPARTS.has(last.u)) return false;
    return true;
  }
  function parseSelect(lo, hi){
    const node = {type: 'select', lo, hi, items: [], sources: [], where: null, group: [], having: null, order: [], limit: '', subs: [], flags: {}, implicit: []};
    if(kw(lo) !== 'SELECT'){
      warn('non-select', 'Istruzione non riconosciuta: "' + txt(lo, Math.min(hi, lo + 4)) + '…"', 'grave');
      node.unknown = true; return node;
    }
    const marks = [], seen = {};
    for(let i = lo + 1; i < hi; i++){
      if(isP(i, '(')){ if(P[i] == null) break; i = endOf(i, hi); continue; }
      const k = kw(i); if(!k) continue; let name = null, skip = 1;
      if(k === 'FROM' && !(kw(i - 1) === 'DISTINCT' && i - 1 > lo)) name = 'from';
      else if(k === 'WHERE') name = 'where';
      else if(k === 'GROUP' && kw(i + 1) === 'BY'){ name = 'group'; skip = 2; }
      else if(k === 'HAVING') name = 'having';
      else if(k === 'ORDER' && kw(i + 1) === 'BY'){ name = 'order'; skip = 2; }
      else if(k === 'LIMIT') name = 'limit';
      else if(k === 'OFFSET') name = 'offset';
      else if(k === 'FETCH' && ['FIRST', 'NEXT'].includes(kw(i + 1))) name = 'fetch';
      else if(k === 'CONNECT' && kw(i + 1) === 'BY'){ name = 'connect'; skip = 2; }
      else if(k === 'START' && kw(i + 1) === 'WITH'){ name = 'start'; skip = 2; }
      else if(k === 'WINDOW') name = 'window';
      else if(k === 'FOR' && ['UPDATE', 'SHARE', 'NO'].includes(kw(i + 1))) name = 'for';
      else if(k === 'INTO') name = 'into';
      else if(k === 'QUALIFY') name = 'qualify';
      if(name && !seen[name]){ seen[name] = 1; marks.push({name, at: i, from: i + skip}); }
    }
    const cl = {};
    marks.forEach((m, x) => { cl[m.name] = [m.from, x + 1 < marks.length ? marks[x + 1].at : hi]; });
    // modificatori dopo SELECT
    let s0 = lo + 1;
    if(kw(s0) === 'DISTINCT'){
      node.flags.distinct = true; s0++;
      if(kw(s0) === 'ON' && isP(s0 + 1, '(')) s0 = endOf(s0 + 1, hi) + 1;
    } else if(kw(s0) === 'ALL') s0++;
    if(kw(s0) === 'TOP'){ s0 += 2; if(kw(s0) === 'PERCENT') s0++; }
    const selEnd = marks.length ? marks[0].at : hi;
    splitComma(s0, selEnd).forEach(([a, b]) => {
      const it = {lo: a, text: short(txt(a, b), 160)}; let ex = b; it.alias = null;
      if(b - a >= 2 && kw(b - 2) === 'AS' && isId(b - 1)){ it.alias = nameOf(b - 1); ex = b - 2; }
      else if(implicitAlias(a, b)){ it.alias = nameOf(b - 1); ex = b - 1; }
      it.exprLo = a; it.exprHi = ex; it.exprText = short(txt(a, ex), 140);
      if(ex - a === 1 && isOp(a, '*')){ it.star = true; it.starQ = null; }
      else if(ex - a === 3 && isId(a) && isP(a + 1, '.') && isOp(a + 2, '*')){ it.star = true; it.starQ = nameOf(a); }
      it.scan = it.star ? {refs: [], funcs: [], hasCase: false, subs: 0} : scanExpr(a, ex, node, 'select');
      const c = chainAt(a, ex);
      it.plain = !!c && (c.end === ex || (isOp(c.end, '::')));
      it.plainRef = it.plain && it.scan.refs.length === 1 ? it.scan.refs[0] : null;
      it.nome = it.alias || (it.plainRef && !it.plainRef.star ? it.plainRef.col : null);
      node.items.push(it);
    });
    if(cl.from) node.sources = parseFrom(cl.from[0], cl.from[1], node);
    if(cl.where){
      node.whereFrom = cl.where[0];
      node.where = parseCond(cl.where[0], cl.where[1], node, 'where');
      node.where.pairs.forEach(p => { if(p.l.q && p.r.q && p.l.q !== p.r.q) node.implicit.push(p); });
      if(node.where.oracleOuter) warn('oracle-outer', 'Join Oracle con (+): riconosciuto come join esterno', 'info');
    }
    if(cl.group) node.group = splitComma(cl.group[0], cl.group[1]).map(([a, b]) => { scanExpr(a, b, node, 'group'); return short(txt(a, b), 80); });
    if(cl.having) node.having = parseCond(cl.having[0], cl.having[1], node, 'having');
    if(cl.order) node.order = splitComma(cl.order[0], cl.order[1]).map(([a, b]) => { scanExpr(a, b, node, 'order'); return short(txt(a, b), 80); });
    if(cl.limit) node.limit = txt(cl.limit[0], cl.limit[1]);
    if(cl.fetch) node.limit = txt(cl.fetch[0] - 1, cl.fetch[1]);
    if(cl.connect || cl.start){ node.flags.connectBy = true; warn('gerarchica', 'Query gerarchica (CONNECT BY): la gerarchia non è modellata', 'parz'); }
    if(cl.qualify || cl.window) warn('clausola', 'Clausola ' + (cl.qualify ? 'QUALIFY' : 'WINDOW') + ' non analizzata', 'parz');
    if(cl.into) warn('into', 'SELECT … INTO: assegnazione non analizzata', 'parz');
    return node;
  }

  /* ---- espressioni di query (UNION ecc.) e WITH ---- */
  function parseQueryExpr(lo, hi){
    while(isP(lo, '(') && P[lo] === hi - 1){ lo++; hi--; }
    if(kw(lo) === 'WITH') return parseWith(lo, hi);
    const parts = [], ops = []; let st = lo;
    for(let i = lo; i < hi; i++){
      if(isP(i, '(')){ if(P[i] == null) break; i = endOf(i, hi); continue; }
      const k = kw(i);
      if(k === 'UNION' || k === 'INTERSECT' || k === 'EXCEPT' || k === 'MINUS'){
        let op = k, j = i + 1;
        if(kw(j) === 'ALL'){ op += ' ALL'; j++; } else if(kw(j) === 'DISTINCT') j++;
        parts.push([st, i]); ops.push(op); st = j; i = j - 1;
      }
    }
    parts.push([st, hi]);
    if(parts.length === 1) return parseSelect(lo, hi);
    return {type: 'setop', ops, parts: parts.map(([a, b]) => parseQueryExpr(a, b)), lo, hi};
  }
  function parseWith(lo, hi){
    let i = lo + 1; if(kw(i) === 'RECURSIVE') i++;
    const ctes = [], scope = new Map(); cteStack.push(scope);
    while(i < hi){
      if(!isId(i)){ warn('non-riconosciuto', 'Definizione CTE non riconosciuta', 'grave'); break; }
      const name = nameOf(i); i++; let cols = null;
      if(isP(i, '(')){ cols = identList(i + 1, endOf(i, hi)); i = endOf(i, hi) + 1; }
      if(kw(i) === 'AS') i++; else warn('non-riconosciuto', 'CTE «' + name + '» senza AS', 'grave');
      if(kw(i) === 'NOT') i++;
      if(kw(i) === 'MATERIALIZED') i++;
      if(!isP(i, '(')){ warn('non-riconosciuto', 'CTE «' + name + '» senza corpo', 'grave'); break; }
      const def = {name, cols, qe: null}; scope.set(name, def);
      def.qe = parseQueryExpr(i + 1, endOf(i, hi)); ctes.push(def);
      i = endOf(i, hi) + 1;
      if(isP(i, ',')){ i++; continue; }
      break;
    }
    const main = parseBody(i, hi); main.ctes = ctes;
    cteStack.pop();
    return main;
  }

  /* ---- istruzioni DML / DDL (analisi parziale) ---- */
  function scanAllSubs(a, b, node, ctx){ scanExpr(a, b, node, ctx); }
  function parseBody(lo, hi){
    if(lo >= hi) return {type: 'select', items: [], sources: [], subs: [], group: [], order: [], flags: {}, implicit: [], unknown: true};
    const k = kw(lo);
    if(k === 'SELECT' || k === 'WITH' || isP(lo, '(')) return parseQueryExpr(lo, hi);
    const node = {type: 'dml', kind: k.toLowerCase(), targets: [], sources: [], subs: [], qe: null, flags: {}};
    const target = (i, role) => { const c = chainAt(i, hi); if(!c) return i; node.targets.push({name: c.parts.join('.'), role}); return c.end; };
    if(k === 'INSERT'){
      let i = lo + 1; if(kw(i) === 'ALL'){ warn('dml-parziale', 'INSERT ALL: analizzato solo in parte', 'parz'); }
      while(i < hi && kw(i) !== 'INTO') i++;
      if(kw(i) === 'INTO'){
        i = target(i + 1, 'insert');
        if(isP(i, '(') && !isQueryStart(i + 1)) i = endOf(i, hi) + 1;
        let q = i; while(q < hi && !isQueryStart(q) && kw(q) !== 'VALUES') q++;
        if(q < hi && isQueryStart(q)) node.qe = parseQueryExpr(q, hi);
      }
      warn('dml-parziale', 'Istruzione INSERT: analizzati la tabella di destinazione e la query sorgente', 'parz');
    } else if(k === 'UPDATE'){
      let i = lo + 1; if(kw(i) === 'ONLY') i++;
      i = target(i, 'update');
      const al = parseAlias(i, hi); if(al.alias) i = al.next;
      let f = -1; for(let q = i; q < hi; q++){ if(isP(q, '(')){ q = endOf(q, hi); continue; } if(kw(q) === 'FROM' && f < 0) f = q; }
      const wEnd = hi;
      if(f >= 0){ let w = hi; for(let q = f + 1; q < hi; q++){ if(isP(q, '(')){ q = endOf(q, hi); continue; } if(kw(q) === 'WHERE'){ w = q; break; } } node.sources = parseFrom(f + 1, w, node); }
      scanAllSubs(i, wEnd, node, 'dml');
      warn('dml-parziale', 'Istruzione UPDATE: analizzati la tabella, le sorgenti e le sottoquery', 'parz');
    } else if(k === 'DELETE'){
      let i = lo + 1; if(kw(i) === 'FROM') i++; if(kw(i) === 'ONLY') i++;
      i = target(i, 'delete');
      scanAllSubs(i, hi, node, 'dml');
      for(let q = i; q < hi; q++){ if(isP(q, '(')){ q = endOf(q, hi); continue; } if(kw(q) === 'USING'){ let w = hi; for(let z = q + 1; z < hi; z++){ if(isP(z, '(')){ z = endOf(z, hi); continue; } if(kw(z) === 'WHERE'){ w = z; break; } } node.sources = parseFrom(q + 1, w, node); break; } }
      warn('dml-parziale', 'Istruzione DELETE: analizzati la tabella, le sorgenti e le sottoquery', 'parz');
    } else if(k === 'MERGE'){
      let i = lo + 1; if(kw(i) === 'INTO') i++;
      i = target(i, 'merge');
      const al = parseAlias(i, hi); if(al.alias) i = al.next;
      if(kw(i) === 'USING'){
        const r = parseSource(i + 1, hi, node);
        if(r){ node.sources = r.group || [r.src]; i = r.next; }
      }
      scanAllSubs(i, hi, node, 'dml');
      warn('dml-parziale', 'Istruzione MERGE: analizzati destinazione, sorgente e sottoquery', 'parz');
    } else if(k === 'CREATE'){
      let i = lo + 1;
      while(['OR', 'REPLACE', 'GLOBAL', 'LOCAL', 'TEMPORARY', 'TEMP', 'UNLOGGED', 'MATERIALIZED', 'FORCE', 'EDITIONABLE', 'NONEDITIONABLE'].includes(kw(i))) i++;
      const what = kw(i);
      if(what === 'VIEW' || what === 'TABLE'){
        node.kind = 'create ' + what.toLowerCase();
        i++; if(kw(i) === 'IF'){ i += 3; }
        i = target(i, what === 'VIEW' ? 'crea vista' : 'crea tabella');
        let q = i; while(q < hi && !(kw(q) === 'AS' && isQueryStart(q + 1)) && !isQueryStart(q)) q++;
        if(q < hi){ if(kw(q) === 'AS') q++; node.qe = parseQueryExpr(q, hi); }
        warn('dml-parziale', 'CREATE ' + what + ': analizzati l\'oggetto creato e la query sorgente', 'parz');
      } else {
        warn('blocco-plsql', 'CREATE ' + (what || '') + ' (funzione, procedura, trigger o pacchetto): non analizzato', 'grave');
        node.unknown = true;
      }
    } else if(k === 'TRUNCATE' || k === 'DROP' || k === 'ALTER'){
      let i = lo + 1; while(i < hi && ['TABLE', 'VIEW', 'ONLY', 'IF', 'EXISTS', 'MATERIALIZED', 'INDEX'].includes(kw(i))) i++;
      target(i, k.toLowerCase());
      warn('ddl', 'Istruzione ' + k + ': riconosciuta la sola tabella interessata', 'parz');
    } else if(k === 'BEGIN' || k === 'DECLARE' || k === 'CALL' || k === 'EXEC' || k === 'EXECUTE' || k === 'DO'){
      warn('blocco-plsql', 'Blocco procedurale (' + k + '): non analizzato', 'grave'); node.unknown = true;
    } else if(k === 'EXPLAIN'){
      let i = lo + 1; while(['ANALYZE', 'VERBOSE'].includes(kw(i))) i++;
      if(isP(i, '(')) i = endOf(i, hi) + 1;
      return parseBody(i, hi);
    } else {
      warn('non-select', 'Istruzione non riconosciuta: "' + txt(lo, Math.min(hi, lo + 3)) + '…"', 'grave'); node.unknown = true;
    }
    return node;
  }

  /* ---- statement ---- */
  const stmts = []; const blocco = kw(0) === 'BEGIN' || kw(0) === 'DECLARE' ||
    (kw(0) === 'CREATE' && T.slice(1, 9).some(t => t.t === 'id' && ['PROCEDURE', 'FUNCTION', 'PACKAGE', 'TRIGGER', 'TYPE'].includes(t.u)));
  if(blocco) stmts.push([0, T.length]);
  else { let st = 0;
    for(let i = 0; i <= T.length; i++){
      if(i < T.length && isP(i, '(')){ if(P[i] != null) i = P[i]; continue; }
      if(i === T.length || isP(i, ';')){ if(i > st) stmts.push([st, i]); st = i + 1; }
    }
  }
  if(stmts.length > 1) warn('multi', 'Script con ' + stmts.length + ' istruzioni: analizzate tutte', 'info');
  stmts.forEach(([a, b]) => { const node = parseBody(a, b); res.statements.push({node}); });

  /* ---- visita dell'albero ---- */
  function walk(node, fn){
    if(!node) return;
    if(node.ctes) node.ctes.forEach(c => walk(c.qe, fn));
    if(node.type === 'setop'){ node.parts.forEach(p => walk(p, fn)); return; }
    fn(node);
    (node.sources || []).forEach(s => { if(s.qe) walk(s.qe, fn); });
    (node.subs || []).forEach(s => walk(s.qe, fn));
    if(node.qe) walk(node.qe, fn);
  }
  const tablesOfQ = qe => { const set = []; walk(qe, n => (n.sources || []).forEach(s => { if(s.kind === 'table' && !set.includes(s.name)) set.push(s.name); })); return set; };

  /* ---- oggetti rilevati ---- */
  const objs = new Map();
  const addObj = (name, role) => { const o = objs.get(name) || {nome: name, ruoli: new Set(), n: 0}; o.ruoli.add(role); o.n++; objs.set(name, o); };
  res.statements.forEach(({node}) => walk(node, n => {
    (n.sources || []).forEach((s, i) => { if(s.kind === 'table') addObj(s.name, n.type === 'dml' ? 'sorgente' : (i === 0 ? 'from' : 'join')); });
    (n.targets || []).forEach(t => addObj(t.name, t.role));
  }));
  res.objects = [...objs.values()].map(o => ({nome: o.nome, ruoli: [...o.ruoli], n: o.n})).sort((a, b) => a.nome.localeCompare(b.nome));

  /* ---- colonne del risultato (lineage) ---- */
  const labelOf = s => s.kind === 'cte' ? 'CTE ' + s.name : s.kind === 'subquery' ? 'sottoquery' + (s.alias ? ' ' + s.alias : '') : s.name;
  const findSource = (sel, q) => sel.sources.find(s => s.key === q) || sel.sources.find(s => s.name === q) || sel.sources.find(s => s.name && s.name.split('.').pop() === q && !s.alias);
  const outsOfQ = (qe, depth) => {
    if(!qe) return null;
    if(qe._out) return qe._out;
    let out;
    if(qe.type === 'setop'){
      const lists = qe.parts.map(p => outsOfQ(p, depth)).filter(Boolean);
      const base = lists[0] || [];
      out = base.map((c, i) => {
        const o = Object.assign({}, c, {origini: c.origini.slice()});
        lists.slice(1).forEach(l => { if(l[i]) l[i].origini.forEach(x => { if(!o.origini.some(y => y.tabella === x.tabella && y.colonna === x.colonna)) o.origini.push(x); }); });
        if(lists.length > 1) o.unione = true;
        return o;
      });
    } else if(qe.type === 'select') out = outsOfSelect(qe, depth || 0);
    else if(qe.type === 'dml' && qe.qe) out = outsOfQ(qe.qe, depth);
    else out = null;
    qe._out = out; return out;
  };
  function mayHave(s, col){
    if(s.cols) return s.cols.includes(col);
    if(s.kind === 'cte' || s.kind === 'subquery'){
      const inner = s.kind === 'cte' ? (s.cteRef && s.cteRef.cols ? s.cteRef.cols.map(n => ({nome: n})) : outsOfQ(s.cteRef && s.cteRef.qe, 1)) : outsOfQ(s.qe, 1);
      if(!inner) return true;
      if(inner.some(o => o.star)) return true;
      return inner.some(o => o.nome === col);
    }
    return true;
  }
  function originsFrom(s, col, depth){
    const lab = labelOf(s);
    if(s.kind === 'table') return {origini: [{tabella: s.name, colonna: col}]};
    if(s.kind === 'func') return {origini: [{tabella: s.name + '()', colonna: col}]};
    const innerQ = s.kind === 'cte' ? (s.cteRef && s.cteRef.qe) : s.qe;
    if(!innerQ || depth > 8) return {origini: [{tabella: lab, colonna: col}]};
    const outs = outsOfQ(innerQ, depth + 1) || [];
    let o = outs.find(x => x.nome === col);
    if(!o && s.cols){ const ix = s.cols.indexOf(col); if(ix >= 0 && outs[ix]) o = outs[ix]; }
    if(s.kind === 'cte' && s.cteRef && s.cteRef.cols){ const ix = s.cteRef.cols.indexOf(col); if(ix >= 0 && outs[ix]) o = outs[ix]; }
    if(!o) return {origini: [{tabella: lab, colonna: col}]};
    return {origini: o.origini.map(x => Object.assign({}, x, {via: [lab].concat(x.via || [])})), tipo: o.tipo, incerta: o.incerta};
  }
  function resolveRef(sel, ref, depth, parents){
    const scopes = [sel].concat(parents || []);
    for(const sc of scopes){
      if(ref.q){
        const s = findSource(sc, ref.q);
        if(s) return Object.assign({certa: true}, originsFrom(s, ref.col, depth));
      } else {
        const cands = sc.sources.filter(s => mayHave(s, ref.col));
        if(cands.length === 1) return Object.assign({certa: sc.sources.length === 1 ? true : 'dedotta'}, originsFrom(cands[0], ref.col, depth));
        if(cands.length > 1) return {origini: cands.map(s => ({tabella: labelOf(s), colonna: ref.col})), incerta: true, cand: cands.map(labelOf)};
      }
    }
    return {origini: [], incerta: true, nonRisolta: true};
  }
  function classify(it, sel){
    const sc = it.scan;
    if(sc.funcs.some(f => f.over)) return 'finestra';
    if(sc.funcs.some(f => AGG.has(f.name))) return 'aggregata';
    if(sc.subs) return 'sottoquery';
    if(sc.hasCase) return 'condizionale';
    if(it.plain && sc.refs.length === 1 && !sc.funcs.length) return 'diretta';
    if(!sc.refs.length && !sc.funcs.length) return 'costante';
    if(sc.funcs.length) return 'funzione';
    return 'calcolata';
  }
  function outsOfSelect(sel, depth){
    if(sel._out) return sel._out;
    if(sel._busy) return null;   // riferimento circolare (CTE ricorsiva o testo incompleto)
    sel._busy = true;
    const out = [];
    sel.items.forEach(it => {
      if(it.star){
        const srcs = it.starQ ? [findSource(sel, it.starQ)].filter(Boolean) : sel.sources;
        if(!srcs.length) out.push({nome: '*', star: true, tipo: 'tutte le colonne', origini: [], incerta: true, expr: it.exprText});
        srcs.forEach(s => {
          let inner = null;
          if(s.kind === 'cte') inner = s.cteRef && s.cteRef.qe && outsOfQ(s.cteRef.qe, (depth || 0) + 1);
          else if(s.kind === 'subquery') inner = outsOfQ(s.qe, (depth || 0) + 1);
          if(inner && !inner.some(o => o.star)){
            inner.forEach(o => out.push(Object.assign({}, o, {origini: o.origini.map(x => Object.assign({}, x, {via: [labelOf(s)].concat(x.via || [])}))})));
          } else {
            out.push({nome: '*', star: true, tipo: 'tutte le colonne', origini: [{tabella: labelOf(s), colonna: '*'}], incerta: true, expr: it.exprText});
            warn('star', 'SELECT * su «' + labelOf(s) + '»: le colonne non sono elencabili dal solo testo', 'parz');
          }
        });
        return;
      }
      const tipo0 = classify(it, sel), col = {nome: it.nome, tipo: tipo0, expr: it.exprText, origini: [], incerta: false};
      if(tipo0 === 'sottoquery'){
        const ts = [];sel.subs.forEach(s => { if(s.ctx === 'select' && s.text && it.exprText.includes(s.text.slice(0, 25))) tablesOfQ(s.qe).forEach(t => { if(!ts.includes(t)) ts.push(t); }); });
        ts.forEach(t => col.origini.push({tabella: t, colonna: '(sottoquery)'}));
      }
      let refs = it.scan.refs.filter(r => !r.star);
      const seen = new Set();
      refs.forEach(r => {
        const k = (r.q || '') + '.' + r.col; if(seen.has(k)) return; seen.add(k);
        const rr = resolveRef(sel, r, depth || 0, sel.parents);
        rr.origini.forEach(x => { if(!col.origini.some(y => y.tabella === x.tabella && y.colonna === x.colonna)) col.origini.push(x); });
        if(rr.incerta){ col.incerta = true; col.cand = rr.cand; }
        if(rr.certa === 'dedotta') col.dedotta = true;
        if(tipo0 === 'diretta' && rr.tipo) col.tipo = rr.tipo;
      });
      out.push(col);
    });
    sel._busy = false; sel._out = out; return out;
  }
  const firstSelect = n => !n ? null : n.type === 'select' ? n : n.type === 'setop' ? firstSelect(n.parts[0]) : (n.type === 'dml' && n.qe) ? firstSelect(n.qe) : null;
  const mainStmt = res.statements.find(s => firstSelect(s.node));
  if(mainStmt){
    const root = mainStmt.node.type === 'dml' ? mainStmt.node.qe : mainStmt.node;
    (root.ctes || []).forEach(c => outsOfQ(c.qe, 0));
    const outs = outsOfQ(root, 0) || [];
    res.columns = outs.map(o => ({nome: o.nome, tipo: o.tipo, expr: o.expr, origini: o.origini, incerta: !!o.incerta, dedotta: !!o.dedotta, cand: o.cand || null, star: !!o.star, unione: !!o.unione}));
    const nInc = res.columns.filter(c => c.incerta && !c.star).length;
    if(nInc) warn('ambigua', nInc + ' colonn' + (nInc > 1 ? 'e' : 'a') + ' con origine incerta (nome di colonna senza alias di tabella in una query con più sorgenti)', 'parz');
    const nDed = res.columns.filter(c => c.dedotta && !c.incerta).length;
    if(nDed) warn('dedotta', nDed + ' colonn' + (nDed > 1 ? 'e' : 'a') + ' con origine dedotta (senza alias, ma una sola sorgente possibile)', 'info');
  }

  /* ---- parametri ---- */
  const ps = []; T.forEach(t => { if(t.t === 'param' && !ps.includes(t.v)) ps.push(t.v); });
  res.params = ps;

  /* ---- logica in italiano ---- */
  const lab = s => s.kind === 'table' ? '«' + s.name + '»' + (s.alias ? ' (' + s.alias + ')' : '')
    : s.kind === 'cte' ? 'la CTE «' + s.name + '»' + (s.alias ? ' (' + s.alias + ')' : '')
    : s.kind === 'subquery' ? 'la sottoquery' + (s.alias ? ' «' + s.alias + '»' : '') + (tablesOfQ(s.qe).length ? ' (da ' + tablesOfQ(s.qe).map(t => '«' + t + '»').join(', ') + ')' : '')
    : 'la funzione «' + s.name + '»';
  const KIND_IT = {'exists': 'EXISTS: tiene le righe per cui esiste almeno una corrispondenza', 'not exists': 'NOT EXISTS: tiene le righe senza alcuna corrispondenza', 'in': 'IN: tiene le righe il cui valore compare nel risultato', 'not in': 'NOT IN: tiene le righe il cui valore non compare nel risultato', 'scalare': 'valore singolo', 'any': 'confronto con ANY/ALL'};
  function describeSelect(sel){
    const L = [], S = sel.sources;
    if(sel.unknown){ L.push('Istruzione non riconosciuta.'); return L; }
    if(!S.length) L.push('Non legge da tabelle: restituisce valori calcolati.');
    else {
      L.push('Parte da ' + lab(S[0]) + '.');
      S.slice(1).forEach(s => {
        const on = s.on ? ' con condizione ' + short(s.on.text, 100) : (s.using ? ' sulle colonne ' + s.using.join(', ') : '');
        const jt = s.joinType || 'INNER';
        if(jt === ','){
          const im = sel.implicit.filter(p => p.l.q === s.key || p.r.q === s.key);
          L.push('Affianca ' + lab(s) + (im.length ? ', legata nel WHERE da ' + im.map(p => p.text).join(' e ') : ' (nessun legame esplicito: se manca nel WHERE è un prodotto cartesiano)') + '.');
        } else if(jt.startsWith('NATURAL')) L.push('Unisce ' + lab(s) + ' sulle colonne con lo stesso nome (' + jt + ' JOIN).');
        else if(jt === 'INNER') L.push('Unisce ' + lab(s) + on + ': scarta le righe senza corrispondenza.');
        else if(jt === 'LEFT') L.push('Unisce ' + lab(s) + on + ' mantenendo tutte le righe finora costruite, anche senza corrispondenza (colonne a NULL).');
        else if(jt === 'RIGHT') L.push('Unisce ' + lab(s) + on + ' mantenendo tutte le righe di ' + lab(s) + ', anche senza corrispondenza con le precedenti.');
        else if(jt === 'FULL') L.push('Unisce ' + lab(s) + on + ' mantenendo le righe di entrambi i lati anche senza corrispondenza.');
        else if(jt === 'CROSS') L.push('Combina ogni riga con ogni riga di ' + lab(s) + ' (prodotto cartesiano).');
      });
    }
    if(sel.where){
      const f = sel.where.list.filter(c => !(c.pair && sel.implicit.some(p => p.text === c.text)));
      if(f.length) L.push('Filtra le righe: ' + f.slice(0, 6).map(c => short(c.text, 90)).join(' · ') + (f.length > 6 ? ' · … (+' + (f.length - 6) + ')' : '') + '.');
    }
    if(sel.flags.connectBy) L.push('Percorre una gerarchia (CONNECT BY).');
    if(sel.group.length) L.push('Raggruppa per ' + sel.group.join(', ') + '.');
    const calc = sel.items.filter(it => !it.star && ['aggregata', 'finestra'].includes(classify(it, sel)));
    if(calc.length) L.push('Calcola: ' + calc.slice(0, 6).map(it => (it.nome ? it.nome + ' = ' : '') + short(it.exprText, 60) + (classify(it, sel) === 'finestra' ? ' (funzione di finestra)' : '')).join(' · ') + (calc.length > 6 ? ' · …' : '') + '.');
    if(sel.having) L.push('Tiene solo i gruppi che soddisfano: ' + short(sel.having.text, 100) + '.');
    if(sel.flags.distinct) L.push('Elimina le righe duplicate (DISTINCT).');
    sel.subs.forEach(s => L.push('Sottoquery (' + (KIND_IT[s.kind] || s.kind) + ') su ' + (tablesOfQ(s.qe).map(t => '«' + t + '»').join(', ') || '(nessuna tabella)') + '.'));
    if(sel.order.length) L.push('Ordina per ' + sel.order.join(', ') + '.');
    if(sel.limit) L.push('Limita il risultato: ' + short(sel.limit, 60) + '.');
    const hasAgg = sel.items.some(it => !it.star && classify(it, sel) === 'aggregata');
    let grain;
    if(sel.group.length) grain = 'una riga per ogni combinazione di ' + sel.group.join(', ');
    else if(hasAgg) grain = 'una sola riga (aggregazione senza raggruppamento)';
    else if(sel.flags.distinct) grain = 'una riga per ogni combinazione distinta delle colonne selezionate';
    else if(S.length) grain = 'una riga per ogni riga di ' + lab(S[0]) + (S.length > 1 ? ' dopo i join' : '');
    else grain = 'una riga';
    L.push('Risultato: ' + grain + '.');
    return L;
  }
  function describeQ(qe){
    if(!qe) return [];
    if(qe.type === 'setop'){
      const L = ['Combina ' + qe.parts.length + ' query con ' + qe.ops.map(o => o === 'UNION' ? 'UNION (elimina i duplicati)' : o === 'UNION ALL' ? 'UNION ALL (mantiene tutte le righe)' : o).join(', ') + '.'];
      qe.parts.forEach((p, i) => describeQ(p).forEach(l => L.push('[Query ' + (i + 1) + '] ' + l)));
      return L;
    }
    if(qe.type === 'select') return describeSelect(qe);
    return [];
  }
  res.statements.forEach(({node}) => {
    if(node.type === 'dml'){
      const L = [];
      node.targets.forEach(t => L.push({insert: 'Inserisce righe in', update: 'Aggiorna', delete: 'Elimina righe da', merge: 'Fonde dati in', 'crea vista': 'Crea la vista', 'crea tabella': 'Crea la tabella', truncate: 'Svuota', drop: 'Elimina', alter: 'Modifica la struttura di'}[t.role] + ' «' + t.name + '».'));
      node.sources.forEach(s => L.push('Usa come sorgente ' + lab(s) + '.'));
      if(node.qe) describeQ(node.qe).forEach(l => L.push(l));
      node.subs.forEach(s => L.push('Sottoquery (' + (KIND_IT[s.kind] || s.kind) + ') su ' + (tablesOfQ(s.qe).map(t => '«' + t + '»').join(', ') || '(nessuna tabella)') + '.'));
      if(node.unknown) L.push('Contenuto non analizzato.');
      (node.ctes || []).forEach(c => res.logic.push({titolo: 'CTE «' + c.name + '»', righe: describeQ(c.qe)}));
      res.logic.push({titolo: 'Istruzione ' + node.kind.toUpperCase(), righe: L});
      return;
    }
    (node.ctes || []).forEach(c => res.logic.push({titolo: 'CTE «' + c.name + '»', righe: describeQ(c.qe)}));
    res.logic.push({titolo: 'Query principale', righe: describeQ(node)});
  });

  /* ---- grafo dei join e rischi sui dati (v1.1 del modulo) ---- */
  res.grafo = []; res.rischi = [];
  try {
  const KEYS = (opts && opts.chiavi) || null;
  const keyOf = s => (KEYS && s.kind === 'table' && Array.isArray(KEYS[s.name]) && KEYS[s.name].length) ? KEYS[s.name] : null;
  const srcIdx = (sel, ref) => {
    let s = null;
    if(ref.q) s = findSource(sel, ref.q);
    else { const c = sel.sources.filter(x => mayHave(x, ref.col)); if(c.length === 1) s = c[0]; }
    return s ? sel.sources.indexOf(s) : -1;
  };
  const normT = x => String(x).toLowerCase().replace(/\s+/g, '');
  const used = {}; const uniq = t => { used[t] = (used[t] || 0) + 1; return used[t] > 1 ? t + ' #' + used[t] : t; };
  const risk = (lvl, cat, code, titolo, msg, dove, det) => {
    const key = code + '|' + dove + '|' + (det || '');
    if(res.rischi.some(r => r.key === key)) return;
    res.rischi.push({lvl, cat, code, titolo, msg, dove, key});
  };
  const ownTokens = (sel, fn) => {
    for(let i = sel.lo; i < sel.hi; i++){
      if(isP(i, '(') && isQueryStart(i + 1)){ i = endOf(i, sel.hi); continue; }
      fn(i);
    }
  };
  const aggInfo = it => {
    const out = [];
    for(let i = it.exprLo; i < it.exprHi; i++){
      const t = T[i];
      if(t.t === 'id' && AGG.has(t.u) && isP(i + 1, '(')){
        const close = endOf(i + 1, it.exprHi);
        if(kw(close + 1) === 'OVER') continue;
        out.push({name: t.u, distinct: kw(i + 2) === 'DISTINCT', star: isOp(i + 2, '*')});
      }
    }
    return out;
  };
  const joinCols = (sel, idx) => {
    const set = new Set(), pairs = [];
    sel.sources.forEach(s => { if(s.on) pairs.push(...s.on.pairs); });
    if(sel.where) pairs.push(...sel.where.pairs);
    pairs.forEach(p => {
      const a = srcIdx(sel, p.l), b = srcIdx(sel, p.r);
      if(a === idx && b >= 0 && b !== idx) set.add(p.l.col);
      if(b === idx && a >= 0 && a !== idx) set.add(p.r.col);
    });
    sel.sources.forEach((s, j) => { if(s.using && (j === idx || j - 1 === idx)) s.using.forEach(c => set.add(c)); });
    return set;
  };
  const NOMI = s => s.kind === 'table' ? '«' + s.name + '»' : s.kind === 'cte' ? 'la CTE «' + s.name + '»' : s.kind === 'func' ? '«' + s.name + '()»' : 'la sottoquery' + (s.alias ? ' «' + s.alias + '»' : '');

  function blockOf(sel, titolo, kind){
    const S = sel.sources, dove = titolo;
    const nodi = S.map((s, i) => ({id: i, kind: s.kind, name: s.name || s.key, label: s.kind === 'func' ? s.name + '()' : (s.kind === 'subquery' ? (s.alias || 'sottoquery') : s.name), alias: s.alias || null, joinType: s.joinType || null, usate: [], star: false, ref: s.kind === 'cte' ? 'CTE «' + s.name + '»' : null}));
    sel.items.forEach(it => {
      if(it.star){ const t = it.starQ ? findSource(sel, it.starQ) : null; (t ? [S.indexOf(t)] : S.map((_, i) => i)).forEach(i => { if(nodi[i]) nodi[i].star = true; }); return; }
      it.scan.refs.forEach(r => { if(r.star) return; const i = srcIdx(sel, r); if(i >= 0 && !nodi[i].usate.includes(r.col)) nodi[i].usate.push(r.col); });
    });
    /* archi */
    const archi = [];
    const addEdge = (a, b, tipo, cond, extra, incerta, jn) => {
      if(a === b || a < 0 || b < 0) return;
      const lo = Math.min(a, b), hi = Math.max(a, b);
      let e = archi.find(x => x.da === lo && x.a === hi && x.tipo === tipo);
      if(!e){ e = {da: lo, a: hi, tipo, cond: [], extra: [], incerta: !!incerta, jn: jn == null ? hi : jn}; archi.push(e); }
      if(cond && !e.cond.includes(cond)) e.cond.push(cond);
      (extra || []).forEach(x => { if(!e.extra.includes(x)) e.extra.push(x); });
    };
    const idxOfQ = q => q ? S.indexOf(findSource(sel, q)) : -1;
    S.forEach((s, i) => {
      if(i === 0) return;
      const jt = s.joinType || 'INNER';
      const linkedImplicit = sel.implicit.some(p => idxOfQ(p.l.q) === i || idxOfQ(p.r.q) === i);
      if(jt === ','){
        if(!linkedImplicit){
          addEdge(i - 1, i, 'CARTESIANO', '');
          risk('alto', 'dati', 'cartesiano', 'Prodotto cartesiano', 'Prodotto cartesiano: ' + NOMI(s) + ' è elencata nel FROM senza alcuna condizione di collegamento nel WHERE. Ogni riga viene combinata con tutte le righe di ' + NOMI(s) + ': il numero di righe esplode e i dati risultano duplicati.', dove, s.key);
        }
        return;
      }
      if(jt === 'CROSS'){
        addEdge(i - 1, i, 'CROSS', '');
        risk('medio', 'dati', 'cross-join', 'CROSS JOIN', 'CROSS JOIN con ' + NOMI(s) + ': ogni riga è combinata con tutte le righe di ' + NOMI(s) + '. Verifica che sia voluto.', dove, s.key);
        return;
      }
      let linked = linkedImplicit, any = false;
      if(jt.startsWith('NATURAL')){ addEdge(i - 1, i, jt, '(colonne con lo stesso nome)'); linked = true; any = true; }
      if(s.using){ addEdge(i - 1, i, jt, 'USING (' + s.using.join(', ') + ')'); linked = true; any = true; }
      if(s.on){
        s.on.pairs.forEach(p => {
          const a = srcIdx(sel, p.l), b = srcIdx(sel, p.r);
          if(a >= 0 && b >= 0 && a !== b){ addEdge(a, b, jt, p.text, [], false, i); any = true; if(a === i || b === i) linked = true; }
          else { addEdge(i - 1, i, jt, p.text, [], true, i); any = true; }
        });
        s.on.list.filter(c => !c.pair).forEach(c => { addEdge(i - 1, i, jt, '', [c.text], false, i); any = true;
          if(c.funcs.length && c.refs.length && /=/.test(c.text)) risk('info', 'prestazioni', 'join-espressione', 'Join su espressione', 'La condizione «' + short(c.text, 70) + '» applica una funzione alle colonne del join: può impedire l\'uso degli indici e, se i formati differiscono, perdere o accoppiare male le righe.', dove, c.text);
        });
      }
      if(!any) addEdge(i - 1, i, jt, '', [], false, i);
      if(!linked && !jt.startsWith('NATURAL')){
        if(!s.on) risk('alto', 'dati', 'cartesiano', 'Prodotto cartesiano', 'Il JOIN con ' + NOMI(s) + ' non ha ON né USING: ogni riga viene combinata con tutte le righe di ' + NOMI(s) + ' (prodotto cartesiano).', dove, s.key);
        else risk('medio', 'dati', 'join-senza-legame', 'Join senza uguaglianza tra colonne', 'La condizione ON del join con ' + NOMI(s) + ' non confronta colonne di ' + NOMI(s) + ' con quelle delle altre tabelle («' + short(s.on.text, 70) + '»): ogni riga può corrispondere a molte righe e duplicare il risultato.', dove, s.key);
      }
    });
    sel.implicit.forEach(p => addEdge(idxOfQ(p.l.q), idxOfQ(p.r.q), 'WHERE', p.text, [], false, null));

    /* condizioni WHERE */
    const W = sel.where ? sel.where.list : [];
    const optional = new Set();
    S.forEach((s, i) => {
      const jt = s.joinType;
      if(jt === 'LEFT') optional.add(i);
      if(jt === 'RIGHT') for(let k = 0; k < i; k++) optional.add(k);
      if(jt === 'FULL'){ optional.add(i); for(let k = 0; k < i; k++) optional.add(k); }
    });
    if(optional.size) W.forEach(c => {
      if(/\bIS\s+(NOT\s+)?NULL\b|\bOR\b|\bNVL\b|\bCOALESCE\b|\bIFNULL\b|\bCASE\b/i.test(c.text)) return;
      const ix = new Set(c.refs.filter(r => !r.star).map(r => srcIdx(sel, r)));
      if(c.pair && ix.size > 1) return;
      if(ix.size && [...ix].every(i => i >= 0 && optional.has(i))){
        const nomi = [...ix].map(i => NOMI(S[i])).join(', ');
        risk('medio', 'dati', 'outer-where', 'Filtro nel WHERE su tabella con join esterno', 'La condizione «' + short(c.text, 70) + '» nel WHERE agisce su ' + nomi + ', unita con join esterno: le righe senza corrispondenza vengono scartate e il join esterno si comporta come un INNER JOIN. Se serve solo filtrare le righe unite, sposta la condizione nell\'ON.', dove, c.text);
      }
    });
    W.forEach(c => {
      if(c.funcs.length && c.refs.length && T[c.lo] && T[c.lo].t === 'id' && isP(c.lo + 1, '(') && !['EXISTS', 'NOT', 'ANY', 'ALL', 'SOME'].includes(T[c.lo].u))
        risk('info', 'prestazioni', 'funzione-su-colonna', 'Funzione applicata alla colonna nel WHERE', 'In «' + short(c.text, 70) + '» la funzione ' + T[c.lo].u + ' è applicata alla colonna: l\'indice sulla colonna non viene usato. Se possibile confronta la colonna "nuda" con un valore calcolato.', dove, T[c.lo].u);
      for(let i = c.lo; i < c.hi; i++)
        if((kw(i) === 'LIKE' || kw(i) === 'ILIKE') && T[i + 1] && T[i + 1].t === 'str' && /^[nN]?'%/.test(T[i + 1].v))
          risk('info', 'prestazioni', 'like-iniziale', 'LIKE con carattere jolly iniziale', 'In «' + short(c.text, 70) + '» il LIKE inizia con %: non può usare un indice e legge tutta la tabella.', dove, c.text);
    });
    /* confronti con NULL, ROWNUM, LIMIT */
    let nullCmp = false;
    ownTokens(sel, i => { if((isOp(i, '=') || isOp(i, '<>') || isOp(i, '!=')) && (kw(i + 1) === 'NULL' || kw(i - 1) === 'NULL')) nullCmp = true; });
    if(nullCmp) risk('alto', 'dati', 'confronto-null', 'Confronto con NULL', 'Un confronto con = NULL oppure <> NULL non è mai vero (il risultato è sconosciuto): le righe attese non vengono mai trovate. Usa IS NULL / IS NOT NULL.', dove);
    if(sel.where && /\bROWNUM\b/i.test(sel.where.text)){
      if(sel.order.length) risk('alto', 'dati', 'rownum-order', 'ROWNUM prima dell\'ORDER BY', 'ROWNUM viene applicato prima dell\'ORDER BY: si ottengono n righe qualsiasi, poi ordinate, non le prime n righe nell\'ordine voluto. Ordina in una sottoquery e applica ROWNUM fuori, oppure usa FETCH FIRST.', dove);
      else risk('medio', 'dati', 'limite-senza-ordine', 'Limite di righe senza ORDER BY', 'ROWNUM limita le righe senza ORDER BY: il risultato dipende dall\'ordine fisico e può cambiare da un\'esecuzione all\'altra.', dove, 'rownum');
    }
    if(sel.limit && !sel.order.length) risk('medio', 'dati', 'limite-senza-ordine', 'Limite di righe senza ORDER BY', 'Il limite (' + short(sel.limit, 40) + ') non è accompagnato da ORDER BY: le righe restituite sono arbitrarie e possono cambiare da un\'esecuzione all\'altra.', dove, 'limit');

    /* sottoquery */
    sel.subs.forEach(s => {
      if(s.kind === 'not in') risk('medio', 'dati', 'not-in', 'NOT IN con sottoquery', 'NOT IN («' + short(s.text, 60) + '»): se la sottoquery restituisce anche un solo NULL, la condizione non è mai vera e il risultato resta vuoto. Preferisci NOT EXISTS oppure escludi i NULL.', dove, s.text);
      if(s.kind === 'scalare'){
        const f = firstSelect(s.qe);
        if(f && !f.unknown && !f.limit && !f.group.length && !f.items.some(it => !it.star && classify(it, f) === 'aggregata'))
          risk('info', 'dati', 'sottoquery-scalare', 'Sottoquery a valore singolo non limitata', 'La sottoquery «' + short(s.text, 60) + '» è usata come valore singolo ma non è un aggregato né ha un limite: se restituisce più righe la query va in errore. Verifica che la condizione identifichi una sola riga.', dove, s.text);
      }
    });

    /* DISTINCT, SELECT *, COUNT(*) */
    if(sel.flags.distinct && S.length > 1 && !sel.group.length)
      risk('medio', 'dati', 'distinct-join', 'DISTINCT con join', 'DISTINCT usato in una query con ' + S.length + ' sorgenti: spesso nasconde righe duplicate generate da un join che moltiplica le righe. Verifica la cardinalità dei join invece di eliminare i duplicati a valle.', dove);
    if(S.length > 1 && sel.items.some(it => it.star))
      risk('info', 'qualita', 'star-join', 'SELECT * con più sorgenti', 'SELECT * su più tabelle restituisce colonne con lo stesso nome e un risultato che cambia se le tabelle cambiano. Elenca le colonne necessarie.', dove);

    /* aggregati */
    const aggs = []; sel.items.forEach(it => { if(!it.star) aggInfo(it).forEach(a => aggs.push({it, a})); });
    if(optional.size && aggs.some(x => x.a.name === 'COUNT' && x.a.star))
      risk('medio', 'dati', 'count-left', 'COUNT(*) con join esterno', 'COUNT(*) con un join esterno conta anche le righe senza corrispondenza (sempre almeno 1 per riga). Per contare le righe unite usa COUNT(colonna della tabella unita).', dove);
    const NONAGG = ['aggregata', 'finestra', 'sottoquery', 'costante'];
    const plainRefs = it => it.scan.refs.filter(r => !r.star);
    if(sel.group.length && !sel.group.some(g => /\b(rollup|cube|grouping)\b/i.test(g))){
      const gtext = new Set(), gcols = new Set(), galias = new Set();
      sel.group.forEach(g => {
        if(/^\d+$/.test(g.trim())){ const it = sel.items[+g - 1]; if(it){ gtext.add(normT(it.exprText)); if(it.alias) galias.add(it.alias); it.scan.refs.forEach(r => gcols.add(r.col)); } return; }
        gtext.add(normT(g)); (g.toLowerCase().match(/[a-z_][\w$#]*/g) || []).forEach(w => gcols.add(w)); galias.add(g.trim().toLowerCase());
      });
      const bad = [];
      sel.items.forEach(it => {
        if(it.star) return;
        if(NONAGG.includes(classify(it, sel))) return;
        const refs = plainRefs(it); if(!refs.length) return;
        if(gtext.has(normT(it.exprText)) || (it.alias && galias.has(it.alias))) return;
        if(refs.every(r => gcols.has(r.col))) return;
        bad.push(it.nome || it.exprText);
      });
      if(bad.length) risk('alto', 'dati', 'group-by', 'Colonna non raggruppata', 'Nel SELECT compare ' + bad.map(b => '«' + b + '»').join(', ') + ' che non è nel GROUP BY né in una funzione di aggregazione: la query è errata (o dipende dal DBMS).', dove, bad.join(','));
    } else if(!sel.group.length && aggs.length){
      const bad = sel.items.filter(it => !it.star && !NONAGG.includes(classify(it, sel)) && plainRefs(it).length).map(it => it.nome || it.exprText);
      if(bad.length) risk('alto', 'dati', 'group-by', 'Colonna non raggruppata', 'Il SELECT mescola funzioni di aggregazione e colonne semplici (' + bad.map(b => '«' + b + '»').join(', ') + ') senza GROUP BY: la query è errata.', dove, bad.join(','));
    }
    /* cardinalità dei join */
    const decl = S.map(keyOf);
    const cover = S.map((s, i) => decl[i] ? decl[i].every(c => joinCols(sel, i).has(c)) : null);
    if(KEYS) S.forEach((s, i) => {
      if(cover[i] === false && archi.some(e => e.da === i || e.a === i))
        risk('medio', 'dati', 'join-non-chiave', 'Join non sulla chiave unica', 'Il join con ' + NOMI(s) + ' non usa tutta la sua chiave unica dichiarata (' + decl[i].join(', ') + '): una riga può corrispondere a più righe di ' + NOMI(s) + ' e duplicare il risultato.', dove, s.key);
    });
    const meas = aggs.filter(x => ['SUM', 'AVG', 'COUNT'].includes(x.a.name) && !x.a.distinct && !x.a.star);
    if(meas.length && S.length >= (KEYS ? 2 : 3)){
      meas.forEach(({it, a}) => {
        const A = new Set(plainRefs(it).map(r => srcIdx(sel, r)).filter(i => i >= 0));
        const Xs = S.map((s, i) => i).filter(i => !A.has(i));
        if(!Xs.length) return;
        const det = a.name + '(' + (it.nome || it.exprText) + ')';
        const bad = Xs.filter(i => cover[i] === false), unk = Xs.filter(i => cover[i] === null);
        if(bad.length) risk('alto', 'dati', 'fan-out', 'Totali moltiplicati dai join', a.name + ' su «' + (it.nome || short(it.exprText, 40)) + '»: il join con ' + bad.map(i => NOMI(S[i])).join(', ') + ' non usa la chiave unica dichiarata, quindi le righe sommate possono essere ripetute più volte e il totale risulta gonfiato.', dove, det);
        else if(unk.length) risk('info', 'dati', 'fan-out', 'Totali su più tabelle: cardinalità non verificata', a.name + ' su «' + (it.nome || short(it.exprText, 40)) + '» in una query con ' + S.length + ' sorgenti: se un join è uno-a-molti le righe sommate vengono ripetute e il totale risulta gonfiato. ' + (KEYS ? 'Dichiara la chiave unica di ' + unk.map(i => NOMI(S[i])).join(', ') + ' per verificarlo.' : 'Attivando le chiavi uniche (facoltativo) il controllo diventa preciso.'), dove, det);
      });
    }

    const filtri = W.filter(c => !(c.pair && sel.implicit.some(p => p.text === c.text))).slice(0, 8).map(c => short(c.text, 90));
    const uscita = sel.items.slice(0, 16).map(it => it.star ? (it.starQ ? it.starQ + '.*' : '*') : (it.nome || short(it.exprText, 30)));
    res.grafo.push({titolo, kind, nodi, archi, filtri, group: sel.group.slice(0, 8), distinct: !!sel.flags.distinct, uscita, nUscita: sel.items.length, nFiltri: W.length});
  }

  const KIND_T = {'exists': 'EXISTS', 'not exists': 'NOT EXISTS', 'in': 'IN', 'not in': 'NOT IN', 'scalare': 'valore singolo', 'any': 'ANY/ALL'};
  function visitQ(qe, titolo, kind){
    if(!qe) return;
    (qe.ctes || []).forEach(c => visitQ(c.qe, 'CTE «' + c.name + '»', 'cte'));
    if(qe.type === 'setop'){
      if(qe.ops.includes('UNION ALL')) risk('info', 'dati', 'union', 'UNION ALL', 'UNION ALL mantiene tutte le righe: se le query si sovrappongono, le righe uguali compaiono più volte.', titolo, 'all');
      if(qe.ops.some(o => o === 'UNION')) risk('info', 'dati', 'union', 'UNION', 'UNION elimina anche i duplicati legittimi (righe identiche provenienti da record diversi) e costringe a un ordinamento. Se i duplicati non possono esistere usa UNION ALL.', titolo, 'dist');
      qe.parts.forEach((p, i) => visitQ(p, titolo + ' · parte ' + (i + 1), kind));
      return;
    }
    if(qe.type === 'dml'){
      if(qe.qe) visitQ(qe.qe, titolo, kind);
      (qe.subs || []).forEach(s => visitQ(s.qe, uniq('Sottoquery ' + (KIND_T[s.kind] || s.kind) + ' in ' + titolo), 'sub'));
      (qe.sources || []).forEach(s => { if(s.qe) visitQ(s.qe, uniq('Sottoquery «' + (s.alias || '?') + '» in ' + titolo), 'sub'); });
      return;
    }
    if(qe.type === 'select' && !qe.unknown){
      blockOf(qe, uniq(titolo), kind);
      qe.sources.forEach(s => { if(s.qe) visitQ(s.qe, uniq('Sottoquery «' + (s.alias || '?') + '» in ' + titolo), 'sub'); });
      qe.subs.forEach(s => visitQ(s.qe, uniq('Sottoquery ' + (KIND_T[s.kind] || s.kind) + ' in ' + titolo), 'sub'));
    }
  }
  res.statements.forEach(({node}, i) => visitQ(node, res.statements.length > 1 ? 'Istruzione ' + (i + 1) : 'Query principale', 'main'));

  const dupNames = {}; res.columns.forEach(c => { if(c.nome && !c.star) dupNames[c.nome] = (dupNames[c.nome] || 0) + 1; });
  Object.keys(dupNames).filter(n => dupNames[n] > 1).forEach(n => risk('medio', 'qualita', 'colonne-duplicate', 'Colonne con lo stesso nome nel risultato', 'Il risultato contiene ' + dupNames[n] + ' colonne chiamate «' + n + '»: chi legge il risultato (applicazione, report) può prendere quella sbagliata. Dai un alias diverso a ciascuna.', 'Risultato', n));
  const ORD = {alto: 0, medio: 1, info: 2};
  res.rischi.sort((a, b) => ORD[a.lvl] - ORD[b.lvl]);
  } catch(err){ res.grafo = []; res.rischi = []; warn('interno', 'Diagramma e controlli sui dati non disponibili per questo testo', 'info'); }

  /* ---- compatibilità Oracle <-> PostgreSQL (v1.2 del modulo) ---- */
  res.compat = null;
  if(opts && opts.compat && opts.compat.da && opts.compat.a && opts.compat.da !== opts.compat.a){
  try {
    const DA = opts.compat.da, TO = opts.compat.a;     // 'oracle' | 'postgresql'
    const voci = [], META = {};
    const consumed = new Set();
    const lineOf = pos => sql.slice(0, pos).split('\n').length;
    const tokE = (i, text) => ({s: T[i].s, e: T[i].e, t: text});
    const rng = (a, b, text) => ({s: T[a].s, e: T[b].e, t: text});
    const ins = (i, text) => ({s: T[i].s, e: T[i].s, t: text});
    const cm = (c, text) => ({s: T[c].s, e: T[c + 1] ? T[c + 1].s : T[c].e, t: text});   // sostituisce la virgola e gli spazi che la seguono
    const regola = (code, lvl, titolo, descr, fac) => { META[code] = {code, lvl, titolo, descr, facoltativa: !!fac}; };
    const prev = (edits, a, b) => {
      const rs = T[a].s, re = T[b].e, sub = sql.slice(rs, re);
      const es = edits.filter(e => e.s >= rs && e.e <= re).map(e => ({s: e.s - rs, e: e.e - rs, t: e.t}));
      return short(applyEdits(sub, es).text.replace(/\s+/g, ' '), 120);
    };
    const voce = (code, lvl, i0, i1, msg, edits) => {      // i1 = ultimo token (incluso) dell'estratto
      const m = META[code], b = Math.max(i0, Math.min((typeof i1 === 'number' && !isNaN(i1)) ? i1 : i0, T.length - 1));
      voci.push({code, lvl, titolo: m.titolo, msg: msg || '', pos: T[i0].s, riga: lineOf(T[i0].s),
        estratto: short(txt(i0, Math.min(b + 1, i0 + 16)), 110), edits: edits || null,
        prima: edits ? short(txt(i0, b + 1), 120) : null, dopo: edits ? prev(edits, i0, b) : null});
    };
    const argsOf = open => {
      const close = P[open]; if(close == null || close < open) return null;
      const commas = [];
      for(let i = open + 1; i < close; i++){
        if(isP(i, '(')){ if(P[i] == null) return null; i = P[i]; continue; }
        if(isP(i, ',')) commas.push(i);
      }
      return {open, close, commas, n: close - open > 1 ? commas.length + 1 : 0};
    };
    const isNum = i => !!T[i] && T[i].t === 'num';
    const eachSel = (qe, inSet, fn) => {
      if(!qe) return;
      (qe.ctes || []).forEach(c => eachSel(c.qe, false, fn));
      if(qe.type === 'setop'){ qe.parts.forEach(p => eachSel(p, true, fn)); return; }
      if(qe.type === 'dml'){ eachSel(qe.qe, false, fn); (qe.subs || []).forEach(s => eachSel(s.qe, false, fn)); (qe.sources || []).forEach(s => { if(s.qe) eachSel(s.qe, false, fn); }); return; }
      if(qe.type === 'select'){ fn(qe, inSet); qe.sources.forEach(s => { if(s.qe) eachSel(s.qe, false, fn); }); qe.subs.forEach(s => eachSel(s.qe, false, fn)); }
    };
    const ownTok = (sel, fn) => {
      for(let i = sel.lo; i < sel.hi; i++){
        if(isP(i, '(') && isQueryStart(i + 1)){ i = endOf(i, sel.hi); continue; }
        fn(i);
      }
    };
    const isCreate = kw(0) === 'CREATE';

    if(DA === 'oracle' && TO === 'postgresql'){
      regola('nvl', 'auto', 'NVL → COALESCE', 'COALESCE è la funzione standard e funziona in PostgreSQL; il risultato è identico per NVL a due argomenti.');
      regola('nvl2', 'auto', 'NVL2 → CASE', 'PostgreSQL non ha NVL2: si riscrive con CASE WHEN … IS NOT NULL.');
      regola('decode', 'auto', 'DECODE → CASE', 'PostgreSQL non ha DECODE: si riscrive con CASE espressione WHEN valore THEN risultato.');
      regola('decode-null', 'manuale', 'DECODE con confronto su NULL', 'DECODE considera uguali due NULL, CASE no: va riscritto a mano (IS NOT DISTINCT FROM / IS NULL).');
      regola('sysdate', 'auto', 'SYSDATE → NOW()', 'Data e ora corrente: in PostgreSQL NOW() (o CURRENT_TIMESTAMP).');
      regola('sysdate-giorni', 'auto', 'SYSDATE ± giorni → INTERVAL', 'In PostgreSQL non si somma un numero a un timestamp: serve un INTERVAL.');
      regola('sysdate-calcolo', 'manuale', 'Aritmetica su SYSDATE', 'Somme o sottrazioni su SYSDATE con frazioni di giorno o espressioni: in PostgreSQL vanno scritte con INTERVAL.');
      regola('systimestamp', 'auto', 'SYSTIMESTAMP → CURRENT_TIMESTAMP', 'Timestamp con fuso orario corrente.');
      regola('trunc-sysdate', 'auto', 'TRUNC(SYSDATE) → CURRENT_DATE', 'Data odierna senza ora.');
      regola('trunc-data', 'info', 'TRUNC su data', 'TRUNC(x) su una data va riscritto in PostgreSQL con DATE_TRUNC(\'day\', x) oppure x::date. Su numeri TRUNC esiste anche in PostgreSQL.');
      regola('from-dual', 'auto', 'FROM DUAL', 'PostgreSQL non richiede (né ha) la tabella DUAL: si toglie.');
      regola('dual-altro', 'manuale', 'DUAL con alias o uso particolare', 'Usi di DUAL diversi dal semplice FROM DUAL: da riscrivere a mano.');
      regola('minus', 'auto', 'MINUS → EXCEPT', 'L\'operatore insiemistico in PostgreSQL si chiama EXCEPT.');
      regola('rownum-limit', 'auto', 'ROWNUM → LIMIT', 'Limite di righe: la condizione su ROWNUM diventa LIMIT in fondo alla query (solo se non c\'è ORDER BY).', false);
      regola('rownum', 'manuale', 'ROWNUM da riscrivere', 'ROWNUM con ORDER BY, in UNION o in condizioni diverse da "ROWNUM <= n" cambia significato: va riscritto a mano (LIMIT, ROW_NUMBER()).');
      regola('rowid', 'manuale', 'ROWID', 'In PostgreSQL l\'equivalente è ctid, ma non è stabile: meglio usare una chiave vera.');
      regola('sequenza', 'auto', 'sequenza.NEXTVAL → nextval()', 'In PostgreSQL si usa nextval(\'sequenza\') / currval(\'sequenza\').');
      regola('instr', 'auto', 'INSTR → STRPOS', 'INSTR a due argomenti equivale a STRPOS.');
      regola('instr-altro', 'manuale', 'INSTR con posizione o occorrenza', 'INSTR con 3 o 4 argomenti non ha un equivalente diretto.');
      regola('add-months', 'auto', 'ADD_MONTHS → INTERVAL', 'ADD_MONTHS(d, n) diventa d + n * INTERVAL \'1 month\'.');
      regola('listagg', 'auto', 'LISTAGG → STRING_AGG', 'Aggregazione di stringhe: LISTAGG(x, sep) WITHIN GROUP (ORDER BY …) diventa STRING_AGG(x, sep ORDER BY …).');
      regola('listagg-altro', 'manuale', 'LISTAGG da riscrivere', 'LISTAGG senza WITHIN GROUP o con ON OVERFLOW non si converte automaticamente.');
      regola('join-oracle', 'manuale', 'Join con (+)', 'La sintassi (+) non esiste in PostgreSQL: va riscritta con LEFT/RIGHT JOIN … ON.');
      regola('gerarchica', 'manuale', 'CONNECT BY / START WITH', 'Query gerarchica: in PostgreSQL si riscrive con una CTE ricorsiva (WITH RECURSIVE).');
      regola('funzione-oracle', 'manuale', 'Funzione specifica Oracle', 'Funzione senza equivalente diretto in PostgreSQL.');
      regola('hint', 'info', 'Hint dell\'ottimizzatore', 'Gli hint /*+ … */ vengono ignorati da PostgreSQL (restano come commento).');
      regola('stringa-vuota', 'info', 'Stringa vuota', 'In Oracle \'\' equivale a NULL; in PostgreSQL no: i confronti e le concatenazioni possono dare risultati diversi.');
      regola('substr-zero', 'info', 'SUBSTR con posizione 0', 'In Oracle la posizione 0 vale 1; in PostgreSQL no: il risultato cambia.');
      regola('identificatori', 'info', 'Nomi tra virgolette', 'Oracle e PostgreSQL trattano diversamente maiuscole e virgolette negli identificatori: i nomi tra virgolette vanno verificati.');
      regola('tipi', 'auto', 'Tipi di dato Oracle → PostgreSQL', 'VARCHAR2→VARCHAR, NUMBER→NUMERIC, CLOB→TEXT, BLOB→BYTEA.');
      regola('date-con-ora', 'info', 'DATE di Oracle', 'In Oracle DATE contiene anche l\'ora; in PostgreSQL DATE no (si usa TIMESTAMP).');
      regola('plsql', 'manuale', 'Blocco procedurale', 'PL/SQL va riscritto a mano in PL/pgSQL.');
      regola('merge', 'info', 'MERGE', 'MERGE esiste in PostgreSQL solo dalla versione 15.');

      const KEEPFN = {REGEXP_LIKE: 'usa l\'operatore ~ (o ~*)', REGEXP_SUBSTR: 'usa SUBSTRING(testo FROM pattern) o regexp_matches', MEDIAN: 'usa PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY …)', BITAND: 'usa l\'operatore &', SYS_GUID: 'usa gen_random_uuid()', WM_CONCAT: 'usa STRING_AGG', LNNVL: 'riscrivi la condizione con IS NULL / NOT', SYS_CONTEXT: 'usa le funzioni current_setting / current_user', USERENV: 'usa le funzioni current_setting / current_user', DUMP: 'nessun equivalente', XMLAGG: 'usa XMLAGG di PostgreSQL con attenzione ai tipi'};
      /* ROWNUM a livello di SELECT */
      res.statements.forEach(({node}) => eachSel(node, false, (sel, inSet) => {
        if(!sel.where) return;
        const L = sel.where.list, rn = L.filter(c => { for(let i = c.lo; i < c.hi; i++) if(kw(i) === 'ROWNUM') return true; return false; });
        if(!rn.length) return;
        const c = rn[0], k = L.indexOf(c);
        const simple = rn.length === 1 && c.hi - c.lo === 3 && kw(c.lo) === 'ROWNUM' && isNum(c.lo + 2) && (isOp(c.lo + 1, '<=') || isOp(c.lo + 1, '<') || isOp(c.lo + 1, '='));
        let n = simple ? parseInt(T[c.lo + 2].v, 10) : null;
        if(simple && isOp(c.lo + 1, '<')) n -= 1;
        if(simple && isOp(c.lo + 1, '=') && n !== 1) n = null;
        if(simple && n != null && n >= 0 && !sel.order.length && !inSet && !sel.limit && sel.whereFrom != null){
          const ed = [];
          if(L.length === 1) ed.push({s: T[sel.whereFrom - 2].e, e: T[c.hi - 1].e, t: ''});
          else if(k < L.length - 1) ed.push({s: T[c.lo].s, e: T[L[k + 1].lo].s, t: ''});
          else ed.push({s: T[L[k - 1].hi - 1].e, e: T[c.hi - 1].e, t: ''});
          ed.push({s: T[sel.hi - 1].e, e: T[sel.hi - 1].e, t: ' LIMIT ' + n});
          for(let i = c.lo; i < c.hi; i++) consumed.add(i);
          voce('rownum-limit', 'auto', sel.whereFrom - 1, sel.hi - 1, 'La condizione «' + txt(c.lo, c.hi) + '» diventa LIMIT ' + n + ' in fondo alla query.', ed);
        }
      }));
      for(let i = 0; i < T.length; i++){
        const t = T[i]; if(consumed.has(i)) continue;
        if(t.t === 'str' && t.v === "''") { voce('stringa-vuota', 'info', i, i, 'Il valore \'\' in Oracle è NULL.'); continue; }
        if(isP(i, '(') && T[i + 1] && T[i + 1].v === '+' && isP(i + 2, ')')){ voce('join-oracle', 'manuale', Math.max(0, i - 3), i + 2, 'Riscrivi il join con LEFT/RIGHT JOIN … ON: la tabella dal lato (+) è quella opzionale.'); i += 2; continue; }
        if(t.t === 'qid' && /[A-Z\s]/.test(t.v) && !voci.some(v => v.code === 'identificatori')) { voce('identificatori', 'info', i, i, 'Nome tra virgolette: ' + t.v); continue; }
        if(t.t !== 'id') continue;
        const u = t.u, nx = isP(i + 1, '('), pd = isP(i - 1, '.');
        if(u === 'DUAL' && kw(i - 1) === 'FROM' && !pd){
          const al = T[i + 1] && T[i + 1].t === 'id' && !ALIAS_STOP.has(T[i + 1].u) && !['UNION', 'INTERSECT', 'MINUS', 'EXCEPT'].includes(T[i + 1].u);
          if(al || i < 2) voce('dual-altro', 'manuale', i - 1, i + (al ? 1 : 0), 'Riscrivi senza DUAL.');
          else voce('from-dual', 'auto', i - 1, i, 'FROM DUAL si toglie.', [{s: T[i - 2].e, e: T[i].e, t: ''}]);
          continue;
        }
        if(u === 'MINUS' && !pd && (kw(i + 1) === 'SELECT' || isP(i + 1, '('))){ voce('minus', 'auto', i, i, 'MINUS diventa EXCEPT.', [tokE(i, 'EXCEPT')]); continue; }
        if(u === 'ROWNUM' && !pd){ voce('rownum', 'manuale', i, i + 2, 'ROWNUM va riscritto con LIMIT o ROW_NUMBER(); con ORDER BY il significato cambia (in Oracle ROWNUM è applicato prima dell\'ordinamento).'); continue; }
        if(u === 'ROWID' && !pd){ voce('rowid', 'manuale', i, i, 'Sostituisci con una chiave della tabella (ctid non è stabile).'); continue; }
        if(u === 'SYSTIMESTAMP' && !pd){ voce('systimestamp', 'auto', i, i, 'SYSTIMESTAMP diventa CURRENT_TIMESTAMP.', [tokE(i, 'CURRENT_TIMESTAMP')]); continue; }
        if(u === 'SYSDATE' && !pd){
          const o = T[i + 1];
          if(o && o.t === 'op' && (o.v === '+' || o.v === '-')){
            const nxt2 = T[i + 3];
            if(isNum(i + 2) && /^\d+$/.test(T[i + 2].v) && !(nxt2 && nxt2.t === 'op' && ['*', '/'].includes(nxt2.v))){
              voce('sysdate-giorni', 'auto', i, i + 2, 'SYSDATE ' + o.v + ' ' + T[i + 2].v + ' (giorni) diventa NOW() ' + o.v + ' INTERVAL.', [rng(i, i + 2, 'NOW() ' + o.v + " INTERVAL '" + T[i + 2].v + " days'")]);
              for(let z = i; z <= i + 2; z++) consumed.add(z);
              continue;
            }
            voce('sysdate-calcolo', 'manuale', i, i + 3, 'Riscrivi il calcolo con INTERVAL (es. NOW() - INTERVAL \'1 day\').');
          }
          voce('sysdate', 'auto', i, i, 'SYSDATE diventa NOW().', [tokE(i, 'NOW()')]); continue;
        }
        if((u === 'NEXTVAL' || u === 'CURRVAL') && pd){
          let st = i - 2; while(isP(st - 1, '.') && isId(st - 2)) st -= 2;
          if(isId(st) && st <= i - 2){ voce('sequenza', 'auto', st, i, 'Diventa ' + (u === 'NEXTVAL' ? 'nextval' : 'currval') + '(\'' + txt(st, i - 1) + '\').', [rng(st, i, (u === 'NEXTVAL' ? 'nextval' : 'currval') + "('" + txt(st, i - 1) + "')")]); }
          continue;
        }
        if(u === 'KEEP' && isP(i + 1, '(') && kw(i + 2) === 'DENSE_RANK'){ voce('funzione-oracle', 'manuale', i, i + 3, 'Aggregato KEEP (DENSE_RANK …): riscrivi con una finestra o DISTINCT ON.'); continue; }
        if((u === 'PIVOT' || u === 'UNPIVOT') && isP(i + 1, '(')){ voce('funzione-oracle', 'manuale', i, i + 2, u + ': riscrivi con aggregati condizionati (FILTER / CASE).'); continue; }
        if(u === 'CONNECT' && kw(i + 1) === 'BY'){ voce('gerarchica', 'manuale', i, i + 3, 'Riscrivi con WITH RECURSIVE.'); continue; }
        if(!nx) continue;
        const A = argsOf(i + 1); if(!A) continue;
        if(u === 'NVL' && A.n === 2){ voce('nvl', 'auto', i, A.close, 'NVL diventa COALESCE.', [tokE(i, 'COALESCE')]); continue; }
        if(u === 'NVL2' && A.n === 3){
          voce('nvl2', 'auto', i, A.close, 'NVL2(a, b, c) diventa CASE WHEN a IS NOT NULL THEN b ELSE c END.', [rng(i, i + 1, 'CASE WHEN ('), cm(A.commas[0], ') IS NOT NULL THEN '), cm(A.commas[1], ' ELSE '), tokE(A.close, ' END')]);
          continue;
        }
        if(u === 'DECODE' && A.n >= 3){
          const args = []; let s0 = A.open + 1; A.commas.concat([A.close]).forEach(e => { args.push([s0, e]); s0 = e + 1; });
          const nullSearch = args.some((a, k) => k >= 1 && k % 2 === 1 && k + 1 <= args.length - 1 && a[1] - a[0] === 1 && kw(a[0]) === 'NULL');
          if(nullSearch){ voce('decode-null', 'manuale', i, A.close, 'DECODE confronta anche i NULL: riscrivi con IS NULL / IS NOT DISTINCT FROM.'); continue; }
          const n = args.length, ed = [rng(i, i + 1, 'CASE ')];
          A.commas.forEach((c, k) => {
            if(k === 0) ed.push(cm(c, ' WHEN '));
            else if(k % 2 === 1) ed.push(cm(c, ' THEN '));
            else ed.push(cm(c, (n % 2 === 0 && k === n - 2) ? ' ELSE ' : ' WHEN '));
          });
          ed.push(tokE(A.close, ' END'));
          voce('decode', 'auto', i, A.close, 'DECODE diventa CASE espressione WHEN … THEN … ELSE … END.', ed);
          continue;
        }
        if(u === 'TRUNC' && A.n === 1 && A.close - A.open === 2 && kw(A.open + 1) === 'SYSDATE'){
          consumed.add(A.open + 1);
          voce('trunc-sysdate', 'auto', i, A.close, 'TRUNC(SYSDATE) diventa CURRENT_DATE.', [rng(i, A.close, 'CURRENT_DATE')]); continue;
        }
        if(u === 'TRUNC' && (A.n === 1 || A.n === 2)){ voce('trunc-data', 'info', i, A.close, 'Se l\'argomento è una data usa DATE_TRUNC(\'day\', …) o ::date.'); continue; }
        if(u === 'INSTR'){
          if(A.n === 2) voce('instr', 'auto', i, A.close, 'INSTR(a, b) diventa STRPOS(a, b).', [tokE(i, 'STRPOS')]);
          else voce('instr-altro', 'manuale', i, A.close, 'INSTR con posizione/occorrenza: riscrivi con POSITION/SUBSTRING.');
          continue;
        }
        if(u === 'ADD_MONTHS' && A.n === 2){
          voce('add-months', 'auto', i, A.close, 'ADD_MONTHS(d, n) diventa (d + (n) * INTERVAL \'1 month\').', [rng(i, i + 1, '('), {s: T[A.commas[0]].s, e: T[A.commas[0] + 1].s, t: ' + ('}, tokE(A.close, ") * INTERVAL '1 month')")]);
          continue;
        }
        if(u === 'LISTAGG'){
          const c = A.close;
          let ovf = false; for(let z = A.open + 1; z < c; z++) if(kw(z) === 'OVERFLOW') ovf = true;
          if(!ovf && kw(c + 1) === 'WITHIN' && kw(c + 2) === 'GROUP' && isP(c + 3, '(') && A.n === 2){
            voce('listagg', 'auto', i, P[c + 3] != null ? P[c + 3] : c + 3, 'LISTAGG … WITHIN GROUP (ORDER BY …) diventa STRING_AGG(… ORDER BY …).', [tokE(i, 'STRING_AGG'), rng(c, c + 3, ' ')]);
          } else voce('listagg-altro', 'manuale', i, c, 'Riscrivi con STRING_AGG(testo, separatore ORDER BY …).');
          continue;
        }
        if(u === 'SUBSTR' && A.n >= 2 && isNum(A.commas[0] + 1) && T[A.commas[0] + 1].v === '0' && (A.commas[0] + 2 === A.close || isP(A.commas[0] + 2, ','))){ voce('substr-zero', 'info', i, A.close, 'Con posizione 0 Oracle parte dal primo carattere.'); continue; }
        if(KEEPFN[u] !== undefined && KEEPFN[u]){ voce('funzione-oracle', 'manuale', i, A.close, u + ': ' + KEEPFN[u] + '.'); continue; }
      }
      /* tipi di dato nelle istruzioni CREATE */
      if(isCreate){
        const MAP = {VARCHAR2: 'VARCHAR', NVARCHAR2: 'VARCHAR', NUMBER: 'NUMERIC', CLOB: 'TEXT', NCLOB: 'TEXT', BLOB: 'BYTEA'};
        T.forEach((t, i) => {
          if(t.t !== 'id' || isP(i - 1, '.')) return;
          if(MAP[t.u]) voce('tipi', 'auto', i, i, t.u + ' diventa ' + MAP[t.u] + '.', [tokE(i, MAP[t.u])]);
          else if(t.u === 'DATE' && T[i - 1] && T[i - 1].t === 'id') voce('date-con-ora', 'info', i, i, 'Valuta TIMESTAMP se serve l\'ora.');
        });
      }
      if(res.warnings.some(w => w.code === 'blocco-plsql')) voce('plsql', 'manuale', 0, 0, 'Riscrivi il blocco in PL/pgSQL.');
      if(res.statements.some(s => s.node.type === 'dml' && s.node.kind === 'merge')) voce('merge', 'info', 0, 0, 'Verifica la versione di PostgreSQL (MERGE dalla 15).');
      const hm = /\/\*\+[\s\S]*?\*\//.exec(sql);
      if(hm){ voci.push({code: 'hint', lvl: 'info', titolo: META.hint.titolo, msg: 'Hint presente: ' + short(hm[0], 60), pos: hm.index, riga: lineOf(hm.index), estratto: short(hm[0], 90), edits: null, prima: null, dopo: null}); }
    }

    if(DA === 'postgresql' && TO === 'oracle'){
      regola('coalesce', 'auto', 'COALESCE → NVL', 'Facoltativa: Oracle supporta già COALESCE. NVL valuta sempre entrambi gli argomenti (COALESCE no).', true);
      regola('now', 'auto', 'NOW() → SYSDATE', 'Data e ora corrente: in Oracle SYSDATE (o CURRENT_TIMESTAMP).');
      regola('limit', 'auto', 'LIMIT/OFFSET → FETCH FIRST', 'Richiede Oracle 12c o superiore: LIMIT n OFFSET m diventa OFFSET m ROWS FETCH FIRST n ROWS ONLY.');
      regola('limit-altro', 'manuale', 'LIMIT / OFFSET da riscrivere', 'LIMIT con espressioni, ALL oppure OFFSET prima di LIMIT: da riscrivere a mano.');
      regola('except', 'auto', 'EXCEPT → MINUS', 'Oracle precedente alla 21c usa MINUS al posto di EXCEPT.');
      regola('select-senza-from', 'auto', 'SELECT senza FROM → FROM DUAL', 'In Oracle ogni SELECT richiede una tabella: si aggiunge FROM DUAL.');
      regola('select-senza-from-altro', 'manuale', 'SELECT senza FROM con clausole', 'Aggiungi FROM DUAL nel punto giusto.');
      regola('string-agg', 'auto', 'STRING_AGG → LISTAGG', 'STRING_AGG(x, sep ORDER BY …) diventa LISTAGG(x, sep) WITHIN GROUP (ORDER BY …).');
      regola('string-agg-altro', 'manuale', 'STRING_AGG da riscrivere', 'STRING_AGG con argomenti non standard: da riscrivere a mano.');
      regola('cast', 'auto', ':: → CAST', 'Il cast con :: diventa CAST(x AS tipo) con il tipo Oracle corrispondente.');
      regola('cast-altro', 'manuale', 'Cast con :: non convertibile', 'Tipo senza equivalente diretto o operando complesso: da riscrivere a mano.');
      regola('date-trunc', 'auto', 'DATE_TRUNC → TRUNC', 'DATE_TRUNC(\'day\'|\'month\'|\'year\', x) diventa TRUNC(x[, \'MM\'|\'YYYY\']).');
      regola('date-trunc-altro', 'manuale', 'DATE_TRUNC con altra unità', 'Altre unità non hanno un equivalente diretto.');
      regola('strpos', 'auto', 'STRPOS → INSTR', 'STRPOS(a, b) equivale a INSTR(a, b).');
      regola('recursive', 'auto', 'WITH RECURSIVE → WITH', 'In Oracle le CTE ricorsive non usano la parola RECURSIVE.');
      regola('tipi', 'auto', 'Tipi di dato PostgreSQL → Oracle', 'VARCHAR→VARCHAR2, INTEGER→NUMBER(10), BIGINT→NUMBER(19), NUMERIC→NUMBER, TEXT→CLOB, BYTEA→BLOB.');
      regola('tipo-altro', 'manuale', 'Tipo di dato senza equivalente', 'SERIAL, BOOLEAN, UUID, JSON, array: da riscrivere a mano.');
      regola('ilike', 'manuale', 'ILIKE', 'Oracle non ha ILIKE: usa UPPER(a) LIKE UPPER(b).');
      regola('distinct-on', 'manuale', 'DISTINCT ON', 'Riscrivi con ROW_NUMBER() OVER (PARTITION BY …) = 1.');
      regola('returning', 'manuale', 'RETURNING', 'In Oracle serve RETURNING … INTO in un blocco PL/SQL.');
      regola('on-conflict', 'manuale', 'ON CONFLICT', 'Riscrivi con MERGE.');
      regola('filter', 'manuale', 'FILTER (WHERE …)', 'Riscrivi l\'aggregato con CASE WHEN dentro la funzione.');
      regola('regex', 'manuale', 'Operatori di espressioni regolari', 'Gli operatori ~ ~* !~ vanno riscritti con REGEXP_LIKE.');
      regola('json', 'manuale', 'Operatori JSON / array', 'Operatori ->, ->>, #>, @> e funzioni su array: da riscrivere con JSON_VALUE / JSON_QUERY o tabelle.');
      regola('funzione-pg', 'manuale', 'Funzione specifica PostgreSQL', 'Funzione senza equivalente diretto in Oracle.');
      regola('stringa-vuota', 'info', 'Stringa vuota', 'In PostgreSQL \'\' non è NULL; in Oracle sì: i confronti e le concatenazioni possono dare risultati diversi.');
      regola('booleani', 'info', 'TRUE / FALSE', 'Oracle (prima della 23c) non ha il tipo booleano in SQL: usa 1/0 o \'Y\'/\'N\'.');
      regola('intervallo', 'info', 'INTERVAL', 'La sintassi degli intervalli è diversa (INTERVAL \'1\' DAY).');
      regola('lateral', 'info', 'LATERAL', 'Disponibile in Oracle dalla 12c.');
      regola('stringa-dollaro', 'manuale', 'Stringhe $$ / E\'\'', 'Le stringhe tra dollari o con prefisso E non esistono in Oracle.');
      regola('identificatori', 'info', 'Nomi tra virgolette', 'Oracle e PostgreSQL trattano diversamente maiuscole e virgolette negli identificatori: i nomi tra virgolette vanno verificati.');
      regola('plsql', 'manuale', 'Blocco procedurale', 'PL/pgSQL va riscritto a mano in PL/SQL.');

      const PGFN = new Set('GENERATE_SERIES UNNEST ARRAY_AGG ARRAY_LENGTH ARRAY_TO_STRING STRING_TO_ARRAY JSONB_BUILD_OBJECT JSON_BUILD_OBJECT TO_JSONB TO_JSON JSONB_AGG JSON_AGG JSONB_EXTRACT_PATH REGEXP_MATCHES AGE GREATEST_NULL DATE_PART ISFINITE NEXTVAL CURRVAL'.split(' '));
      const castEnd = {};
      const TYMAP = {TEXT: 'VARCHAR2(4000)', VARCHAR: 'VARCHAR2(4000)', INT: 'NUMBER(10)', INTEGER: 'NUMBER(10)', INT4: 'NUMBER(10)', SMALLINT: 'NUMBER(5)', BIGINT: 'NUMBER(19)', INT8: 'NUMBER(19)', NUMERIC: 'NUMBER', DECIMAL: 'NUMBER', REAL: 'BINARY_FLOAT', FLOAT4: 'BINARY_FLOAT', FLOAT: 'BINARY_DOUBLE', FLOAT8: 'BINARY_DOUBLE', DATE: 'DATE', TIMESTAMP: 'TIMESTAMP', TIMESTAMPTZ: 'TIMESTAMP WITH TIME ZONE', CHAR: 'CHAR'};
      /* SELECT senza FROM, LIMIT/OFFSET */
      res.statements.forEach(({node}) => eachSel(node, false, (sel) => {
        if(!sel.sources.length && sel.items.length && !sel.unknown && kw(sel.lo) === 'SELECT'){
          if(sel.where || sel.group.length || sel.order.length || sel.having || sel.limit) voce('select-senza-from-altro', 'manuale', sel.lo, sel.hi - 1, 'Aggiungi FROM DUAL subito dopo l\'elenco delle colonne.');
          else voce('select-senza-from', 'auto', sel.lo, sel.hi - 1, 'Si aggiunge FROM DUAL.', [{s: T[sel.hi - 1].e, e: T[sel.hi - 1].e, t: ' FROM DUAL'}]);
        }
        ownTok(sel, i => {
          if(kw(i) !== 'LIMIT') return;
          const okn = T[i + 1] && (T[i + 1].t === 'num' || T[i + 1].t === 'param');
          if(!okn){ voce('limit-altro', 'manuale', i, i + 1, 'Riscrivi con FETCH FIRST n ROWS ONLY.'); consumed.add(i); return; }
          let last = i + 1, off = '';
          if(kw(last + 1) === 'OFFSET' && T[last + 2] && (T[last + 2].t === 'num' || T[last + 2].t === 'param')){ off = 'OFFSET ' + T[last + 2].v + ' ROWS '; last += 2; if(kw(last + 1) === 'ROW' || kw(last + 1) === 'ROWS') last++; }
          for(let z = i; z <= last; z++) consumed.add(z);
          voce('limit', 'auto', i, last, 'LIMIT diventa FETCH FIRST (Oracle 12c o superiore).', [rng(i, last, off + 'FETCH FIRST ' + T[i + 1].v + ' ROWS ONLY')]);
        });
      }));
      for(let i = 0; i < T.length; i++){
        const t = T[i]; if(consumed.has(i)) continue;
        if(t.t === 'str' && t.v === "''"){ voce('stringa-vuota', 'info', i, i, 'In PostgreSQL \'\' non è NULL.'); continue; }
        if(t.t === 'str' && (/^[eE]'/.test(t.v) || t.v[0] === '$')){ voce('stringa-dollaro', 'manuale', i, i, 'Stringa non supportata da Oracle.'); continue; }
        if(t.t === 'qid' && /[A-Z\s]/.test(t.v) && !voci.some(v => v.code === 'identificatori')){ voce('identificatori', 'info', i, i, 'Nome tra virgolette: ' + t.v); continue; }
        if(t.t === 'op'){
          if(t.v === '::'){
            let st = -1;
            const pv = T[i - 1];
            if(castEnd[i - 1] != null) st = castEnd[i - 1];
            else if(pv && pv.t === 'p' && pv.v === ')'){ const o = P[i - 1]; if(o != null){ st = o; if(isId(o - 1) && T[o - 1].t === 'id' && !SKIP.has(T[o - 1].u) && !OPKW.has(T[o - 1].u)) st = o - 1; } }
            else if(pv && (pv.t === 'id' || pv.t === 'qid')){ st = i - 1; while(isP(st - 1, '.') && isId(st - 2)) st -= 2; }
            else if(pv && (pv.t === 'num' || pv.t === 'str')) st = i - 1;
            let k = i + 1, tn = T[k] && T[k].t === 'id' ? T[k].u : '', end = k, args = '';
            if(tn === 'DOUBLE' && kw(k + 1) === 'PRECISION'){ tn = 'FLOAT8'; end = k + 1; }
            else if(tn === 'CHARACTER' && kw(k + 1) === 'VARYING'){ tn = 'VARCHAR'; end = k + 1; }
            if(tn && isP(end + 1, '(') && P[end + 1] != null){ args = txt(end + 1, P[end + 1] + 1); end = P[end + 1]; }
            const bad = st < 0 || !tn || !TYMAP[tn] || isP(end + 1, '[') || (tn === 'TIMESTAMP' && kw(end + 1) === 'WITH') || (tn === 'TIMESTAMP' && kw(end + 1) === 'WITHOUT');
            if(bad){ voce('cast-altro', 'manuale', Math.max(st, 0), end, 'Riscrivi con CAST(… AS tipo Oracle).'); i = end; continue; }
            let ot = TYMAP[tn];
            if(args){ if(tn === 'VARCHAR') ot = 'VARCHAR2' + args; else if(tn === 'CHAR') ot = 'CHAR' + args; else if(tn === 'NUMERIC' || tn === 'DECIMAL') ot = 'NUMBER' + args; }
            castEnd[end] = st;
            voce('cast', 'auto', st, end, 'Il cast diventa CAST(… AS ' + ot + ').', [ins(st, 'CAST('), rng(i, end, ' AS ' + ot + ')')]);
            continue;
          }
          if(['~', '~*', '!~', '!~*'].includes(t.v)){ voce('regex', 'manuale', i - 1, i + 1, 'Usa REGEXP_LIKE(testo, pattern).'); continue; }
          if(['->', '->>', '#>', '#>>', '@>', '<@', '?|', '?&'].includes(t.v)){ voce('json', 'manuale', i - 1, i + 1, 'Operatore JSON/array senza equivalente diretto.'); continue; }
          continue;
        }
        if(t.t !== 'id') continue;
        const u = t.u, nx = isP(i + 1, '('), pd = isP(i - 1, '.');
        if(u === 'ILIKE' && !pd){ voce('ilike', 'manuale', i - 1, i + 1, 'Riscrivi con UPPER(a) LIKE UPPER(b).'); continue; }
        if(u === 'DISTINCT' && kw(i + 1) === 'ON' && isP(i + 2, '(')){ voce('distinct-on', 'manuale', i, P[i + 2] || i + 2, 'Riscrivi con ROW_NUMBER().'); continue; }
        if(u === 'RETURNING' && !pd){ voce('returning', 'manuale', i, i + 2, 'In Oracle serve RETURNING … INTO.'); continue; }
        if(u === 'CONFLICT' && kw(i - 1) === 'ON'){ voce('on-conflict', 'manuale', i - 1, i + 2, 'Riscrivi con MERGE.'); continue; }
        if(u === 'FILTER' && nx && kw(i + 2) === 'WHERE'){ voce('filter', 'manuale', i - 1, P[i + 1] || i + 2, 'Sposta la condizione in un CASE WHEN dentro l\'aggregato.'); continue; }
        if(u === 'SIMILAR' && kw(i + 1) === 'TO'){ voce('regex', 'manuale', i, i + 2, 'Usa REGEXP_LIKE.'); continue; }
        if(u === 'LATERAL' && !pd){ voce('lateral', 'info', i, i, 'Disponibile dalla 12c.'); continue; }
        if((u === 'TRUE' || u === 'FALSE') && !pd){ voce('booleani', 'info', i, i, 'Usa 1/0 o \'Y\'/\'N\'.'); continue; }
        if(u === 'INTERVAL' && T[i + 1] && T[i + 1].t === 'str'){ voce('intervallo', 'info', i, i + 1, 'Sintassi Oracle: INTERVAL \'n\' DAY.'); continue; }
        if(u === 'ARRAY' && (isP(i + 1, '(') || (T[i + 1] && T[i + 1].v === '['))){ voce('json', 'manuale', i, i + 1, 'Array non supportati in Oracle SQL.'); continue; }
        if(u === 'RECURSIVE' && kw(i - 1) === 'WITH'){ voce('recursive', 'auto', i, i, 'Si toglie RECURSIVE.', [{s: T[i - 1].e, e: T[i].e, t: ''}]); continue; }
        if(u === 'OFFSET' && !pd && !consumed.has(i) && kw(i - 1) !== 'ROWS' && kw(i + 2) !== 'ROWS' && kw(i + 2) !== 'ROW'){ voce('limit-altro', 'manuale', i, i + 1, 'OFFSET senza LIMIT nella forma attesa: riscrivi con OFFSET n ROWS FETCH FIRST … ROWS ONLY.'); continue; }
        if(u === 'EXCEPT' && !pd && (kw(i + 1) === 'SELECT' || isP(i + 1, '('))){ voce('except', 'auto', i, i, 'EXCEPT diventa MINUS (Oracle precedente alla 21c).', [tokE(i, 'MINUS')]); continue; }
        if(!nx) continue;
        const A = argsOf(i + 1); if(!A) continue;
        if(u === 'COALESCE' && A.n === 2){ voce('coalesce', 'auto', i, A.close, 'COALESCE diventa NVL.', [tokE(i, 'NVL')]); continue; }
        if(u === 'NOW' && A.close === i + 2){ voce('now', 'auto', i, A.close, 'NOW() diventa SYSDATE.', [rng(i, A.close, 'SYSDATE')]); continue; }
        if(u === 'STRPOS' && A.n === 2){ voce('strpos', 'auto', i, A.close, 'STRPOS(a, b) diventa INSTR(a, b).', [tokE(i, 'INSTR')]); continue; }
        if(u === 'DATE_TRUNC' && A.n === 2 && T[A.open + 1].t === 'str'){
          const unit = T[A.open + 1].v.replace(/'/g, '').toLowerCase(), c0 = A.commas[0];
          const suf = {day: '', month: ", 'MM'", year: ", 'YYYY'"}[unit];
          if(suf === undefined){ voce('date-trunc-altro', 'manuale', i, A.close, 'Unità «' + unit + '»: riscrivi con TRUNC(x, formato).'); continue; }
          const ed = [tokE(i, 'TRUNC'), {s: T[A.open + 1].s, e: T[c0 + 1].s, t: ''}];
          if(suf) ed.push({s: T[A.close].s, e: T[A.close].s, t: suf});
          voce('date-trunc', 'auto', i, A.close, 'DATE_TRUNC(\'' + unit + '\', x) diventa TRUNC(x' + suf + ').', ed); continue;
        }
        if(u === 'STRING_AGG'){
          let o = -1; for(let z = A.open + 1; z < A.close; z++){ if(isP(z, '(')){ z = P[z] || z; continue; } if(kw(z) === 'ORDER' && kw(z + 1) === 'BY'){ o = z; break; } }
          const comm = A.commas.filter(c => o < 0 || c < o);
          if(comm.length !== 1){ voce('string-agg-altro', 'manuale', i, A.close, 'Riscrivi con LISTAGG(x, sep) WITHIN GROUP (ORDER BY …).'); continue; }
          if(o >= 0) voce('string-agg', 'auto', i, A.close, 'STRING_AGG diventa LISTAGG … WITHIN GROUP (ORDER BY …).', [tokE(i, 'LISTAGG'), {s: T[o - 1].e, e: T[o].e, t: ') WITHIN GROUP (ORDER'}]);
          else voce('string-agg', 'auto', i, A.close, 'STRING_AGG diventa LISTAGG (ordine non specificato).', [tokE(i, 'LISTAGG'), tokE(A.close, ') WITHIN GROUP (ORDER BY NULL)')]);
          continue;
        }
        if(PGFN.has(u)) { voce('funzione-pg', 'manuale', i, A.close, u + ': senza equivalente diretto in Oracle.'); continue; }
      }
      if(isCreate){
        const MAP = {VARCHAR: 'VARCHAR2', TEXT: 'CLOB', BYTEA: 'BLOB', INTEGER: 'NUMBER(10)', INT: 'NUMBER(10)', BIGINT: 'NUMBER(19)', SMALLINT: 'NUMBER(5)', NUMERIC: 'NUMBER', DECIMAL: 'NUMBER'};
        T.forEach((t, i) => {
          if(t.t !== 'id' || isP(i - 1, '.')) return;
          if(MAP[t.u]) voce('tipi', 'auto', i, i, t.u + ' diventa ' + MAP[t.u] + '.', [tokE(i, MAP[t.u])]);
          else if(['SERIAL', 'BIGSERIAL', 'BOOLEAN', 'UUID', 'JSON', 'JSONB'].includes(t.u)) voce('tipo-altro', 'manuale', i, i, t.u + ': nessun equivalente diretto.');
        });
      }
      if(res.warnings.some(w => w.code === 'blocco-plsql')) voce('plsql', 'manuale', 0, 0, 'Riscrivi il blocco in PL/SQL.');
    }

    /* formattazione meccanica (indipendente dal DBMS): parole chiave in maiuscolo */
    regola('maiuscole', 'auto', 'Parole chiave in MAIUSCOLO', 'Correzione solo di formattazione: SELECT, FROM, WHERE… in maiuscolo. Non cambia il significato.', true);
    const KWUP = new Set('SELECT FROM WHERE AND OR NOT IN IS NULL JOIN INNER LEFT RIGHT FULL OUTER CROSS ON AS GROUP BY ORDER HAVING INSERT INTO VALUES UPDATE SET DELETE CREATE ALTER DROP TABLE VIEW INDEX UNION ALL DISTINCT CASE WHEN THEN ELSE END BETWEEN LIKE EXISTS LIMIT OFFSET ASC DESC WITH OVER PARTITION'.split(' '));
    T.forEach((t, i) => {
      if(t.t !== 'id' || t.v === t.u || !KWUP.has(t.u) || isP(i - 1, '.') || isP(i + 1, '.')) return;
      if((t.u === 'LEFT' || t.u === 'RIGHT') && isP(i + 1, '(')) return;
      voce('maiuscole', 'auto', i, i, '', [tokE(i, t.u)]);
    });

    /* raggruppamento per regola */
    const byCode = new Map();
    voci.forEach(v => { const g = byCode.get(v.code) || Object.assign({}, META[v.code], {lvl: v.lvl, n: 0, voci: []}); g.n++; g.voci.push(v); byCode.set(v.code, g); });
    const regole = [...byCode.values()];
    const portab = regole.filter(r => r.code !== 'maiuscole');
    res.compat = {da: DA, a: TO, voci, regole,
      auto: portab.filter(r => r.lvl === 'auto').reduce((s, r) => s + r.n, 0),
      manuale: portab.filter(r => r.lvl === 'manuale').reduce((s, r) => s + r.n, 0),
      info: portab.filter(r => r.lvl === 'info').reduce((s, r) => s + r.n, 0)};
  } catch(err){ res.compat = {da: opts.compat.da, a: opts.compat.a, voci: [], regole: [], auto: 0, manuale: 0, info: 0, errore: String(err && err.message || err)}; }
  }

  /* ---- tipo ed esito ---- */
  const m0 = res.statements[0] && res.statements[0].node;
  if(m0){
    const withC = m0.ctes && m0.ctes.length ? ' con ' + m0.ctes.length + ' CTE' : '';
    res.kind = m0.type === 'dml' ? m0.kind.toUpperCase() + withC : (m0.type === 'setop' ? 'SELECT con UNION' : 'SELECT') + withC;
  }
  res.esito = esito(res);
  return res;
}

function esito(res){
  if(res.empty) return 'vuota';
  const grave = res.warnings.some(w => w.lvl === 'grave'), parz = res.warnings.some(w => w.lvl === 'parz');
  if(grave && !res.objects.length) return 'non analizzata';
  if(grave || parz) return 'incertezze';
  return 'completa';
}
// applica un elenco di sostituzioni {s, e, t} (posizioni nel testo originale); ignora quelle che si sovrappongono
function applyEdits(sqlIn, edits){
  const E = edits.map((e, k) => Object.assign({k}, e)).sort((a, b) => a.s - b.s || a.e - b.e || a.k - b.k);
  let out = '', pos = 0, skipped = 0;
  E.forEach(ed => { if(ed.s < pos){ skipped++; return; } out += sqlIn.slice(pos, ed.s) + ed.t; pos = ed.e; });
  return {text: out + sqlIn.slice(pos), skipped};
}
// suggerimento (solo indicativo) sul tipo di oggetto dal nome
function suggerisciTipo(nome){
  const n = String(nome).split('.').pop();
  return /^(v_|vw_|vista_)|(_v|_vw|_view)$/i.test(n) ? 'vista' : '';
}

const api = {analyze, esito, suggerisciTipo, applyEdits, VERSION};
if(typeof module !== 'undefined' && module.exports) module.exports = api;
return api;
})();
