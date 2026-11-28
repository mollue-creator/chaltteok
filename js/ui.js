// 공통 화면 부품
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(kid));
  return el;
}

const ICON = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  pen: '<path d="M4 20l1-5L16 4l4 4L9 19z"/><path d="M14 6l4 4"/>',
  eraser: '<path d="M8 20h12"/><path d="M4.5 15.5l9-9a2 2 0 0 1 3 0l3 3a2 2 0 0 1 0 3L13 19H8z"/>',
  select: '<path d="M6 3l12 9-6 1-2 6z"/>',
  bubble: '<path d="M4 6a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3h-6l-5 4v-4a3 3 0 0 1-2-3z"/>',
  sticker: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7z"/>',
  stamp: '<circle cx="12" cy="8" r="4.5"/><path d="M4 21c1-5 4.5-7 8-7s7 2 8 7"/>',
  label: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="8" cy="8" r="1.5"/>',
  pose: '<circle cx="12" cy="5" r="2.5"/><path d="M12 8v7M7 11h10M12 15l-4 6M12 15l4 6"/>',
  photo: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="M4 18l5-5 4 4 3-3 4 4"/>',
  undo: '<path d="M8 5L3 10l5 5"/><path d="M3 10h11a6 6 0 0 1 0 12h-3"/>',
  redo: '<path d="M16 5l5 5-5 5"/><path d="M21 10H10a6 6 0 0 0 0 12h3"/>',
  smooth: '<path d="M3 15c3-9 5 6 8-2s5 5 10-5"/>',
  lasso: '<path d="M12 4c5 0 8 2.5 8 5.5S16.5 15 12 15 4 12.5 4 9.5 7 4 12 4z" stroke-dasharray="2.6 2.4"/><path d="M7.5 14c-1.2 2-.3 4 1.8 4 1.6 0 2 1.6 1 3"/>',
  paint: '<path d="M14.5 4.5l5 5-7 7-5-5z"/><path d="M7.5 11.5c-2.5 0-4 1.8-4 4.2 0 1.6-.6 2.8-1.5 3.3 3.2.6 7.4-.4 8.5-3.5"/>',
  paper: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 15h16M10 3v18"/>',
  more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
};
function icon(name) { return `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[name]}</svg>`; }

let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2400);
}

// 모달: 누른 버튼의 값을 Promise로 돌려준다
let modalResolve = null;
function modal({ title, body, buttons, wide, onOpen }) {
  closeModal(null);
  const m = $('#modal'); m.className = 'modal' + (wide ? ' wide' : ''); m.innerHTML = '';
  if (title) m.append(h('h2', {}, title));
  m.append(h('div', { class: 'modal-body' }, body));
  if (buttons && buttons.length) m.append(h('div', { class: 'modal-btns' }, buttons.map(b =>
    h('button', { class: 'btn ' + (b.kind || 'ghost'), onclick: () => closeModal(typeof b.value === 'function' ? b.value() : b.value) }, b.label))));
  $('#modalWrap').hidden = false;
  if (onOpen) onOpen(m);
  return new Promise(res => { modalResolve = res; });
}
function closeModal(v) { $('#modalWrap').hidden = true; if (modalResolve) { const r = modalResolve; modalResolve = null; r(v); } }
function confirmBox(msg, okLabel = '확인', danger = false) {
  return modal({ title: msg, body: [], buttons: [{ label: '취소', value: false }, { label: okLabel, value: true, kind: danger ? 'danger' : 'accent' }] });
}
function promptBox(title, value = '', opt = {}) {
  const inp = opt.multiline ? h('textarea', { class: 'field', rows: opt.rows || 4, placeholder: opt.placeholder || '' }) : h('input', { class: 'field', placeholder: opt.placeholder || '', maxlength: opt.max || 200 });
  inp.value = value;
  return modal({ title, body: [opt.help ? h('p', { class: 'help' }, opt.help) : null, inp], buttons: [{ label: '취소', value: null }, { label: opt.ok || '확인', value: () => inp.value, kind: 'accent' }], onOpen: () => setTimeout(() => inp.focus(), 50) });
}

// 버튼 옆에 뜨는 작은 창
function popover(anchor, node, cls = '') {
  const p = $('#pop'); p.innerHTML = ''; p.className = 'pop ' + cls; p.append(node); p.hidden = false;
  const r = anchor.getBoundingClientRect(), pr = p.getBoundingClientRect();
  let x = r.right + 10, y = r.top;
  if (x + pr.width > innerWidth - 8) { x = Math.max(8, Math.min(r.left, innerWidth - pr.width - 8)); y = r.bottom + 8; }
  if (y + pr.height > innerHeight - 8) y = Math.max(8, innerHeight - pr.height - 8);
  p.style.left = x + 'px'; p.style.top = y + 'px';
  p._anchor = anchor;
}
function closePop() { $('#pop').hidden = true; }
document.addEventListener('pointerdown', e => {
  const p = $('#pop'); if (p.hidden) return;
  if (p.contains(e.target) || (p._anchor && p._anchor.contains(e.target))) return;
  closePop();
}, true);

// 누르는 선택지 묶음
function chips(options, value, onChange, opt = {}) {
  const wrap = h('div', { class: 'chips' });
  const norm = options.map(o => typeof o === 'string' ? { key: o, name: o } : o);
  let val = opt.multi ? [...(value || [])] : value;
  const paint = () => $$('.chip', wrap).forEach((b, i) => b.classList.toggle('on', opt.multi ? val.includes(norm[i].key) : val === norm[i].key));
  norm.forEach(o => wrap.append(h('button', { class: 'chip', onclick: () => {
    if (opt.multi) {
      if (val.includes(o.key)) val = val.filter(v => v !== o.key);
      else { if (opt.max && val.length >= opt.max) val = val.slice(1); val = [...val, o.key]; }
    } else val = (opt.toggle && val === o.key) ? '' : o.key;
    paint(); onChange(val);
  } }, o.name)));
  paint();
  return wrap;
}

