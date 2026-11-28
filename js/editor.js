// 컷 편집기: 낙서 / 완성 두 층, 펜, 도장, 말풍선, 만화 기호, 제미나이 요청, 저장
const Ed = (() => {
  const W = 1080, H = 1350, INK = Art.INK;
  // 색 판: 줄마다 같은 계열을 진한 것부터 연한 것까지
  const PALETTE = [
    [INK, '#4a4a4a', '#8a8a8a', '#c4c4c4', '#ffffff'],
    ['#D7263D', '#FF5C39', '#FF8A65', '#FFB4A2', '#FFE0D6'],
    ['#E0479E', '#FF6FAE', '#FF9EC4', '#FFC7DD', '#FFE6F0'],
    ['#E09400', '#FFB020', '#FFC94D', '#FFE08A', '#FFF3C4'],
    ['#2E8B57', '#4CB050', '#7CC97B', '#B5E3A8', '#E2F5DA'],
    ['#1F5FD1', '#3E8EF7', '#6FB6FF', '#A8D4FF', '#DCEEFF'],
    ['#6A3FC8', '#8F63F0', '#B58CFF', '#D5BEFF', '#EEE5FF'],
    ['#7A4A2A', '#A86B3C', '#C99A6B', '#E3C7A3', '#F5E8D6'],
  ];
  const SIZES = { pen: [3, 6, 10, 16], paint: [24, 44, 80], eraser: [20, 40, 80] };
  const PAPERS = ['#ffffff', '#FBF8F1', '#F6F1E6', '#FFF4E8', '#FFEDEF', '#F2F7EC', '#EAF3FB', '#F1EEFA', '#F4F4F4', '#2A2A2A'];
  const PATTERNS = [{ key: 'none', name: '없음' }, { key: 'grid', name: '모눈' }, { key: 'lines', name: '줄 노트' }, { key: 'dots', name: '점' }];

  let ep = null, idx = 0, mode = 'f', tool = 'pen', color = INK;
  const size = { pen: 6, paint: 44, eraser: 40 };
  let recent = (() => { try { return JSON.parse(localStorage.getItem('recentColors') || '[]'); } catch (_) { return []; } })();
  let ls = null; // 올가미로 고른 것 { idx: 선 번호들, objs: 물체 id들, box, path }
  let smoothing = 5, pressure = true, fingerDraw = false;
  let penSeen = (() => { try { return localStorage.getItem('penSeen') === '1'; } catch (_) { return false; } })();
  let sel = null, act = null, multi = null, lastTap = null;
  const touches = new Map(), hist = new Map(), thumbs = new Map(), fontAsked = new Set();
  let cv, ctx, strokeC, sctx, paintC, pctx, scale = 1, raf = 0, saveTimer = 0, bgAll = true;

  const page = () => ep.pages[idx];
  const layerStrokes = (p = page()) => mode === 's' ? p.sketch : p.strokes;
  const rd = v => Math.round(v * 10) / 10;
  const clone = o => JSON.parse(JSON.stringify(o));
  const hasFinal = p => p.strokes.length > 0 || p.objects.some(o => o.layer === 'f');
  const hasSketch = p => p.sketch.length > 0 || p.objects.some(o => o.layer === 's');

  function newPage() {
    return { id: 'pg_' + uid(), note: '', line: '', opts: { shot: 'auto', emotion: '기본', bg: 'simple', follow: 'layout' }, sketch: [], strokes: [], objects: [] };
  }
  function newEpisode() {
    return { id: 'ep_' + uid(), title: '새 에피소드', created: Date.now(), updated: Date.now(), pages: [newPage()] };
  }

  // ---------- 선 그리기 ----------
  function sw(st, p) { return st.tool !== 'pen' || !st.pr ? st.size : st.size * Math.max(0.35, 0.5 + p); }
  function setup(c, st) {
    c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = c.fillStyle = st.color;
    c.globalCompositeOperation = st.tool === 'eraser' ? 'destination-out' : 'source-over';
  }
  function seg(c, st, k) {
    const P = st.pts; c.beginPath();
    if (k === 1) { c.moveTo(P[0][0], P[0][1]); c.lineTo((P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2); }
    else { const a = P[k - 2], b = P[k - 1], d = P[k]; c.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); c.quadraticCurveTo(b[0], b[1], (b[0] + d[0]) / 2, (b[1] + d[1]) / 2); }
    c.lineWidth = sw(st, P[k - 1][2]); c.stroke();
  }
  function tail(c, st) {
    const P = st.pts, n = P.length;
    if (n === 1) { c.beginPath(); c.arc(P[0][0], P[0][1], sw(st, P[0][2]) / 2, 0, 7); c.fill(); return; }
    c.beginPath(); c.moveTo((P[n - 2][0] + P[n - 1][0]) / 2, (P[n - 2][1] + P[n - 1][1]) / 2); c.lineTo(P[n - 1][0], P[n - 1][1]);
    c.lineWidth = sw(st, P[n - 1][2]); c.stroke();
  }
  const liveCtxs = st => st.tool === 'paint' ? [pctx] : st.tool === 'eraser' ? [sctx, pctx] : [sctx];
  function drawStroke(c, st) {
    setup(c, st);
    for (let k = 1; k < st.pts.length; k++) seg(c, st, k);
    tail(c, st);
    c.globalCompositeOperation = 'source-over';
  }
  // 펜 선은 선 층, 색칠은 그 아래 색 층, 지우개는 두 층 모두에서 지운다
  function drawStrokeTo(lineCtx, paintCtx, st) {
    if (st.tool === 'paint') drawStroke(paintCtx, st);
    else if (st.tool === 'eraser') { drawStroke(lineCtx, st); drawStroke(paintCtx, st); }
    else drawStroke(lineCtx, st);
  }
  function rebuildStrokes() {
    for (const [c, x] of [[strokeC, sctx], [paintC, pctx]]) { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.setTransform(scale, 0, 0, scale, 0, 0); }
    for (const st of layerStrokes()) drawStrokeTo(sctx, pctx, st);
  }
  // 종이색과 무늬
  function drawPaper(c, p) {
    const bg = (mode === 's' && c === ctx) ? null : p.bg;
    c.fillStyle = (bg && bg.color) || '#fff'; c.fillRect(0, 0, W, H);
    const pat = bg && bg.pattern; if (!pat || pat === 'none') return;
    const dark = bg.color === '#2A2A2A';
    c.save(); c.strokeStyle = c.fillStyle = dark ? 'rgba(255,255,255,.16)' : 'rgba(60,50,40,.14)'; c.lineWidth = 2;
    if (pat === 'grid') { c.beginPath(); for (let x = 54; x < W; x += 54) { c.moveTo(x, 0); c.lineTo(x, H); } for (let y = 54; y < H; y += 54) { c.moveTo(0, y); c.lineTo(W, y); } c.stroke(); }
    if (pat === 'lines') { c.beginPath(); for (let y = 120; y < H; y += 72) { c.moveTo(0, y); c.lineTo(W, y); } c.stroke(); }
    if (pat === 'dots') { for (let y = 45; y < H; y += 54) for (let x = 45; x < W; x += 54) { c.beginPath(); c.arc(x, y, 3.2, 0, 7); c.fill(); } }
    c.restore();
  }

  // 잠깐 멈추면 직선·동그라미로 정리
  function fitShape(P) {
    const n = P.length, a = P[0], b = P[n - 1], chord = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, len = 0, pr = 0;
    P.forEach((p, i) => { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); pr += p[2]; if (i) len += Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]); });
    pr /= n; const bw = x1 - x0, bh = y1 - y0, diag = Math.max(bw, bh);
    if (chord > 40) {
      let dev = 0; for (const p of P) dev = Math.max(dev, Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / chord);
      if (dev < Math.max(8, chord * 0.07)) return { name: '직선', pts: [[a[0], a[1], pr], [b[0], b[1], pr]] };
    }
    if (diag > 40 && chord < diag * 0.35 && len > diag * 2) {
      let rx = bw / 2, ry = bh / 2; const cx = x0 + rx, cy = y0 + ry;
      if (Math.abs(rx - ry) / Math.max(rx, ry) < 0.18) rx = ry = (rx + ry) / 2;
      const t0 = Math.atan2((a[1] - cy) / ry, (a[0] - cx) / rx), pts = [];
      for (let i = 0; i <= 72; i++) { const t = t0 + i / 72 * Math.PI * 2; pts.push([rd(cx + rx * Math.cos(t)), rd(cy + ry * Math.sin(t)), pr]); }
      return { name: rx === ry ? '동그라미' : '타원', pts };
    }
    return null;
  }

  // ---------- 물체(도장·말풍선·기호·이름표) ----------
  function ensureFont(o) {
    const font = o.font || 'Gaegu', key = font + '|' + o.text;
    if (fontAsked.has(key) || !document.fonts) return;
    fontAsked.add(key);
    document.fonts.load(`700 20px "${font}"`, o.text || '가').then(requestRender, () => {});
  }
  function drawObj(c, o) {
    if (o.type === 'bubble') { ensureFont(o); Art.drawBubble(c, o); return; }
    if (o.type === 'label') { Art.drawLabel(c, o); return; }
    c.save(); c.translate(o.x + o.w / 2, o.y + o.h / 2);
    if (o.rot) c.rotate(o.rot);
    if (o.flip) c.scale(-1, 1);
    c.translate(-o.w / 2, -o.h / 2);
    if (o.type === 'image') { const im = Img.now(o.imageId); if (im) c.drawImage(im, 0, 0, o.w, o.h); }
    else Art.drawSticker(c, o);
    c.restore();
  }
  const layerObjs = (p, l) => p.objects.filter(o => o.layer === l);
  // 그리는 순서: 그림(도장) → 펜 선 → 말풍선·기호
  function drawOrder(p, l) { const os = layerObjs(p, l); return [os.filter(o => o.type === 'image'), os.filter(o => o.type !== 'image')]; }

  function render() {
    raf = 0; if (!ep) return;
    const p = page(), [imgs, tops] = drawOrder(p, mode);
    ctx.setTransform(scale, 0, 0, scale, 0, 0); drawPaper(ctx, p); imgs.forEach(o => drawObj(ctx, o));
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(paintC, 0, 0); ctx.drawImage(strokeC, 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0); tops.forEach(o => drawObj(ctx, o));
    if (sel) drawSelection(sel);
    if (ls || (act && act.kind === 'lassoDraw')) drawLasso();
  }
  function requestRender() { if (!raf) raf = requestAnimationFrame(render); }

  async function renderPage(p, width, what) {
    const s = width / W, c = mkCanvas(width, Math.round(H * s)), x = c.getContext('2d');
    const l = what === 'sketch' ? 's' : 'f', os = layerObjs(p, l);
    await Promise.all(os.filter(o => o.type === 'image').map(o => Img.get(o.imageId)));
    if (document.fonts) await Promise.all(os.filter(o => o.type === 'bubble').map(o => document.fonts.load(`700 20px "${o.font || 'Gaegu'}"`, o.text || '가').catch(() => {})));
    const sc = mkCanvas(c.width, c.height), sx = sc.getContext('2d'); sx.setTransform(s, 0, 0, s, 0, 0);
    const pc = mkCanvas(c.width, c.height), px = pc.getContext('2d'); px.setTransform(s, 0, 0, s, 0, 0);
    for (const st of (l === 's' ? p.sketch : p.strokes)) drawStrokeTo(sx, px, st);
    x.setTransform(s, 0, 0, s, 0, 0);
    if (l === 'f') drawPaper(x, p); else { x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); }
    os.filter(o => o.type === 'image').forEach(o => drawObj(x, o));
    x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(pc, 0, 0); x.drawImage(sc, 0, 0);
    x.setTransform(s, 0, 0, s, 0, 0); os.filter(o => o.type !== 'image').forEach(o => drawObj(x, o));
    return c;
  }
  const thumbOf = async p => (await renderPage(p, 160, hasFinal(p) || !hasSketch(p) ? 'final' : 'sketch')).toDataURL('image/jpeg', 0.8);

  // 선택 표시와 손잡이
  const canRotate = o => o.type === 'image' || o.type === 'sticker';
  const keepRatio = o => o.type !== 'bubble';
  function handles(o) {
    const cx = o.x + o.w / 2, cy = o.y + o.h / 2, r = o.rot || 0, cos = Math.cos(r), sin = Math.sin(r);
    const at = (lx, ly) => [cx + lx * cos - ly * sin, cy + lx * sin + ly * cos];
    const hs = {};
    if (o.type !== 'label') hs.resize = at(o.w / 2, o.h / 2);
    if (canRotate(o)) hs.rotate = at(0, -o.h / 2 - 56);
    if (o.type === 'bubble' && Art.hasTail(o)) hs.tail = [o.tx, o.ty];
    return hs;
  }
  function drawSelection(o) {
    const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(o.rot || 0);
    ctx.setLineDash([12, 8]); ctx.lineWidth = 3; ctx.strokeStyle = '#2F6BFF'; ctx.strokeRect(-o.w / 2, -o.h / 2, o.w, o.h); ctx.setLineDash([]);
    if (canRotate(o)) { ctx.beginPath(); ctx.moveTo(0, -o.h / 2); ctx.lineTo(0, -o.h / 2 - 56); ctx.stroke(); }
    ctx.restore();
    const hs = handles(o);
    for (const [k, [x, y]] of Object.entries(hs)) {
      ctx.beginPath(); ctx.arc(x, y, 17, 0, 7); ctx.fillStyle = k === 'tail' ? '#FF5C39' : '#fff'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = k === 'tail' ? '#fff' : '#2F6BFF'; ctx.stroke();
    }
  }
  function local(o, x, y) {
    const cx = o.x + o.w / 2, cy = o.y + o.h / 2, r = -(o.rot || 0), dx = x - cx, dy = y - cy;
    return [dx * Math.cos(r) - dy * Math.sin(r), dx * Math.sin(r) + dy * Math.cos(r)];
  }
  function hitObj(x, y) {
    const [imgs, tops] = drawOrder(page(), mode);
    for (const o of [...tops.reverse(), ...imgs.reverse()]) {
      const [lx, ly] = local(o, x, y), pad = o.type === 'label' ? 14 : 6;
      if (Math.abs(lx) <= o.w / 2 + pad && Math.abs(ly) <= o.h / 2 + pad) return o;
    }
    return null;
  }
  function hitHandle(o, x, y) {
    for (const [k, [hx, hy]] of Object.entries(handles(o))) if (Math.hypot(x - hx, y - hy) < 46) return k;
    return null;
  }

  // ---------- 올가미 ----------
  function inPoly(P, x, y) {
    let c = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const [xi, yi] = P[i], [xj, yj] = P[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  function strokeBox(st) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const r = st.size / 2;
    for (const [x, y] of st.pts) { x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); }
    return [x0, y0, x1, y1];
  }
  function lsBox() {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    const add = b => { x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); };
    const L = layerStrokes();
    for (const i of ls.idx) if (L[i] && L[i].tool !== 'eraser') add(strokeBox(L[i]));
    for (const o of lsObjs()) add([o.x, o.y, o.x + o.w, o.y + o.h]);
    if (x0 > x1) for (const i of ls.idx) if (L[i]) add(strokeBox(L[i]));
    ls.box = { x: x0 - 10, y: y0 - 10, w: x1 - x0 + 20, h: y1 - y0 + 20 };
  }
  const lsObjs = () => page().objects.filter(o => ls.objs.includes(o.id));
  // 선은 점의 절반 이상, 물체는 가운데가 올가미 안에 있으면 고른다
  function lsPick(path) {
    requestRender();
    if (path.length < 6) { ls = null; objBar(); return; }
    const L = layerStrokes(), idxs = [];
    L.forEach((st, i) => { const n = st.pts.filter(([x, y]) => inPoly(path, x, y)).length; if (n * 2 >= st.pts.length) idxs.push(i); });
    const objs = layerObjs(page(), mode).filter(o => !o.bg && inPoly(path, o.x + o.w / 2, o.y + o.h / 2)).map(o => o.id);
    if (!idxs.some(i => L[i].tool !== 'eraser') && !objs.length) { ls = null; objBar(); toast('올가미 안에 고를 것이 없어요'); return; }
    ls = { idx: idxs, objs }; lsBox(); objBar();
  }
  function lsHandle() { const b = ls.box; return [b.x + b.w, b.y + b.h]; }
  function lsGrab(x, y) {
    const [hx, hy] = lsHandle(); if (Math.hypot(x - hx, y - hy) < 46) return 'resize';
    const b = ls.box; return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h ? 'move' : null;
  }
  function lsOrig() { const L = layerStrokes(); return { strokes: ls.idx.map(i => L[i]), objs: clone(lsObjs()), box: Object.assign({}, ls.box) }; }
  // 원본에서 새로 계산한다 (선 기록은 바꾸지 않고 새 선으로 갈아 끼워야 실행 취소가 된다)
  function lsApply(orig, f) {
    const L = layerStrokes();
    ls.idx.forEach((i, k) => { const s = orig.strokes[k]; L[i] = Object.assign({}, s, { size: rd(s.size * f.k), pts: s.pts.map(([x, y, pv]) => [rd(f.x(x)), rd(f.y(y)), pv]) }); });
    const os = page().objects;
    for (const o0 of orig.objs) {
      const o = os.find(q => q.id === o0.id); if (!o) continue;
      Object.assign(o, { x: f.x(o0.x), y: f.y(o0.y), w: o0.w * f.k, h: o0.h * f.k });
      if (o0.tx != null) { o.tx = f.x(o0.tx); o.ty = f.y(o0.ty); }
      if (o0.fontSize) o.fontSize = o0.fontSize * f.k;
    }
    const b = orig.box; ls.box = { x: f.x(b.x), y: f.y(b.y), w: b.w * f.k, h: b.h * f.k };
    rebuildStrokes(); requestRender();
  }
  function lsMove(x, y) {
    const a = act, dx = x - a.ox, dy = y - a.oy, b = a.orig.box;
    if (!a.moved) { if (Math.hypot(dx, dy) < 5) return; pushUndo(); a.moved = true; }
    if (a.drag === 'move') lsApply(a.orig, { k: 1, x: v => v + dx, y: v => v + dy });
    else {
      const k = Math.max(0.15, Math.min(8, Math.max((x - b.x) / b.w, (y - b.y) / b.h)));
      lsApply(a.orig, { k, x: v => b.x + (v - b.x) * k, y: v => b.y + (v - b.y) * k });
    }
  }
  function lsRecolor(c) {
    pushUndo(); const L = layerStrokes();
    for (const i of ls.idx) if (L[i] && L[i].tool !== 'eraser') L[i] = Object.assign({}, L[i], { color: c });
    for (const o of lsObjs()) if (o.type === 'sticker') o.color = c;
    rebuildStrokes(); requestRender(); scheduleSave();
  }
  function lsDelete() {
    pushUndo(); const set = new Set(ls.idx), p = page();
    if (mode === 's') p.sketch = p.sketch.filter((_, i) => !set.has(i)); else p.strokes = p.strokes.filter((_, i) => !set.has(i));
    p.objects = p.objects.filter(o => !ls.objs.includes(o.id));
    ls = null; objBar(); rebuildStrokes(); requestRender(); scheduleSave();
  }
  function lsDuplicate() {
    pushUndo(); const L = layerStrokes(), p = page(), d = 40, n0 = L.length, newIds = [];
    for (const i of ls.idx) { const s = L[i]; L.push(Object.assign({}, s, { pts: s.pts.map(([x, y, pv]) => [x + d, y + d, pv]) })); }
    for (const o of lsObjs()) { const c = clone(o); c.id = 'o_' + uid(); c.x += d; c.y += d; if (c.tx != null) { c.tx += d; c.ty += d; } p.objects.push(c); newIds.push(c.id); }
    ls = { idx: ls.idx.map((_, k) => n0 + k), objs: newIds }; lsBox(); objBar(); rebuildStrokes(); requestRender(); scheduleSave();
  }
  function drawLasso() {
    ctx.save(); ctx.setLineDash([12, 8]); ctx.lineWidth = 3; ctx.strokeStyle = '#2F6BFF';
    if (act && act.kind === 'lassoDraw') {
      ctx.beginPath(); act.path.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath();
      ctx.fillStyle = 'rgba(47,107,255,.07)'; ctx.fill(); ctx.stroke();
    }
    if (ls && ls.box) {
      const b = ls.box; ctx.fillStyle = 'rgba(47,107,255,.06)'; ctx.fillRect(b.x, b.y, b.w, b.h); ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.setLineDash([]); const [hx, hy] = lsHandle();
      ctx.beginPath(); ctx.arc(hx, hy, 17, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 4; ctx.stroke();
    }
    ctx.restore();
  }

  // ---------- 실행 취소 ----------
  function H_(p = page()) { if (!hist.has(p.id)) hist.set(p.id, { u: [], r: [] }); return hist.get(p.id); }
  const snap = p => ({ sketch: p.sketch.slice(), strokes: p.strokes.slice(), objects: clone(p.objects), bg: p.bg ? clone(p.bg) : null });
  function pushUndo() { const hh = H_(); hh.u.push(snap(page())); if (hh.u.length > 60) hh.u.shift(); hh.r.length = 0; syncUndo(); }
  function restore(s) { const p = page(); p.sketch = s.sketch; p.strokes = s.strokes; p.objects = s.objects; p.bg = s.bg; sel = null; ls = null; rebuildStrokes(); objBar(); requestRender(); scheduleSave(); syncUndo(); }
  function undo() { const hh = H_(); if (!hh.u.length) return toast('더 되돌릴 것이 없어요'); hh.r.push(snap(page())); restore(hh.u.pop()); }
  function redo() { const hh = H_(); if (!hh.r.length) return; hh.u.push(snap(page())); restore(hh.r.pop()); }

  // ---------- 저장 ----------
  function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(flush, 600); }
  async function flush() {
    clearTimeout(saveTimer); if (!ep) return;
    ep.updated = Date.now(); const e = ep, i = idx, p = e.pages[i];
    await DB.put('episodes', e);
    if (p) { thumbs.set(p.id, await thumbOf(p)); if (ep === e) paintStrip(); }
  }

  // ---------- 화면 맞춤 ----------
  // view.z = 확대 배율(1 = 화면에 꽉 맞춤), view.x/y = 가운데에서 옮긴 거리(화면 px)
  const view = { z: 1, x: 0, y: 0 }, ZMIN = 0.5, ZMAX = 6, MAXPX = 2160;
  let fitW = 300, sharpT = 0;
  function layout() {
    if (!ep) return;
    const st = $('#stage'), aw = st.clientWidth - 28, ah = st.clientHeight - 28;
    fitW = Math.max(120, Math.floor(Math.min(aw, ah * W / H)));
    applyView(true);
  }
  // sharp=false면 CSS만 바꿔 빠르게 따라가고, 손을 떼면 sharp=true로 선명하게 다시 그린다
  function applyView(sharp) {
    const st = $('#stage'), sw_ = st.clientWidth, sh = st.clientHeight;
    view.z = Math.min(ZMAX, Math.max(ZMIN, view.z));
    const cw = fitW * view.z, ch = cw * H / W;
    // 어느 배율에서든 자유롭게 옮기되, 그림이 화면 밖으로 완전히 사라지지는 않게 (100px은 남긴다)
    const lx = Math.max(0, cw / 2 + sw_ / 2 - 100), ly = Math.max(0, ch / 2 + sh / 2 - 100);
    view.x = Math.max(-lx, Math.min(lx, view.x)); view.y = Math.max(-ly, Math.min(ly, view.y));
    cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
    cv.style.left = ((sw_ - cw) / 2 + view.x) + 'px'; cv.style.top = ((sh - ch) / 2 + view.y) + 'px';
    const zl = $('#zoomLabel'); if (zl) zl.textContent = Math.round(view.z * 100) + '%';
    clearTimeout(sharpT);
    if (sharp) sharpen(); else sharpT = setTimeout(sharpen, 180);
  }
  function sharpen() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(Math.min(fitW * view.z * dpr, MAXPX)), ph = Math.round(pw * H / W);
    if (cv.width !== pw) { cv.width = pw; cv.height = ph; strokeC.width = paintC.width = pw; strokeC.height = paintC.height = ph; scale = pw / W; rebuildStrokes(); }
    render();
  }
  // 화면의 한 점(cx, cy: 브라우저 좌표)을 고정한 채로 배율을 바꾼다
  function zoomAt(z, cx, cy, from) {
    const st = $('#stage').getBoundingClientRect(), f = from || { z: view.z, x: view.x, y: view.y, cx, cy };
    const cw0 = fitW * f.z, ch0 = cw0 * H / W;
    const L0 = (st.width - cw0) / 2 + f.x, T0 = (st.height - ch0) / 2 + f.y;
    const u = (f.cx - st.left - L0) / cw0, v = (f.cy - st.top - T0) / ch0;
    view.z = Math.min(ZMAX, Math.max(ZMIN, z));
    const cw = fitW * view.z, ch = cw * H / W;
    view.x = (cx - st.left - u * cw) - (st.width - cw) / 2;
    view.y = (cy - st.top - v * ch) - (st.height - ch) / 2;
    applyView(false);
  }
  function zoomStep(k) { const r = $('#stage').getBoundingClientRect(); zoomAt(view.z * k, r.left + r.width / 2, r.top + r.height / 2); }
  function zoomFit() { view.z = 1; view.x = 0; view.y = 0; applyView(false); }
  function syncUndo() {
    if (!ep) return; const hh = H_();
    const u = $('#btnUndo'), r = $('#btnRedo');
    if (u) u.disabled = !hh.u.length; if (r) r.disabled = !hh.r.length;
  }

  // ---------- 손·펜 입력 ----------
  function pt(e) { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; }
  function cancelDraw() { if (act && act.kind === 'draw') { clearTimeout(act.holdT); act = null; rebuildStrokes(); requestRender(); } }

  function twoTouches() { const [a, b] = [...touches.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; }
  function onDown(e) {
    // 화면 위에 뜬 버튼들을 누른 것은 그림 입력이 아니다
    if (e.target !== cv && e.target.id !== 'stage') return;
    closePop();
    if (e.pointerType === 'pen' && !penSeen) { penSeen = true; try { localStorage.setItem('penSeen', '1'); } catch (_) {} }
    const [x, y] = pt(e);
    if (e.pointerType === 'touch') {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
      try { $('#stage').setPointerCapture(e.pointerId); } catch (_) {}
      if (touches.size >= 2) {
        if (!multi) { const g = twoTouches(); multi = { t: performance.now(), moved: false, n: 2, d0: g.d, from: { z: view.z, x: view.x, y: view.y, cx: g.cx, cy: g.cy } }; }
        multi.n = Math.max(multi.n, touches.size);
        if (act && act.kind === 'draw') cancelDraw(); else act = null;
        return;
      }
    }
    if (act) return;
    try { $('#stage').setPointerCapture(e.pointerId); } catch (_) {}
    // 올가미로 고른 것: 상자 안이나 손잡이를 잡으면 (펜이든 손가락이든) 옮기거나 크기를 바꾼다
    if (ls) {
      const g = lsGrab(x, y);
      if (g) { act = { id: e.pointerId, kind: 'ls', drag: g, ox: x, oy: y, moved: false, orig: lsOrig() }; e.preventDefault(); return; }
      if (!(e.pointerType === 'touch' && penSeen && !fingerDraw && tool === 'lasso')) { ls = null; objBar(); requestRender(); }
    }
    if (tool === 'lasso' && !(e.pointerType === 'touch' && penSeen && !fingerDraw)) {
      sel = null; ls = null; objBar();
      act = { id: e.pointerId, kind: 'lassoDraw', path: [[x, y]] }; requestRender(); e.preventDefault(); return;
    }
    const objMode = tool === 'select' || tool === 'label' || (e.pointerType === 'touch' && penSeen && !fingerDraw);
    if (objMode) startObj(e, x, y); else startDraw(e, x, y);
    e.preventDefault();
  }
  function startObj(e, x, y) {
    let drag = sel ? hitHandle(sel, x, y) : null, o = sel;
    if (!drag) { o = hitObj(x, y); drag = o ? 'move' : null; }
    if (!o) {
      sel = null; objBar(); requestRender();
      if (tool === 'label' && mode === 's') { addLabel(x, y); return; }
      // 빈 곳을 손가락(또는 고르기 도구)으로 끌면 화면을 옮긴다
      act = { id: e.pointerId, kind: 'pan', cx: e.clientX, cy: e.clientY, vx: view.x, vy: view.y };
      return;
    }
    const now = performance.now();
    if (drag === 'move' && lastTap && lastTap.id === o.id && now - lastTap.t < 380 && (o.type === 'bubble' || o.type === 'label')) { lastTap = null; sel = o; editText(o); return; }
    lastTap = { id: o.id, t: now };
    sel = o; act = { id: e.pointerId, kind: 'obj', drag, ox: x, oy: y, start: clone(o), moved: false };
    objBar(); requestRender();
  }
  function moveObj(x, y) {
    const o = sel, s = act.start, dx = x - act.ox, dy = y - act.oy;
    if (!act.moved) { if (Math.hypot(dx, dy) < 5) return; pushUndo(); act.moved = true; }
    const cx = s.x + s.w / 2, cy = s.y + s.h / 2;
    if (act.drag === 'move') { o.x = s.x + dx; o.y = s.y + dy; if (s.tx != null) { o.tx = s.tx + dx; o.ty = s.ty + dy; } }
    else if (act.drag === 'tail') { o.tx = x; o.ty = y; }
    else if (act.drag === 'rotate') { let r = Math.atan2(y - cy, x - cx) + Math.PI / 2; const q = Math.PI / 2, near = Math.round(r / q) * q; if (Math.abs(r - near) < 0.07) r = near; o.rot = r; }
    else if (act.drag === 'resize') {
      const [lx, ly] = local(s, x, y);
      if (keepRatio(o)) { const k = Math.max(Math.abs(lx) / (s.w / 2), Math.abs(ly) / (s.h / 2), 40 / Math.max(s.w, s.h)); o.w = s.w * k; o.h = s.h * k; }
      else { o.w = Math.max(90, Math.abs(lx) * 2); o.h = Math.max(60, Math.abs(ly) * 2); }
      o.x = cx - o.w / 2; o.y = cy - o.h / 2;
    }
    requestRender();
  }
  function startDraw(e, x, y) {
    sel = null; objBar();
    const t = tool === 'eraser' || tool === 'paint' ? tool : 'pen', pv = e.pointerType === 'pen' ? Math.max(0.05, e.pressure || 0.5) : 0.5;
    const st = { tool: t, color, size: size[t], pr: pressure && e.pointerType === 'pen' && t === 'pen', pts: [[rd(x), rd(y), rd(pv)]] };
    act = { id: e.pointerId, kind: 'draw', st, sx: x, sy: y, rx: x, ry: y, hx: x, hy: y, holdT: 0, snapped: false };
    armHold();
  }
  function armHold() {
    clearTimeout(act.holdT);
    const a = act;
    a.holdT = setTimeout(() => {
      if (act !== a || a.snapped || a.st.tool !== 'pen' || a.st.pts.length < 6) return;
      const shape = fitShape(a.st.pts); if (!shape) return;
      a.st.pts = shape.pts; a.snapped = true; rebuildStrokes(); drawStroke(sctx, a.st); requestRender(); toast(shape.name + (shape.name === '동그라미' ? '로' : '으로') + ' 정리했어요');
    }, 520);
  }
  function addPoint(x, y, pv) {
    const a = act, st = a.st, s = st.tool === 'eraser' ? 0 : smoothing * 0.085;
    a.rx = x; a.ry = y;
    a.sx += (x - a.sx) * (1 - s); a.sy += (y - a.sy) * (1 - s);
    const last = st.pts[st.pts.length - 1];
    if (Math.hypot(a.sx - last[0], a.sy - last[1]) < 1.2) return;
    st.pts.push([rd(a.sx), rd(a.sy), rd(pv)]);
    for (const c of liveCtxs(st)) { setup(c, st); seg(c, st, st.pts.length - 1); }
  }
  function onMove(e) {
    if (e.pointerType === 'touch' && touches.has(e.pointerId)) {
      const t = touches.get(e.pointerId); t.x = e.clientX; t.y = e.clientY;
      if (multi && Math.hypot(t.x - t.x0, t.y - t.y0) > 12) multi.moved = true;
      // 두 손가락: 벌리면 확대, 모으면 축소, 같이 움직이면 화면 옮기기
      if (multi && multi.moved && multi.n === 2 && touches.size === 2) { const g = twoTouches(); zoomAt(multi.from.z * g.d / multi.d0, g.cx, g.cy, multi.from); return; }
    }
    if (!act || act.id !== e.pointerId) return;
    if (act.kind === 'pan') { view.x = act.vx + e.clientX - act.cx; view.y = act.vy + e.clientY - act.cy; applyView(false); return; }
    if (act.kind === 'obj') { const [x, y] = pt(e); moveObj(x, y); return; }
    if (act.kind === 'lassoDraw') { const [x, y] = pt(e), l = act.path[act.path.length - 1]; if (Math.hypot(x - l[0], y - l[1]) > 4) { act.path.push([x, y]); requestRender(); } return; }
    if (act.kind === 'ls') { const [x, y] = pt(e); lsMove(x, y); return; }
    if (act.snapped) return;
    const evs = (e.getCoalescedEvents && e.getCoalescedEvents().length) ? e.getCoalescedEvents() : [e];
    for (const ev of evs) { const [x, y] = pt(ev); addPoint(x, y, e.pointerType === 'pen' ? Math.max(0.05, ev.pressure || 0.5) : 0.5); }
    const [x, y] = pt(e);
    if (Math.hypot(x - act.hx, y - act.hy) > 9) { act.hx = x; act.hy = y; armHold(); }
    sctx.globalCompositeOperation = pctx.globalCompositeOperation = 'source-over';
    requestRender();
  }
  function onUp(e) {
    if (e.pointerType === 'touch') {
      touches.delete(e.pointerId);
      if (multi && touches.size === 1 && multi.moved) { // 한 손가락만 남으면 그 손가락으로 계속 옮기기
        multi.n = 9; const [id, t] = [...touches.entries()][0];
        act = { id, kind: 'pan', cx: t.x, cy: t.y, vx: view.x, vy: view.y };
      }
      if (!touches.size && multi) { const m = multi; multi = null; if (m.moved) { if (!act || act.kind !== 'pan') applyView(true); } else if (performance.now() - m.t < 480) (m.n >= 3 ? redo : undo)(); }
    }
    if (!act || act.id !== e.pointerId) return;
    const a = act; act = null;
    if (a.kind === 'pan') { applyView(true); return; }
    if (a.kind === 'obj') { if (a.moved) scheduleSave(); return; }
    if (a.kind === 'lassoDraw') { lsPick(a.path); return; }
    if (a.kind === 'ls') { if (a.moved) scheduleSave(); return; }
    clearTimeout(a.holdT);
    const st = a.st;
    if (e.type === 'pointercancel') { rebuildStrokes(); requestRender(); return; }
    if (!a.snapped) {
      act = a; const pv = st.pts[st.pts.length - 1][2];
      for (let i = 0; i < 4; i++) addPoint(a.rx, a.ry, pv); // 보정으로 뒤처진 끝을 따라잡는다
      act = null; for (const c of liveCtxs(st)) { setup(c, st); tail(c, st); }
    }
    sctx.globalCompositeOperation = pctx.globalCompositeOperation = 'source-over';
    pushUndo(); layerStrokes().push(st); requestRender(); scheduleSave();
  }

  // ---------- 물체 추가 ----------
  function addObj(o, opt = {}) {
    pushUndo();
    const obj = Object.assign({ id: 'o_' + uid(), layer: mode, rot: 0 }, o);
    if (opt.back) page().objects.unshift(obj); else page().objects.push(obj);
    sel = obj; if (tool !== 'label') setTool('select');
    objBar(); requestRender(); scheduleSave();
    return obj;
  }
  function coverRect(iw, ih) { const k = Math.max(W / iw, H / ih), w = iw * k, hh = ih * k; return { x: (W - w) / 2, y: (H - hh) / 2, w, h: hh }; }
  function addStampObj(st) {
    if (st.cat === 'bg') return addObj(Object.assign({ type: 'image', imageId: st.imageId, bg: true, layer: 'f' }, coverRect(st.w, st.h)), { back: true });
    let hh = st.cat === 'face' ? 460 : st.cat === 'prop' ? 300 : 580, w = hh * st.w / st.h;
    if (w > 860) { hh *= 860 / w; w = 860; }
    addObj({ type: 'image', imageId: st.imageId, layer: 'f', x: (W - w) / 2, y: 820 - hh / 2, w, h: hh });
  }
  async function addBubble(kind, preset) {
    const base = { type: 'bubble', layer: 'f', kind, text: '', font: 'Gaegu', fontSize: 54 };
    let o;
    if (preset === 'date') o = Object.assign(base, { kind: 'box', x: 60, y: 60, w: 270, h: 78, text: fmtDate(Date.now()), font: 'Pretendard', fontSize: 40 });
    else if (preset === 'record') o = Object.assign(base, { kind: 'box', x: 90, y: 990, w: 900, h: 280, text: '운동 40분\n스쿼트 30개', align: 'left', fontSize: 52 });
    else if (kind === 'box') o = Object.assign(base, { x: 80, y: 80, w: 560, h: 130 });
    else if (kind === 'none') o = Object.assign(base, { x: 290, y: 160, w: 500, h: 130, fontSize: 64 });
    else o = Object.assign(base, { x: 320, y: 110, w: 440, h: 250, tx: 590, ty: 440 });
    const obj = addObj(o);
    if (!preset) { const ok = await editText(obj); if (!ok && !obj.text) removeObj(obj, true); }
  }
  async function editText(o) {
    let font = o.font || 'Gaegu';
    const isLabel = o.type === 'label';
    const ta = h('textarea', { class: 'field', rows: isLabel ? 1 : 3, placeholder: isLabel ? '이게 무엇인지. 예: 나, 지하철 문' : '대사를 적어요' }); ta.value = o.text || '';
    const r = await modal({ title: isLabel ? `${o.n}번 이름표` : '글자', body: [ta, isLabel ? null : h('div', { class: 'f-row' }, h('label', {}, '글씨'), chips(Art.FONTS, font, v => { font = v; }))],
      buttons: [{ label: '취소', value: null }, { label: '확인', value: 'ok', kind: 'accent' }], onOpen: () => setTimeout(() => ta.focus(), 60) });
    if (r !== 'ok') return false;
    pushUndo(); o.text = ta.value.trim(); if (!isLabel) o.font = font;
    requestRender(); scheduleSave(); return true;
  }
  async function addLabel(x, y) {
    const n = layerObjs(page(), 's').filter(o => o.type === 'label').reduce((m, o) => Math.max(m, o.n), 0) + 1;
    const text = await promptBox(`${n}번 이름표`, '', { placeholder: '이게 무엇인지. 예: 나, 지하철 문, 옆자리 아저씨', max: 30, help: '제미나이가 낙서를 알아보도록 뜻을 붙여요.' });
    if (text == null || !text.trim()) return;
    addObj({ type: 'label', layer: 's', n, text: text.trim(), x: x - 30, y: y - 30, w: 60, h: 60 });
  }
  function removeObj(o, silent) { if (!silent) pushUndo(); const p = page(); p.objects = p.objects.filter(q => q !== o && q.id !== o.id); if (sel && sel.id === o.id) sel = null; objBar(); requestRender(); scheduleSave(); }

  // 고른 물체 위에 뜨는 버튼 줄
  function objBar() {
    const bar = $('#objBar'); bar.innerHTML = '';
    if (ls) {
      const b = (label, fn, cls = '') => h('button', { class: 'btn small ' + cls, onclick: fn }, label);
      bar.append(h('span', { class: 'bar-note' }, '고른 것을 끌어 옮기고, 모서리 동그라미로 크기를 바꿔요'),
        b('색 바꾸기', e => popColor(e.currentTarget, c => lsRecolor(c))), b('복제', lsDuplicate), b('다 고르기 풀기', () => { ls = null; objBar(); requestRender(); }), b('삭제', lsDelete, 'danger'));
      bar.hidden = false; return;
    }
    if (!sel) { bar.hidden = true; return; }
    const o = sel, btn = (label, fn) => h('button', { class: 'btn small', onclick: fn }, label);
    const ch = fn => () => { pushUndo(); fn(); requestRender(); scheduleSave(); };
    const order = to => ch(() => { const p = page(), i = p.objects.indexOf(o); if (i < 0) return; p.objects.splice(i, 1); to === 'front' ? p.objects.push(o) : p.objects.unshift(o); });
    if (o.type === 'bubble' || o.type === 'label') bar.append(btn('글자', () => editText(o)));
    if (o.type === 'bubble') bar.append(btn('가−', ch(() => { o.fontSize = Math.max(22, (o.fontSize || 54) - 6); })), btn('가+', ch(() => { o.fontSize = Math.min(160, (o.fontSize || 54) + 6); })),
      h('button', { class: 'btn small', onclick: e => popover(e.currentTarget, h('div', { class: 'pop-grid cols3' }, Art.BUBBLES.map(b => h('button', { class: 'pop-item', onclick: ch(() => { o.kind = b.key; if (Art.hasTail(o) && o.tx == null) { o.tx = o.x + o.w * 0.6; o.ty = o.y + o.h + 90; } closePop(); }) }, b.name)))) }, '모양'));
    if (o.type === 'image') {
      bar.append(btn('뒤집기', ch(() => { o.flip = !o.flip; })));
      bar.append(btn('화면 채우기', ch(() => { const im = Img.now(o.imageId); if (!im) return; Object.assign(o, coverRect(im.naturalWidth, im.naturalHeight), { rot: 0 }); })));
    }
    if (o.type !== 'label') bar.append(btn('맨 앞', order('front')), btn('맨 뒤', order('back')), btn('복제', () => { const c = clone(o); delete c.bg; c.x += 40; c.y += 40; if (c.tx != null) { c.tx += 40; c.ty += 40; } addObj(c); }));
    bar.append(h('button', { class: 'btn small danger', onclick: () => removeObj(o) }, '삭제'));
    bar.hidden = false;
  }

  // ---------- 도구 막대 ----------
  function setTool(t) { if (t !== tool && ls && t !== 'lasso') { ls = null; objBar(); requestRender(); } tool = t; $$('#toolbar .tool[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t)); paintSizeDot(); }
  function paintSizeDot() {
    const d = $('#toolbar .size-dot'); if (!d) return;
    const s = tool === 'eraser' ? size.eraser / 4 : tool === 'paint' ? size.paint / 3 : size.pen; d.style.width = d.style.height = Math.max(4, Math.min(22, s * 1.4)) + 'px';
    const c = $('#toolbar .color-dot'); if (c) c.style.background = color;
  }
  function buildToolbar() {
    const tb = $('#toolbar'); tb.innerHTML = '';
    const T = (name, ic, title, fn, attrs = {}) => { const b = h('button', Object.assign({ class: 'tool', title, html: icon(ic) + `<span>${name}</span>` }, attrs)); b.addEventListener('click', e => fn(b, e)); tb.append(b); return b; };
    const sep = () => tb.append(h('div', { class: 'sep' }));
    T('펜', 'pen', '펜', () => setTool('pen'), { 'data-tool': 'pen' });
    T('색칠', 'paint', '색칠: 선 아래에 색을 칠해요', () => setTool('paint'), { 'data-tool': 'paint' });
    T('지우개', 'eraser', '지우개', () => setTool('eraser'), { 'data-tool': 'eraser' });
    T('올가미', 'lasso', '둘러싸서 골라 옮기기', () => { setTool('lasso'); toast('옮길 것을 펜으로 빙 둘러싸요'); }, { 'data-tool': 'lasso' });
    T('고르기', 'select', '놓은 것 옮기기', () => setTool('select'), { 'data-tool': 'select' });
    sep();
    tb.append(h('button', { class: 'tool', title: '굵기', onclick: e => popSize(e.currentTarget) }, h('span', { class: 'dot-box' }, h('i', { class: 'size-dot' })), h('span', {}, '굵기')));
    tb.append(h('button', { class: 'tool', title: '색', onclick: e => popColor(e.currentTarget) }, h('span', { class: 'dot-box' }, h('i', { class: 'color-dot' })), h('span', {}, '색')));
    T('보정', 'smooth', '손떨림 보정', b => popSmooth(b));
    sep();
    if (mode === 'f') {
      T('내 도장', 'stamp', '내 캐릭터 도장', b => popStamps(b));
      T('말풍선', 'bubble', '말풍선', b => popBubble(b));
      T('기호', 'sticker', '만화 기호', b => popStickers(b));
      T('사진', 'photo', '그림 불러오기', () => importPhoto());
      T('배경', 'paper', '배경 한번에 넣기', b => popBg(b));
    } else {
      T('이름표', 'label', '낙서에 뜻 붙이기', () => { setTool('label'); toast('낙서 위를 눌러 이름표를 붙이세요'); }, { 'data-tool': 'label' });
      T('막대 인형', 'pose', '막대 인형 놓기', b => popPoses(b));
    }
    if (mode === 'f' && tool === 'label') tool = 'pen';
    setTool(tool);
    $$('#modeSeg button').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
    $('#btnAI').textContent = mode === 's' ? '이 낙서로 요청' : '제미나이로 요청';
  }
  function popSize(a) {
    const key = tool === 'eraser' || tool === 'paint' ? tool : 'pen', px = s => Math.min(34, key === 'pen' ? s * 1.8 : s / 2.4);
    popover(a, h('div', { class: 'pop-row' }, SIZES[key].map(s => h('button', { class: 'pop-size' + (size[key] === s ? ' on' : ''), onclick: () => { size[key] = s; paintSizeDot(); closePop(); } }, h('i', { style: `width:${px(s)}px;height:${px(s)}px` })))));
  }
  function remember(c) {
    recent = [c, ...recent.filter(x => x !== c)].slice(0, 10);
    try { localStorage.setItem('recentColors', JSON.stringify(recent)); } catch (_) {}
  }
  // onPick이 있으면 그 색을 거기에만 쓴다 (올가미로 고른 것 색 바꾸기 등)
  function popColor(a, onPick) {
    const pick = c => {
      closePop(); remember(c);
      if (onPick) return onPick(c);
      color = c; paintSizeDot();
      if (ls) lsRecolor(c);
      else if (sel && sel.type === 'sticker') { pushUndo(); sel.color = c; requestRender(); scheduleSave(); }
      else if (tool !== 'pen' && tool !== 'paint') setTool('pen');
    };
    const sw_ = c => h('button', { class: 'pop-color sm' + (!onPick && color === c ? ' on' : ''), style: `background:${c}`, title: c, onclick: () => pick(c) });
    const custom = h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(color) ? color : '#1a1a1a', class: 'color-input' });
    custom.addEventListener('change', e => pick(e.target.value));
    popover(a, h('div', { class: 'pop-col color-pop' },
      recent.length ? [h('label', { class: 'mini' }, '최근에 쓴 색'), h('div', { class: 'pop-row' }, recent.slice(0, 8).map(sw_))] : null,
      h('div', { class: 'palette' }, PALETTE.flat().map(sw_)),
      h('label', { class: 'pick-own' }, custom, h('span', {}, '다른 색 직접 고르기'))));
  }

  // ---------- 배경 한번에 ----------
  // fn(p)를 대상 컷마다 실행. 컷마다 실행 취소 기록을 남긴다
  async function eachBgPage(fn) {
    if (mode !== 'f') setMode('f');
    const targets = bgAll ? ep.pages : [page()];
    for (const p of targets) { const hh = H_(p); hh.u.push(snap(p)); if (hh.u.length > 60) hh.u.shift(); hh.r.length = 0; fn(p); }
    if (bgAll) ep.bgAll = true;
    sel = null; ls = null; objBar(); syncUndo(); requestRender();
    for (const p of targets) if (p !== page()) thumbs.delete(p.id);
    await flush(); loadThumbs();
    toast(bgAll && ep.pages.length > 1 ? `컷 ${ep.pages.length}장에 모두 넣었어요` : '배경을 바꿨어요');
  }
  const setPaper = patch => eachBgPage(p => { p.bg = Object.assign({ color: '#ffffff', pattern: 'none' }, p.bg, patch); });
  function bgImagePages(img) {
    return eachBgPage(p => {
      p.objects = p.objects.filter(o => !(o.bg && o.layer === 'f'));
      if (img) p.objects.unshift(Object.assign({ id: 'o_' + uid(), type: 'image', layer: 'f', rot: 0, imageId: img.id, bg: true }, coverRect(img.w, img.h)));
    });
  }
  function popBg(a) {
    const cur = page().bg || {}, bgStamps = STAMPS.filter(s => s.cat === 'bg');
    const all = h('input', Object.assign({ type: 'checkbox', onchange: e => { bgAll = e.target.checked; } }, bgAll ? { checked: true } : {}));
    const custom = h('input', { type: 'color', value: cur.color || '#ffffff', class: 'color-input' });
    custom.addEventListener('change', e => { closePop(); setPaper({ color: e.target.value }); });
    popover(a, h('div', { class: 'pop-col bg-pop' },
      h('label', { class: 'check strong' }, all, '모든 컷에 똑같이 넣기'),
      h('label', { class: 'mini' }, '종이 색'),
      h('div', { class: 'pop-row wrap wide' }, PAPERS.map(c => h('button', { class: 'pop-color sm' + ((cur.color || '#ffffff') === c ? ' on' : ''), style: `background:${c}`, onclick: () => { closePop(); setPaper({ color: c }); } })),
        h('label', { class: 'pick-own tiny', title: '다른 색' }, custom)),
      h('label', { class: 'mini' }, '무늬'),
      h('div', { class: 'pop-row' }, PATTERNS.map(pt_ => h('button', { class: 'chip' + ((cur.pattern || 'none') === pt_.key ? ' on' : ''), onclick: () => { closePop(); setPaper({ pattern: pt_.key }); } }, pt_.name))),
      h('label', { class: 'mini' }, '배경 그림'),
      bgStamps.length ? h('div', { class: 'stamp-grid small' }, bgStamps.map(st => h('button', { class: 'stamp bg', onclick: () => { closePop(); bgImagePages({ id: st.imageId, w: st.w, h: st.h }); } }, stampImg(st), h('span', {}, st.name)))) : h('p', { class: 'help' }, '배경 도장이 아직 없어요. 사진이나 제미나이가 그린 배경을 불러와도 돼요.'),
      h('div', { class: 'pop-row' },
        h('button', { class: 'btn small', onclick: async () => { closePop(); const f = await pickFile(); if (!f) return; const ph = await storePhoto(f); bgImagePages(ph); } }, '사진 불러오기'),
        h('button', { class: 'btn small', onclick: () => { closePop(); bgImagePages(null); } }, '배경 그림 빼기'))));
  }
  function popSmooth(a) {
    const val = h('b', {}, String(smoothing));
    popover(a, h('div', { class: 'pop-col' },
      h('label', { class: 'mini' }, '손떨림 보정 ', val),
      h('input', { type: 'range', min: 0, max: 10, value: smoothing, oninput: e => { smoothing = +e.target.value; val.textContent = smoothing; } }),
      h('label', { class: 'check' }, h('input', Object.assign({ type: 'checkbox', onchange: e => { pressure = e.target.checked; } }, pressure ? { checked: true } : {})), '펜슬을 누르는 세기로 굵기 바꾸기'),
      h('label', { class: 'check' }, h('input', Object.assign({ type: 'checkbox', onchange: e => { fingerDraw = e.target.checked; } }, fingerDraw ? { checked: true } : {})), '손가락으로도 그리기 (끄면 펜슬로만 그려져요)'),
      h('p', { class: 'help' }, '선을 긋고 떼지 않은 채 잠깐 멈추면 직선이나 동그라미로 정리돼요. 두 손가락으로 톡 치면 실행 취소예요.')));
  }
  function miniCanvas(draw) { const c = mkCanvas(96, 96), x = c.getContext('2d'); x.scale(0.96, 0.96); draw(x); return c; }
  function popStickers(a) {
    popover(a, h('div', { class: 'pop-grid cols4' }, Object.entries(Art.STICKERS).map(([k, s]) => h('button', { class: 'pop-item', onclick: () => {
      closePop();
      if (s.full) addObj({ type: 'sticker', kind: k, layer: 'f', color, x: -135, y: 0, w: 1350, h: 1350 });
      else addObj({ type: 'sticker', kind: k, layer: 'f', color, x: 455, y: 300, w: 170, h: 170 });
    } }, miniCanvas(x => s.draw(x, INK)), h('span', {}, s.name)))));
  }
  function popPoses(a) {
    popover(a, h('div', { class: 'pop-grid cols4' }, Object.entries(Art.POSES).map(([k, s]) => h('button', { class: 'pop-item', onclick: () => { closePop(); addObj({ type: 'sticker', kind: 'pose_' + k, layer: 's', color: INK, x: 320, y: 440, w: 440, h: 440 }); } },
      miniCanvas(x => Art.drawSticker(x, { kind: 'pose_' + k, w: 100, h: 100, color: INK })), h('span', {}, s.name)))));
  }
  function popBubble(a) {
    const prev = k => miniCanvas(x => Art.drawBubble(x, { kind: k, x: 12, y: 16, w: 76, h: 50, tx: 62, ty: 88, text: k === 'none' ? '가' : '', fontSize: 34 }));
    popover(a, h('div', { class: 'pop-col' },
      h('div', { class: 'pop-grid cols3' }, Art.BUBBLES.map(b => h('button', { class: 'pop-item', onclick: () => { closePop(); addBubble(b.key); } }, prev(b.key), h('span', {}, b.name)))),
      h('label', { class: 'mini' }, '기록툰'),
      h('div', { class: 'pop-row' }, h('button', { class: 'btn small', onclick: () => { closePop(); addBubble('box', 'date'); } }, '오늘 날짜'), h('button', { class: 'btn small', onclick: () => { closePop(); addBubble('box', 'record'); } }, '기록 상자'))));
  }
  function popStamps(a) {
    let cat = (CATS.find(c => STAMPS.some(s => s.cat === c.key)) || CATS[0]).key;
    const box = h('div', { class: 'pop-col stamps-pop' });
    const paint = () => {
      box.innerHTML = '';
      if (!STAMPS.length) { box.append(h('p', { class: 'help' }, '아직 도장이 없어요. 내 캐릭터에서 도장 세트를 먼저 만들어요.'), h('button', { class: 'btn accent', onclick: async () => { closePop(); await flush(); Char.open(5); } }, '도장 만들러 가기')); return; }
      box.append(chips(CATS.filter(c => STAMPS.some(s => s.cat === c.key)), cat, v => { cat = v; paint(); }));
      box.append(h('div', { class: 'stamp-grid small' }, STAMPS.filter(s => s.cat === cat).map(st => h('button', { class: 'stamp' + (st.cat === 'bg' ? ' bg' : ''), onclick: () => { closePop(); addStampObj(st); } }, stampImg(st), h('span', {}, st.name)))));
    };
    paint(); popover(a, box);
  }
  async function importPhoto() {
    const f = await pickFile(); if (!f) return;
    const r = await modal({ title: '이 그림을 어떻게 놓을까요?', body: [], buttons: [{ label: '취소', value: null }, { label: '스티커처럼 놓기', value: 'obj' }, { label: '바탕으로 꽉 채우기', value: 'bg', kind: 'accent' }] });
    if (!r) return;
    const ph = await storePhoto(f);
    if (r === 'bg') setBackground(ph, false);
    else { const hh = 600, w = Math.min(900, hh * ph.w / ph.h); addObj({ type: 'image', imageId: ph.id, layer: 'f', x: (W - w) / 2, y: 400, w, h: w * ph.h / ph.w }); }
  }
  function setBackground(ph, replace) {
    if (mode !== 'f') setMode('f');
    pushUndo(); const p = page();
    p.objects = p.objects.filter(o => !(o.bg && o.layer === 'f'));
    const obj = Object.assign({ id: 'o_' + uid(), type: 'image', layer: 'f', rot: 0, imageId: ph.id, bg: true }, coverRect(ph.w, ph.h));
    p.objects.unshift(obj); sel = null; objBar(); requestRender(); scheduleSave();
  }

  function setMode(m) { mode = m; sel = null; ls = null; act = null; objBar(); buildToolbar(); rebuildStrokes(); requestRender(); }

  // ---------- 제미나이 요청 ----------
  async function openRequest() {
    const p = page(); let tab = 'new', fixText = '';
    const sketchOn = hasSketch(p);
    const body = h('div', { class: 'req' });
    let card = null;
    const refresh = () => { if (card) card.refresh(); scheduleSave(); };
    const onImport = async f => { const ph = await storePhoto(f); closeModal(null); setBackground(ph);
      if (p.line && !p.objects.some(o => o.type === 'bubble')) { addObj({ type: 'bubble', layer: 'f', kind: 'round', text: p.line, font: 'Gaegu', fontSize: 54, x: 320, y: 90, w: 440, h: 250, tx: 590, ty: 420 }); }
      toast('완성 컷으로 놓았어요. 말풍선을 얹어 보세요'); };
    const build = async () => {
      body.innerHTML = '';
      body.append(chips([{ key: 'new', name: '새로 그리기' }, { key: 'fix', name: '방금 그림 고치기' }], tab, v => { tab = v; build(); }));
      if (tab === 'fix') {
        const ta = h('textarea', { class: 'field', rows: 3, placeholder: '예: 표정을 더 당황하게, 배경의 사람들은 빼 줘', oninput: () => { fixText = ta.value; refresh(); } }); ta.value = fixText;
        card = geminiCard({ prompt: () => Prompts.fix(fixText), geminiNote: '방금 그린 그 대화에 이어서 붙여 넣어요', onImport });
        body.append(h('div', { class: 'f-row' }, h('label', {}, '고칠 점'), ta), card.el);
        return;
      }
      const note = h('textarea', { class: 'field', rows: 2, placeholder: '예: 퇴근길 지하철에서 졸다가 내릴 역을 지나친 나', oninput: () => { p.note = note.value; refresh(); } }); note.value = p.note || '';
      const line = h('input', { class: 'field', placeholder: '예: 어… 여기 어디야 (불러온 뒤 말풍선으로 들어가요)', maxlength: 80, oninput: () => { p.line = line.value; scheduleSave(); } }); line.value = p.line || '';
      const row = (label, el) => h('div', { class: 'f-row' }, h('label', {}, label), el);
      body.append(row('상황', note), row('대사', line),
        row('구도', chips(Prompts.SHOTS.map(s => s.key === 'auto' && sketchOn ? { key: 'auto', name: '낙서 그대로' } : s), p.opts.shot, v => { p.opts.shot = v; refresh(); })),
        row('표정', chips(Prompts.EMOTIONS, p.opts.emotion, v => { p.opts.emotion = v; refresh(); })),
        row('배경', chips(Prompts.BGS, p.opts.bg, v => { p.opts.bg = v; refresh(); })));
      if (sketchOn) body.append(row('낙서는', chips(Prompts.FOLLOWS, p.opts.follow, v => { p.opts.follow = v; refresh(); })));
      const att = h('div', { class: 'att-row' });
      if (sketchOn) { const c = await renderPage(p, 200, 'sketch'); c.className = 'att'; att.append(h('figure', {}, c, h('figcaption', {}, '내 낙서'))); }
      if (S.sheetId) att.append(h('figure', {}, idImg(S.sheetId, 'att'), h('figcaption', {}, '캐릭터 시트')));
      body.append(row('첨부', att.children.length ? att : h('p', { class: 'help' }, '첨부할 그림이 없어요. 글로만 요청해요.')));
      if (!sketchOn) body.append(h('p', { class: 'help' }, '낙서 화면에서 대충 그려 두면 배치를 알려 줄 수 있어요. 없어도 글만으로 요청할 수 있어요.'));
      if (!S.sheetId) body.append(h('p', { class: 'help' }, '캐릭터 시트가 없어서 글 설명으로 대신해요. 내 캐릭터에서 시트를 만들면 얼굴이 훨씬 일정해져요.'));
      const labels = layerObjs(p, 's').filter(o => o.type === 'label').sort((a, b) => a.n - b.n);
      card = geminiCard({
        prompt: () => Prompts.cut({ note: p.note, shot: p.opts.shot, emotion: p.opts.emotion, bg: p.opts.bg, follow: p.opts.follow, hasSketch: sketchOn, hasSheet: !!S.sheetId, labels, style: S.styleRules, desc: Prompts.characterDesc(S.char) }),
        attachments: (sketchOn || S.sheetId) ? async () => {
          const items = [];
          if (sketchOn) items.push({ name: '1-내-낙서.png', blob: await canvasBlob(await renderPage(p, 1080, 'sketch')) });
          items.push(...await attachById(S.sheetId, '2-캐릭터-시트.jpg'));
          return items;
        } : null,
        geminiNote: '같은 편은 같은 대화에서 이어서 만들면 캐릭터가 덜 흔들려요',
        onImport,
      });
      body.append(card.el);
    };
    await build();
    await modal({ title: '제미나이로 한 컷 요청', wide: true, body, buttons: [{ label: '닫기', value: null }] });
    scheduleSave();
  }

  // ---------- 내보내기 ----------
  async function exportDialog() {
    await flush();
    const r = await modal({ title: '사진으로 저장', body: h('p', { class: 'help' }, '인스타 규격(1080×1350)으로 저장해요. 공유 창에서 "이미지 저장"을 누르면 사진 앱에 들어가요. 낙서 화면의 내용은 저장되지 않아요.'),
      buttons: [{ label: '취소', value: null }, { label: '이 컷만', value: 'one' }, { label: `전체 ${ep.pages.length}컷`, value: 'all', kind: 'accent' }] });
    if (!r) return;
    const list = r === 'one' ? [page()] : ep.pages, items = [];
    toast('그림을 만드는 중이에요');
    for (const p of list) {
      const c = await renderPage(p, 1080, 'final');
      items.push({ name: `${(ep.title || '찰떡툰').replace(/[\\/:*?"<>|]/g, '')}-${String(ep.pages.indexOf(p) + 1).padStart(2, '0')}.png`, blob: await canvasBlob(c) });
    }
    const prev = h('div', { class: 'att-row wrap' }, items.map(it => h('img', { class: 'att', src: URL.createObjectURL(it.blob) })));
    await modal({ title: `${items.length}장이 준비됐어요`, body: [prev, h('div', { class: 'next-row' }, h('button', { class: 'btn accent big', onclick: async () => {
      const res = await shareFiles(items, ep.title);
      if (res === 'downloaded') toast(`${items.length}장을 내려받았어요`);
      if (res !== 'cancel') closeModal(null);
    } }, '사진으로 보내기'))], buttons: [{ label: '닫기', value: null }] });
  }

  // ---------- 컷 줄 ----------
  function paintStrip() {
    const el = $('#stripPages'); el.innerHTML = '';
    ep.pages.forEach((p, i) => {
      const im = h('img', { alt: '', draggable: 'false' }); if (thumbs.has(p.id)) im.src = thumbs.get(p.id);
      el.append(h('button', { class: 'thumb' + (i === idx ? ' on' : ''), onclick: () => gotoPage(i) }, im, h('b', {}, String(i + 1))));
    });
  }
  async function loadThumbs() { for (const p of ep.pages) { if (!thumbs.has(p.id)) thumbs.set(p.id, await thumbOf(p)); } paintStrip(); }
  async function gotoPage(i) {
    if (i === idx) return;
    await flush(); idx = i; sel = null; ls = null; act = null; objBar();
    mode = hasFinal(page()) || !hasSketch(page()) ? 'f' : 's';
    buildToolbar(); rebuildStrokes(); render(); paintStrip(); syncUndo();
  }
  async function pageMenu() {
    const p = page(), n = ep.pages.length;
    const r = await modal({ title: `${idx + 1}번 컷`, body: [], buttons: [
      { label: '삭제', value: 'del', kind: 'danger' }, { label: '앞으로', value: 'left' }, { label: '뒤로', value: 'right' }, { label: '복제', value: 'dup' }, { label: '닫기', value: null, kind: 'accent' }] });
    if (!r) return;
    await flush();
    if (r === 'dup') { const c = clone(p); c.id = 'pg_' + uid(); c.objects.forEach(o => { o.id = 'o_' + uid(); }); ep.pages.splice(idx + 1, 0, c); idx++; }
    if (r === 'left' && idx > 0) { ep.pages.splice(idx, 1); ep.pages.splice(idx - 1, 0, p); idx--; }
    if (r === 'right' && idx < n - 1) { ep.pages.splice(idx, 1); ep.pages.splice(idx + 1, 0, p); idx++; }
    if (r === 'del') {
      if (!await confirmBox(`${idx + 1}번 컷을 지울까요?`, '지우기', true)) return;
      ep.pages.splice(idx, 1); if (!ep.pages.length) ep.pages.push(newPage()); idx = Math.min(idx, ep.pages.length - 1);
    }
    sel = null; objBar(); rebuildStrokes(); render(); syncUndo(); await flush(); loadThumbs();
  }
  async function addPage() { await flush(); const np = newPage(), cp = page(); if (ep.bgAll) { if (cp.bg) np.bg = clone(cp.bg); np.objects = cp.objects.filter(o => o.bg && o.layer === 'f').map(o => Object.assign(clone(o), { id: 'o_' + uid() })); } ep.pages.splice(idx + 1, 0, np); idx++; sel = null; mode = 'f'; objBar(); buildToolbar(); rebuildStrokes(); render(); syncUndo(); await flush(); paintStrip(); $('#stripPages').children[idx].scrollIntoView({ inline: 'nearest', block: 'nearest' }); }

  // ---------- 열기 / 닫기 ----------
  async function open(id) {
    ep = id ? await DB.get('episodes', id) : newEpisode();
    if (!id) await DB.put('episodes', ep);
    for (const p of ep.pages) { p.sketch = p.sketch || []; p.strokes = p.strokes || []; p.objects = p.objects || []; p.opts = p.opts || { shot: 'auto', emotion: '기본', bg: 'simple', follow: 'layout' }; }
    idx = 0; sel = null; ls = null; act = null; thumbs.clear(); hist.clear();
    mode = hasFinal(page()) || !hasSketch(page()) ? 'f' : 's';
    $('#epTitle').value = ep.title;
    view.z = 1; view.x = 0; view.y = 0;
    show('editor'); buildToolbar(); objBar(); layout(); paintStrip(); syncUndo(); loadThumbs();
  }
  async function close() { await flush(); ep = null; App.home(); }

  function init() {
    cv = $('#cv'); ctx = cv.getContext('2d'); strokeC = mkCanvas(10, 10); sctx = strokeC.getContext('2d'); paintC = mkCanvas(10, 10); pctx = paintC.getContext('2d');
    const stage = $('#stage');
    stage.addEventListener('pointerdown', onDown); stage.addEventListener('pointermove', onMove);
    stage.addEventListener('pointerup', onUp); stage.addEventListener('pointercancel', onUp);
    for (const ev of ['touchstart', 'touchmove', 'gesturestart', 'gesturechange', 'contextmenu', 'selectstart']) stage.addEventListener(ev, e => { if (e.target === cv || e.target === stage) e.preventDefault(); }, { passive: false });
    // 맥 트랙패드: 두 손가락 벌리기(=ctrl+휠)는 확대, 그냥 휠은 화면 옮기기
    stage.addEventListener('wheel', e => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) zoomAt(view.z * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
      else if (view.z > 1.001) { view.x -= e.deltaX; view.y -= e.deltaY; applyView(false); }
    }, { passive: false });
    $('#btnUndo').innerHTML = icon('undo') + '<span>되돌리기</span>'; $('#btnUndo').onclick = undo;
    $('#btnRedo').innerHTML = icon('redo') + '<span>다시 하기</span>'; $('#btnRedo').onclick = redo;
    $('#zoomOut').onclick = () => zoomStep(1 / 1.25); $('#zoomIn').onclick = () => zoomStep(1.25); $('#zoomLabel').onclick = zoomFit;
    // 키보드: ⌘/Ctrl+Z 되돌리기, ⇧+⌘/Ctrl+Z 또는 Ctrl+Y 다시 하기, ⌘/Ctrl +/−/0 확대
    document.addEventListener('keydown', e => {
      if (!ep || $('#editor').hidden || !$('#modalWrap').hidden) return;
      if (/^(INPUT|TEXTAREA)$/.test(document.activeElement && document.activeElement.tagName)) return;
      const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
      if (!mod) return;
      if (k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      else if (k === 'y') { e.preventDefault(); redo(); }
      else if (k === '=' || k === '+') { e.preventDefault(); zoomStep(1.25); }
      else if (k === '-') { e.preventDefault(); zoomStep(1 / 1.25); }
      else if (k === '0') { e.preventDefault(); zoomFit(); }
    });
    window.addEventListener('resize', () => { if (ep) layout(); });
    Img.setOnLoad(() => { if (ep) requestRender(); });
    $('#btnBack').innerHTML = icon('back'); $('#btnBack').onclick = close;
    $('#epTitle').addEventListener('input', e => { ep.title = e.target.value || '제목 없음'; scheduleSave(); });
    $$('#modeSeg button').forEach(b => { b.onclick = () => setMode(b.dataset.mode); });
    $('#btnAI').onclick = openRequest; $('#btnExport').onclick = exportDialog;
    $('#btnAddPage').onclick = addPage; $('#btnPageMenu').onclick = pageMenu;
    document.addEventListener('visibilitychange', () => { if (document.hidden && ep) flush(); });
  }

  return { init, open, close, renderPage, thumbOf, flush, newEpisode, get state() { return { ep, idx, mode, tool, sel }; }, _t: { get ls() { return ls; }, lsPick, lsMove: (a, x, y) => { act = a; lsMove(x, y); act = null; }, lsOrig, lsRecolor, lsDelete, lsDuplicate, setPaper, bgImagePages, setBgAll: v => { bgAll = v; }, addPage, gotoPage, view, zoomAt, zoomStep, zoomFit, setMode, setTool, addObj, addStampObj, undo, redo, fitShape, setBackground, openRequest, page: () => page() } };
})();
