'use strict';
/* ================= Editor ================= */
function afterRender(){
  const ta = $('#sql'); if(!ta) return;
  const gut = $('#gut'), upd = () => { const n = ta.value.split('\n').length; gut.textContent = Array.from({length: n}, (_, i) => i + 1).join('\n'); gut.style.height = ta.clientHeight + 'px'; gut.scrollTop = ta.scrollTop; 
    // MODIFICA #5: Validazione SQL in tempo reale
    const warnings = validateSQL(ta.value);
    const warnDiv = $('#sqlWarnings');
    if(warnDiv){
      if(warnings.length){
        warnDiv.innerHTML = `<div class="sql-warning"><strong>⚠️ Avvisi:</strong>${warnings.map(w => `<div>• ${w}</div>`).join('')}</div>`;
      } else {
        warnDiv.innerHTML = '';
      }
    }
  };
  ta.addEventListener('input', () => { upd(); clearTimeout(diffT); diffT = setTimeout(() => { updateDiff(); updateInt(); }, 150); }); ta.addEventListener('scroll', () => gut.scrollTop = ta.scrollTop);
  ta.addEventListener('keydown', e => {
    if(e.key === 'Tab'){ e.preventDefault(); const s = ta.selectionStart; ta.setRangeText('  ', s, ta.selectionEnd, 'end'); upd(); }
  });
  new ResizeObserver(upd).observe(ta); upd(); updateDiff(); updateInt();
}
const KW = 'select|from|where|and|or|not|in|is|null|join|inner|left|right|full|outer|cross|on|as|group|by|order|having|insert|into|values|update|set|delete|create|alter|drop|table|view|index|union|all|distinct|case|when|then|else|end|between|like|exists|limit|top|offset|asc|desc|with|over|partition|count|sum|avg|min|max|coalesce';
function upperKeywords(s){
  return s.replace(new RegExp(`('(?:[^']|'')*'|--[^\\n]*|/\\*[\\s\\S]*?\\*/)|\\b(${KW})\\b`, 'gi'), (m, lit, kw) => lit ? lit : kw.toUpperCase());
}