async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) {
    const ta = h('textarea', { style: 'position:fixed;opacity:0' }); ta.value = t; document.body.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (_) {}
    document.body.removeChild(ta); return ok;
  }
}

function canvasBlob(c, type = 'image/png', q = 0.92) { return new Promise(res => c.toBlob(res, type, q)); }
function mkCanvas(w, hh) { const c = document.createElement('canvas'); c.width = w; c.height = hh; return c; }
function loadImage(blob) {
  return new Promise((res, rej) => { const im = new Image(); const u = URL.createObjectURL(blob);
    im.onload = () => res(im); im.onerror = () => rej(new Error('그림을 열 수 없어요')); im.src = u; });
}
// 불러온 그림을 캔버스로 (너무 크면 줄인다)
async function blobToCanvas(blob, maxSide = 2048) {
  const im = await loadImage(blob);
  const k = Math.min(1, maxSide / Math.max(im.naturalWidth, im.naturalHeight));
  const c = mkCanvas(Math.round(im.naturalWidth * k), Math.round(im.naturalHeight * k));
  c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  return c;
}

// 파일 여러 개를 공유 창으로 (안 되면 내려받기)
async function shareFiles(items, title) {
  const files = items.map(it => new File([it.blob], it.name, { type: it.blob.type || 'image/png' }));
  if (navigator.canShare && navigator.canShare({ files })) {
    try { await navigator.share({ files, title }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancel'; }
  }
  for (const it of items) {
    const a = h('a', { href: URL.createObjectURL(it.blob), download: it.name, style: 'display:none' });
    document.body.append(a); a.click(); document.body.removeChild(a);
  }
  return 'downloaded';
}

function pickFile(inputId = 'fileInput') {
  return new Promise(res => { const inp = $('#' + inputId); inp.value = ''; inp.onchange = () => res(inp.files[0] || null); inp.click(); });
}

// 제미나이를 손으로 오가는 4단계 카드
function geminiCard(o) {
  const pre = h('pre', { class: 'prompt' });
  const refresh = () => { pre.textContent = o.prompt(); };
  refresh();
  const stepsEl = h('div', { class: 'g-steps' });
  let n = 0;
  const step = (label, btn, note) => stepsEl.append(h('div', { class: 'g-step' }, h('span', { class: 'g-num' }, String(++n)),
    h('div', { class: 'g-main' }, h('div', { class: 'g-label' }, label), note ? h('div', { class: 'g-note' }, note) : null), btn));
  // 첨부 그림은 미리 만들어 둔다 (사파리는 누른 직후에만 공유 창을 허용)
  let attP = null; const getAtt = () => attP || (attP = o.attachments());
  if (o.attachments) setTimeout(() => { getAtt().catch(() => { attP = null; }); }, 0);
  const copy = () => { refresh(); return copyText(o.prompt()); };
  // 누르면 프롬프트가 복사되고 제미나이가 열린다
  const openGemini = () => { copy(); window.open('https://gemini.google.com/app', '_blank', 'noopener'); toast('프롬프트를 복사했어요. 제미나이에 붙여 넣으세요'); };
  if (o.attachments) {
    step(o.attachLabel || '그림 보내기', h('button', { class: 'btn accent', onclick: async () => {
      copy();
      const items = await getAtt();
      if (!items.length) return openGemini();
      const r = await shareFiles(items, '찰떡툰');
      if (r === 'shared') toast('프롬프트도 복사해 뒀어요. 제미나이에 붙여 넣으세요');
      if (r === 'downloaded') toast('그림을 내려받고 프롬프트를 복사했어요');
    } }, '보내기'), o.attachNote || '프롬프트는 자동으로 복사돼요. 공유 창에서 Gemini를 고르고 붙여 넣으면 돼요');
    step('공유 창에 Gemini가 없으면', h('button', { class: 'btn ghost', onclick: openGemini }, '제미나이 열기'), '이미지 저장을 고른 뒤, 여기서 열어 그림을 첨부하고 붙여 넣어요');
  } else {
    step('프롬프트 복사하고 제미나이 열기', h('button', { class: 'btn accent', onclick: openGemini }, '제미나이 열기'), o.geminiNote || '열리면 입력 칸에 붙여 넣기만 하면 돼요');
  }
  if (o.onImport) step(o.importLabel || '결과 불러오기', h('button', { class: 'btn', onclick: async () => {
    const f = await pickFile(); if (!f) return;
    try { await o.onImport(f); } catch (e) { console.error(e); toast(e.message || '불러오지 못했어요'); }
  } }, '불러오기'), (o.attachments && o.geminiNote) || '결과 그림을 사진 앱에 저장한 뒤 불러와요');
  const el = h('div', { class: 'gcard' },
    o.title ? h('h3', {}, o.title) : null, o.desc ? h('p', { class: 'help' }, o.desc) : null,
    stepsEl, h('details', { class: 'prompt-box' }, h('summary', {}, '프롬프트 보기'), pre,
      h('button', { class: 'btn ghost small', style: 'margin-top:8px', onclick: async () => toast(await copy() ? '프롬프트를 복사했어요' : '복사하지 못했어요. 위 글을 길게 눌러 복사하세요') }, '프롬프트만 복사')));
  return { el, refresh };
}

function show(id) { $$('.screen').forEach(s => { s.hidden = s.id !== id; }); closePop(); window.scrollTo(0, 0); }
function fmtDate(t) { const d = new Date(t); return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`; }
