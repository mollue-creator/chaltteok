// 한 장에 여러 개 그려진 그림을 하나씩 잘라내고 바탕을 투명하게 만든다 (순수 함수)
(function (root) {
  function median(a) { a.sort((x, y) => x - y); return a[a.length >> 1]; }

  // data: RGBA 배열, w/h: 크기. tol: 바탕으로 볼 색 차이 허용치
  function analyze(data, w, h, opts) {
    opts = opts || {};
    const tol = opts.tol || 30;
    const N = w * h;
    // 1) 바탕색 = 가장자리 픽셀의 중앙값
    const rs = [], gs = [], bs = [];
    const step = Math.max(1, Math.floor((w + h) / 400));
    const sample = (x, y) => { const i = (y * w + x) * 4; if (data[i + 3] > 10) { rs.push(data[i]); gs.push(data[i + 1]); bs.push(data[i + 2]); } };
    for (let x = 0; x < w; x += step) { sample(x, 0); sample(x, h - 1); }
    for (let y = 0; y < h; y += step) { sample(0, y); sample(w - 1, y); }
    const bg = rs.length ? [median(rs), median(gs), median(bs)] : [255, 255, 255];
    // 2) 바탕과 비슷한 픽셀 표시
    const isBg = new Uint8Array(N);
    for (let p = 0, i = 0; p < N; p++, i += 4) {
      if (data[i + 3] <= 10) { isBg[p] = 1; continue; }
      const d = Math.max(Math.abs(data[i] - bg[0]), Math.abs(data[i + 1] - bg[1]), Math.abs(data[i + 2] - bg[2]));
      if (d <= tol) isBg[p] = 1;
    }
    // 3) 가장자리에서 번져 들어가며 "바깥"을 찾는다.
    //    외곽선의 1~2픽셀 틈으로 새지 않도록, 사방이 모두 바탕인 픽셀로만 번진다.
    const er = opts.erode || Math.max(1, Math.round(Math.max(w, h) / 700));
    // 가로로 한 번, 세로로 한 번 훑어서 "주변 er칸이 모두 바탕"인 픽셀만 남긴다
    const tmp = new Uint8Array(N), pass = new Uint8Array(N);
    for (let y = 0; y < h; y++) {
      let run = 0; // 연속된 바탕 길이
      const row = y * w;
      for (let x = 0; x < w + er; x++) {
        const v = x < w ? isBg[row + x] : 1;
        run = v ? run + 1 : 0;
        const c = x - er; // 가운데
        if (c >= 0 && c < w) tmp[row + c] = run >= Math.min(2 * er + 1, x + 1) ? 1 : 0;
      }
    }
    for (let x = 0; x < w; x++) {
      let run = 0;
      for (let y = 0; y < h + er; y++) {
        const v = y < h ? tmp[y * w + x] : 1;
        run = v ? run + 1 : 0;
        const c = y - er;
        if (c >= 0 && c < h) pass[c * w + x] = run >= Math.min(2 * er + 1, y + 1) ? 1 : 0;
      }
    }
    const outside = new Uint8Array(N);
    const stack = new Int32Array(N);
    let sp = 0;
    const push = p => { if (pass[p] && !outside[p]) { outside[p] = 1; stack[sp++] = p; } };
    for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
    while (sp) {
      const p = stack[--sp], x = p % w;
      if (x > 0) push(p - 1);
      if (x < w - 1) push(p + 1);
      if (p >= w) push(p - w);
      if (p < N - w) push(p + w);
    }
    // 번질 때 남긴 바탕 테두리를 다시 바깥으로
    for (let it = 0; it < er + 1; it++) {
      const add = [];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const p = y * w + x;
        if (outside[p] || !isBg[p]) continue;
        if ((x > 0 && outside[p - 1]) || (x < w - 1 && outside[p + 1]) || (y > 0 && outside[p - w]) || (y < h - 1 && outside[p + w])) add.push(p);
      }
      for (const p of add) outside[p] = 1;
    }
    // 4) 굵은 격자로 덩어리 나누기 (조금 떨어진 조각도 한 덩어리로 묶인다)
    const cell = opts.cell || Math.max(4, Math.round(Math.max(w, h) / 170));
    const gw = Math.ceil(w / cell), gh = Math.ceil(h / cell);
    const cnt = new Uint16Array(gw * gh);
    for (let y = 0; y < h; y++) { const gy = (y / cell) | 0; for (let x = 0; x < w; x++) if (!outside[y * w + x]) cnt[gy * gw + ((x / cell) | 0)]++; }
    const minCnt = Math.max(2, Math.round(cell * cell * 0.04));
    const lab = new Int32Array(gw * gh); // 0 = 빈 칸
    const comps = [];
    const q = new Int32Array(gw * gh);
    for (let s = 0; s < gw * gh; s++) {
      if (lab[s] || cnt[s] < minCnt) continue;
      const id = comps.length + 1;
      let qh = 0, qt = 0, area = 0;
      let x0 = gw, y0 = gh, x1 = 0, y1 = 0;
      q[qt++] = s; lab[s] = id;
      while (qh < qt) {
        const c = q[qh++], cx = c % gw, cy = (c / gw) | 0;
        area += cnt[c];
        if (cx < x0) x0 = cx; if (cx > x1) x1 = cx; if (cy < y0) y0 = cy; if (cy > y1) y1 = cy;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
          const n = ny * gw + nx;
          if (!lab[n] && cnt[n] >= minCnt) { lab[n] = id; q[qt++] = n; }
        }
      }
      comps.push({ label: id, area, x0, y0, x1, y1 });
    }
    const maxArea = comps.reduce((m, c) => Math.max(m, c.area), 0);
    if (opts.grid) return gridSplit({ w, h, bg, tol, outside, cell, gw, gh, lab, cnt, comps, maxArea }, opts.grid[0], opts.grid[1]);
    // 5) 작은 부스러기 정리: 큰 덩어리 가까이 있으면 합치고, 멀리 있는 티끌은 버린다
    const big = comps.filter(c => c.area >= maxArea * 0.15);
    const small = comps.filter(c => c.area < maxArea * 0.15);
    const near = Math.max(gw, gh) * 0.05;
    const relabel = new Map();
    const keep = big.slice();
    for (const s of small) {
      let best = null, bd = Infinity;
      for (const b of big) {
        const dx = Math.max(0, b.x0 - s.x1, s.x0 - b.x1), dy = Math.max(0, b.y0 - s.y1, s.y0 - b.y1);
        const d = Math.hypot(dx, dy);
        if (d < bd) { bd = d; best = b; }
      }
      if (best && bd <= near) relabel.set(s.label, best.label);
      else if (s.area >= N * 0.002) keep.push(s);
      else relabel.set(s.label, 0);
    }
    if (relabel.size) for (let i = 0; i < lab.length; i++) if (relabel.has(lab[i])) lab[i] = relabel.get(lab[i]);
    const res = { w, h, bg, tol, outside, cell, gw, gh, lab, nextLabel: comps.length + 1, pieces: [] };
    res.pieces = order(keep.map(c => bbox(res, c.label)).filter(Boolean));
    return res;
  }

  // 칸 수를 알 때: 덩어리마다 가장 많이 걸친 칸에 넣는다.
  // 한 덩어리가 두 칸에 크게 걸치면(옆 그림과 붙은 경우) 칸 경계에서 나눈다.
  function gridSplit(g, cols, rows) {
    const { w, h, cell, gw, gh, lab, cnt, comps, maxArea } = g;
    const cw = w / cols, ch = h / rows;
    const cellOf = (gx, gy) => {
      const px = Math.min(w - 1, gx * cell + cell / 2), py = Math.min(h - 1, gy * cell + cell / 2);
      return Math.min(rows - 1, (py / ch) | 0) * cols + Math.min(cols - 1, (px / cw) | 0);
    };
    const share = new Map(); // label -> Map(cellIdx -> 픽셀 수)
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
      const l = lab[gy * gw + gx]; if (!l) continue;
      if (!share.has(l)) share.set(l, new Map());
      const m = share.get(l), k = cellOf(gx, gy); m.set(k, (m.get(k) || 0) + cnt[gy * gw + gx]);
    }
    const whole = new Map(); // label -> 칸 (통째로 옮길 덩어리)
    for (const c of comps) {
      const m = share.get(c.label); if (!m) continue;
      let best = -1, bv = 0; for (const [k, v] of m) if (v > bv) { bv = v; best = k; }
      if (c.area < maxArea * 0.15 || bv >= c.area * 0.7) whole.set(c.label, best);
    }
    const BASE = 100000;
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
      const i = gy * gw + gx, l = lab[i]; if (!l) continue;
      lab[i] = BASE + (whole.has(l) ? whole.get(l) : cellOf(gx, gy));
    }
    const res = { w, h, bg: g.bg, tol: g.tol, outside: g.outside, cell, gw, gh, lab, nextLabel: BASE * 2, pieces: [] };
    const tiny = maxArea * 0.02;
    for (let k = 0; k < cols * rows; k++) {
      const b = bbox(res, BASE + k);
      if (b && b.w * b.h > tiny) res.pieces.push(b);
    }
    return res;
  }

  // 덩어리의 실제 픽셀 범위
  function bbox(res, label) {
    const { w, h, cell, gw, gh, lab, outside } = res;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
      if (lab[gy * gw + gx] !== label) continue;
      const ex = Math.min(w, (gx + 1) * cell), ey = Math.min(h, (gy + 1) * cell);
      for (let y = gy * cell; y < ey; y++) for (let x = gx * cell; x < ex; x++) {
        if (outside[y * w + x]) continue;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    if (x1 < 0) return null;
    return { label, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  // 읽는 순서 (윗줄 왼쪽부터)
  function order(pieces) {
    if (!pieces.length) return pieces;
    const avgH = pieces.reduce((s, p) => s + p.h, 0) / pieces.length;
    const sorted = pieces.slice().sort((a, b) => (a.y + a.h / 2) - (b.y + b.h / 2));
    const rows = [];
    for (const p of sorted) {
      const cy = p.y + p.h / 2;
      const row = rows[rows.length - 1];
      if (row && cy - row.cy < avgH * 0.5) { row.items.push(p); row.cy = (row.cy * (row.items.length - 1) + cy) / row.items.length; }
      else rows.push({ cy, items: [p] });
    }
    return rows.flatMap(r => r.items.sort((a, b) => a.x - b.x));
  }

  // 조각 하나를 투명 바탕 RGBA로 잘라낸다
  function cut(data, res, piece, pad, fill) {
    pad = pad == null ? 6 : pad;
    const { w, h, cell, gw, lab, outside, bg } = res;
    const x0 = Math.max(0, piece.x - pad), y0 = Math.max(0, piece.y - pad);
    const x1 = Math.min(w, piece.x + piece.w + pad), y1 = Math.min(h, piece.y + piece.h + pad);
    const ow = x1 - x0, oh = y1 - y0;
    const out = new Uint8ClampedArray(ow * oh * 4);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const p = y * w + x;
      if (outside[p]) continue;
      if (lab[((y / cell) | 0) * gw + ((x / cell) | 0)] !== piece.label) continue;
      const i = p * 4, o = ((y - y0) * ow + (x - x0)) * 4;
      let r = data[i], g = data[i + 1], b = data[i + 2], a = 255;
      const edge = (x > 0 && outside[p - 1]) || (x < w - 1 && outside[p + 1]) || (y > 0 && outside[p - w]) || (y < h - 1 && outside[p + w]);
      if (edge) {
        // 가장자리 픽셀은 바탕색이 섞여 있다 → 섞인 만큼 투명하게, 색은 되돌린다
        const d = Math.max(Math.abs(r - bg[0]), Math.abs(g - bg[1]), Math.abs(b - bg[2]));
        const al = Math.min(1, d / 200);
        if (al <= 0.02) continue;
        r = bg[0] + (r - bg[0]) / al; g = bg[1] + (g - bg[1]) / al; b = bg[2] + (b - bg[2]) / al;
        a = Math.round(al * 255);
      }
      out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = a;
    }
    if (fill) fillInside(out, ow, oh, bg);
    return { w: ow, h: oh, rgba: out };
  }

  // 머리카락처럼 선이 열려 있어 투명해진 안쪽을 흰색으로 채운다.
  // 가장 큰 덩어리(본체)만 기준으로, 가로·세로 모두 선 사이에 있는 빈 픽셀을 칠한다.
  function fillInside(px, w, h, bg) {
    // 선이 아닌 흰 면까지 포함하면 이미 채워진 곳이라 계산할 필요가 없다: 진한 선만 본다
    const N = w * h, comp = new Int32Array(N), stack = new Int32Array(N), sizes = [0];
    const ink = p => px[p * 4 + 3] >= 40 && (px[p * 4] + px[p * 4 + 1] + px[p * 4 + 2]) < 600;
    let id = 0;
    for (let s = 0; s < N; s++) {
      if (comp[s] || !ink(s)) continue;
      id++; let sp = 0, n = 0; stack[sp++] = s; comp[s] = id;
      while (sp) {
        const p = stack[--sp], x = p % w, y = (p / w) | 0; n++;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const q = ny * w + nx; if (!comp[q] && ink(q)) { comp[q] = id; stack[sp++] = q; }
        }
      }
      sizes.push(n);
    }
    if (!id) return;
    // 본체를 이루는 큰 선들만 (땀방울, zzz 같은 작은 기호는 빼서 그 사이가 칠해지지 않게)
    const biggest = Math.max(...sizes), keep = sizes.map(n => n >= biggest * 0.08);
    const rMin = new Int32Array(h).fill(w), rMax = new Int32Array(h).fill(-1), cMin = new Int32Array(w).fill(h), cMax = new Int32Array(w).fill(-1);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!keep[comp[y * w + x]] || !comp[y * w + x]) continue;
      if (x < rMin[y]) rMin[y] = x; if (x > rMax[y]) rMax[y] = x;
      if (y < cMin[x]) cMin[x] = y; if (y > cMax[x]) cMax[x] = y;
    }
    // 좁은 틈(머리카락 끝 사이 등)은 이웃 줄을 참고해 메운다
    const k = Math.max(3, Math.round(Math.max(w, h) * 0.12));
    const widen = (lo, hi, n) => {
      const L = Int32Array.from(lo), H = Int32Array.from(hi);
      for (let i = 0; i < n; i++) for (let j = Math.max(0, i - k); j <= Math.min(n - 1, i + k); j++) {
        if (hi[j] < 0) continue;
        // 양쪽 이웃이 모두 있어야 넓힌다 (가장자리를 밖으로 부풀리지 않게)
        const other = 2 * i - j; if (other < 0 || other >= n || hi[other] < 0) continue;
        L[i] = Math.min(L[i], Math.max(lo[j], lo[other])); H[i] = Math.max(H[i], Math.min(hi[j], hi[other]));
      }
      lo.set(L); hi.set(H);
    };
    widen(cMin, cMax, w); widen(rMin, rMax, h);
    for (let y = 0; y < h; y++) for (let x = rMin[y] + 1; x < rMax[y]; x++) {
      const o = (y * w + x) * 4;
      if (px[o + 3] >= 255 || y <= cMin[x] || y >= cMax[x]) continue;
      const a = px[o + 3] / 255; // 반투명 가장자리는 흰 바탕 위에 겹쳐 놓은 색으로
      px[o] = px[o] * a + bg[0] * (1 - a); px[o + 1] = px[o + 1] * a + bg[1] * (1 - a); px[o + 2] = px[o + 2] * a + bg[2] * (1 - a); px[o + 3] = 255;
    }
  }

  // 여러 조각을 하나로
  function merge(res, pieces) {
    const target = pieces[0].label;
    const others = new Set(pieces.slice(1).map(p => p.label));
    for (let i = 0; i < res.lab.length; i++) if (others.has(res.lab[i])) res.lab[i] = target;
    return bbox(res, target);
  }

  // 손으로 그린 범위를 새 조각으로
  function manual(res, rect) {
    const { cell, gw, gh, lab } = res;
    const label = res.nextLabel++;
    let any = false;
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
      const cx = gx * cell + cell / 2, cy = gy * cell + cell / 2;
      if (cx >= rect.x && cx < rect.x + rect.w && cy >= rect.y && cy < rect.y + rect.h) { lab[gy * gw + gx] = label; any = true; }
    }
    return any ? bbox(res, label) : null;
  }

  const api = { analyze, cut, merge, manual, order };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Slicer = api;
})(typeof window !== 'undefined' ? window : globalThis);
