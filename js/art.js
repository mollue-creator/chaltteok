// 캔버스에 그리는 것들: 만화 기호, 막대 인형, 말풍선, 이름표
const Art = (() => {
  const INK = '#1a1a1a';
  const FONTS = [
    { key: 'Gaegu', name: '개구' },
    { key: 'Nanum Pen Script', name: '나눔펜' },
    { key: 'Gamja Flower', name: '감자꽃' },
    { key: 'Pretendard', name: '고딕' },
  ];
  const LABEL_COLORS = ['#FF5C39', '#2F6BFF', '#12A150', '#B347D9', '#E09400', '#0AA5B5'];

  function line(ctx, pts, w, color) {
    ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.lineWidth = w; ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
  }
  function drop(ctx, x, y, s) {
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + s * 0.55, y + s * 0.6, x + s * 0.45, y + s, x, y + s);
    ctx.bezierCurveTo(x - s * 0.45, y + s, x - s * 0.55, y + s * 0.6, x, y); ctx.closePath();
  }
  function star4(ctx, cx, cy, r) {
    ctx.beginPath(); ctx.moveTo(cx, cy - r);
    ctx.quadraticCurveTo(cx, cy, cx + r, cy); ctx.quadraticCurveTo(cx, cy, cx, cy + r);
    ctx.quadraticCurveTo(cx, cy, cx - r, cy); ctx.quadraticCurveTo(cx, cy, cx, cy - r); ctx.closePath();
  }
  function rnd(seed) { let s = seed || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

  // 모든 기호는 100×100 상자 안에 그린다
  const STICKERS = {
    sweat: { name: '땀방울', draw(ctx, c) { drop(ctx, 50, 12, 76); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = c; ctx.lineJoin = 'round'; ctx.stroke(); } },
    tear: { name: '눈물', draw(ctx, c) { drop(ctx, 50, 12, 76); ctx.fillStyle = '#9FD3FF'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = c; ctx.lineJoin = 'round'; ctx.stroke(); } },
    sparkle: { name: '반짝이', draw(ctx, c) { ctx.fillStyle = c; star4(ctx, 42, 56, 38); ctx.fill(); star4(ctx, 82, 20, 16); ctx.fill(); } },
    heart: { name: '하트', draw(ctx, c) {
      ctx.beginPath(); ctx.moveTo(50, 88); ctx.bezierCurveTo(8, 60, 2, 28, 27, 18); ctx.bezierCurveTo(40, 13, 50, 24, 50, 34);
      ctx.bezierCurveTo(50, 24, 60, 13, 73, 18); ctx.bezierCurveTo(98, 28, 92, 60, 50, 88); ctx.closePath(); ctx.fillStyle = c; ctx.fill(); } },
    anger: { name: '화남', draw(ctx, c) {
      for (let k = 0; k < 4; k++) { ctx.save(); ctx.translate(50, 50); ctx.rotate(k * Math.PI / 2);
        ctx.beginPath(); ctx.moveTo(12, -40); ctx.quadraticCurveTo(12, -12, 40, -12);
        ctx.lineWidth = 9; ctx.strokeStyle = c; ctx.lineCap = 'round'; ctx.stroke(); ctx.restore(); } } },
    gloom: { name: '우울 세로줄', draw(ctx, c) { const L = [62, 84, 70, 92, 66, 80]; L.forEach((l, i) => line(ctx, [12 + i * 15, 4, 12 + i * 15, l], 4.5, c)); } },
    blush: { name: '홍조', draw(ctx, c) { for (let i = 0; i < 3; i++) line(ctx, [18 + i * 24, 72, 34 + i * 24, 30], 7, c); } },
    exclaim: { name: '느낌표', draw(ctx, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(40, 6); ctx.lineTo(60, 6); ctx.lineTo(55, 64); ctx.lineTo(45, 64); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.arc(50, 84, 9, 0, 7); ctx.fill(); } },
    question: { name: '물음표', draw(ctx, c) {
      ctx.beginPath(); ctx.moveTo(30, 30); ctx.bezierCurveTo(30, 2, 72, 2, 72, 30); ctx.bezierCurveTo(72, 48, 50, 46, 50, 66);
      ctx.lineWidth = 11; ctx.strokeStyle = c; ctx.lineCap = 'round'; ctx.stroke(); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(50, 86, 8, 0, 7); ctx.fill(); } },
    dots: { name: '말줄임표', draw(ctx, c) { ctx.fillStyle = c; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(20 + i * 30, 50, 9, 0, 7); ctx.fill(); } } },
    sigh: { name: '한숨', draw(ctx, c) {
      const cs = [[34, 50, 20], [56, 40, 22], [74, 54, 16], [54, 62, 17]];
      ctx.lineWidth = 11; ctx.strokeStyle = c; cs.forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke(); });
      ctx.fillStyle = '#fff'; cs.forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); });
      ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(16, 82, 6, 0, 7); ctx.fill(); ctx.stroke(); } },
    zzz: { name: '졸음', draw(ctx, c) {
      const z = (x, y, s) => line(ctx, [x, y, x + s, y, x, y + s, x + s, y + s], s * 0.2, c);
      z(10, 56, 34); z(48, 30, 24); z(76, 10, 16); } },
    music: { name: '음표', draw(ctx, c) {
      ctx.fillStyle = c; ctx.save(); ctx.translate(34, 76); ctx.rotate(-0.4); ctx.beginPath(); ctx.ellipse(0, 0, 15, 11, 0, 0, 7); ctx.fill(); ctx.restore();
      line(ctx, [47, 72, 47, 14], 6, c);
      ctx.beginPath(); ctx.moveTo(47, 14); ctx.bezierCurveTo(60, 22, 76, 28, 68, 52); ctx.lineWidth = 6; ctx.strokeStyle = c; ctx.stroke(); } },
    motion: { name: '움직임 선', draw(ctx, c) { for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(8, 50, 28 + i * 24, -0.55, 0.55); ctx.lineWidth = 6; ctx.strokeStyle = c; ctx.lineCap = 'round'; ctx.stroke(); } } },
    surprise: { name: '깜짝 선', draw(ctx, c) { [-150, -90, -30].forEach(d => { const a = d * Math.PI / 180; line(ctx, [50 + Math.cos(a) * 24, 78 + Math.sin(a) * 24, 50 + Math.cos(a) * 62, 78 + Math.sin(a) * 62], 7, c); }); } },
    focus: { name: '집중선', full: true, draw(ctx, c) {
      const r = rnd(7); ctx.fillStyle = c;
      for (let i = 0; i < 70; i++) {
        const a = (i + r() * 0.8) / 70 * Math.PI * 2, inner = 30 + r() * 12, wd = 0.012 + r() * 0.02;
        ctx.beginPath(); ctx.moveTo(50 + Math.cos(a) * inner, 50 + Math.sin(a) * inner);
        ctx.lineTo(50 + Math.cos(a - wd) * 90, 50 + Math.sin(a - wd) * 90); ctx.lineTo(50 + Math.cos(a + wd) * 90, 50 + Math.sin(a + wd) * 90); ctx.closePath(); ctx.fill();
      } } },
  };

  // 막대 인형: 머리(h), 목(n), 엉덩이(p), 팔꿈치·손(le,lh,re,rh), 무릎·발(lk,lf,rk,rf)
  const POSES = {
    stand: { name: '서기', j: { h: [50, 24, 18], n: [50, 42], p: [50, 68], le: [38, 55], lh: [34, 68], re: [62, 55], rh: [66, 68], lk: [44, 81], lf: [42, 95], rk: [56, 81], rf: [58, 95] } },
    wave: { name: '손 흔들기', j: { h: [50, 24, 18], n: [50, 42], p: [50, 68], le: [38, 55], lh: [34, 68], re: [66, 44], rh: [76, 28], lk: [44, 81], lf: [42, 95], rk: [56, 81], rf: [58, 95] } },
    cheer: { name: '만세', j: { h: [50, 26, 18], n: [50, 44], p: [50, 68], le: [34, 40], lh: [26, 24], re: [66, 40], rh: [74, 24], lk: [44, 81], lf: [42, 95], rk: [56, 81], rf: [58, 95] } },
    sit: { name: '앉기', j: { h: [42, 26, 18], n: [42, 44], p: [42, 68], le: [48, 56], lh: [58, 62], re: [50, 58], rh: [60, 64], lk: [62, 68], lf: [62, 92], rk: [64, 70], rf: [66, 94] } },
    lie: { name: '눕기', j: { h: [18, 72, 16], n: [34, 74], p: [62, 76], le: [44, 82], lh: [54, 86], re: [46, 68], rh: [56, 64], lk: [76, 76], lf: [94, 76], rk: [76, 80], rf: [94, 82] } },
    run: { name: '달리기', j: { h: [54, 24, 18], n: [52, 42], p: [46, 66], le: [38, 52], lh: [30, 60], re: [64, 50], rh: [72, 40], lk: [60, 74], lf: [70, 86], rk: [38, 78], rf: [26, 86] } },
    otl: { name: '좌절', j: { h: [24, 62, 15], n: [38, 62], p: [68, 58], le: [36, 76], lh: [32, 90], re: [40, 76], rh: [38, 90], lk: [70, 88], lf: [90, 90], rk: [72, 88], rf: [92, 90] } },
    phone: { name: '폰 보기', j: { h: [50, 26, 18], n: [50, 44], p: [50, 68], le: [38, 58], lh: [46, 52], re: [62, 58], rh: [54, 52], lk: [44, 81], lf: [42, 95], rk: [56, 81], rf: [58, 95] }, extra(ctx, c) { ctx.fillStyle = c; ctx.fillRect(45, 44, 10, 9); } },
  };
  function drawPose(ctx, key, c) {
    const P = POSES[key]; if (!P) return; const j = P.j;
    line(ctx, [j.n[0], j.n[1], j.p[0], j.p[1]], 4, c);
    line(ctx, [j.n[0], j.n[1] + 4, j.le[0], j.le[1], j.lh[0], j.lh[1]], 4, c);
    line(ctx, [j.n[0], j.n[1] + 4, j.re[0], j.re[1], j.rh[0], j.rh[1]], 4, c);
    line(ctx, [j.p[0], j.p[1], j.lk[0], j.lk[1], j.lf[0], j.lf[1]], 4, c);
    line(ctx, [j.p[0], j.p[1], j.rk[0], j.rk[1], j.rf[0], j.rf[1]], 4, c);
    ctx.beginPath(); ctx.arc(j.h[0], j.h[1], j.h[2], 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = c; ctx.stroke();
    if (P.extra) P.extra(ctx, c);
  }
  function drawSticker(ctx, o) {
    ctx.save(); ctx.scale(o.w / 100, o.h / 100);
    if (o.kind.startsWith('pose_')) drawPose(ctx, o.kind.slice(5), o.color || INK);
    else if (STICKERS[o.kind]) STICKERS[o.kind].draw(ctx, o.color || INK);
    ctx.restore();
  }

  // 글자 줄바꿈 (한글은 글자 단위, 띄어쓰기 우선)
  function wrap(ctx, text, maxW) {
    const out = [];
    for (const para of String(text || '').split('\n')) {
      let cur = '';
      for (const word of para.split(/(\s+)/)) {
        if (ctx.measureText(cur + word).width <= maxW) { cur += word; continue; }
        if (cur.trim()) { out.push(cur.trimEnd()); cur = ''; }
        const w = word.trimStart();
        for (const ch of w) {
          if (cur && ctx.measureText(cur + ch).width > maxW) { out.push(cur); cur = ''; }
          cur += ch;
        }
      }
      out.push(cur.trimEnd());
    }
    return out;
  }

  const BUBBLES = [
    { key: 'round', name: '말풍선' }, { key: 'shout', name: '외침' }, { key: 'think', name: '생각' },
    { key: 'box', name: '내레이션' }, { key: 'none', name: '글자만' },
  ];
  function hasTail(o) { return o.kind === 'round' || o.kind === 'shout' || o.kind === 'think'; }

  function drawBubble(ctx, o) {
    const { x, y, w, h } = o, cx = x + w / 2, cy = y + h / 2, rx = w / 2, ry = h / 2, bw = 4.5;
    const tailOut = hasTail(o) && o.tx != null && (((o.tx - cx) / rx) ** 2 + ((o.ty - cy) / ry) ** 2 > 1.05);
    const a = Math.atan2((o.ty - cy) / ry, (o.tx - cx) / rx);
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.fillStyle = '#fff';
    const paths = [];
    if (o.kind === 'round') {
      paths.push(() => { ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); });
      if (tailOut) paths.push(() => { const d = 0.2; ctx.beginPath(); ctx.moveTo(cx + rx * 0.97 * Math.cos(a - d), cy + ry * 0.97 * Math.sin(a - d)); ctx.lineTo(o.tx, o.ty); ctx.lineTo(cx + rx * 0.97 * Math.cos(a + d), cy + ry * 0.97 * Math.sin(a + d)); ctx.closePath(); });
    } else if (o.kind === 'shout') {
      const n = 14;
      paths.push(() => { ctx.beginPath(); for (let i = 0; i < n * 2; i++) { const t = i * Math.PI / n, k = i % 2 ? 0.8 : 1; const px = cx + rx * k * Math.cos(t), py = cy + ry * k * Math.sin(t); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.closePath(); });
      if (tailOut) paths.push(() => { const d = 0.16; ctx.beginPath(); ctx.moveTo(cx + rx * 0.78 * Math.cos(a - d), cy + ry * 0.78 * Math.sin(a - d)); ctx.lineTo(o.tx, o.ty); ctx.lineTo(cx + rx * 0.78 * Math.cos(a + d), cy + ry * 0.78 * Math.sin(a + d)); ctx.closePath(); });
    } else if (o.kind === 'think') {
      const n = Math.max(8, Math.round((rx + ry) / 42)), br = Math.PI * (rx + ry) * 0.84 / n * 0.62;
      paths.push(() => { ctx.beginPath(); ctx.ellipse(cx, cy, rx * 0.84, ry * 0.84, 0, 0, Math.PI * 2); });
      for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2; paths.push(() => { ctx.beginPath(); ctx.arc(cx + rx * 0.84 * Math.cos(t), cy + ry * 0.84 * Math.sin(t), Math.min(br, rx * 0.5, ry * 0.5), 0, Math.PI * 2); }); }
      if (tailOut) { const ex = cx + rx * Math.cos(a), ey = cy + ry * Math.sin(a), m = Math.min(w, h);
        [[0.3, 0.075], [0.65, 0.05], [1, 0.03]].forEach(([t, r]) => paths.push(() => { ctx.beginPath(); ctx.arc(ex + (o.tx - ex) * t, ey + (o.ty - ey) * t, m * r, 0, Math.PI * 2); })); }
    } else if (o.kind === 'box') {
      paths.push(() => { ctx.beginPath(); ctx.rect(x, y, w, h); });
    }
    // 바깥선을 먼저 두껍게 긋고 흰색으로 덮으면 겹친 도형이 한 덩어리로 보인다
    ctx.lineWidth = bw * 2; paths.forEach(p => { p(); ctx.stroke(); });
    paths.forEach(p => { p(); ctx.fill(); });
    // 글자
    const fs = o.fontSize || 52, font = o.font || 'Gaegu';
    ctx.font = `${font === 'Pretendard' ? 600 : 700} ${fs}px "${font}", "Apple SD Gothic Neo", sans-serif`;
    ctx.fillStyle = o.textColor || INK; ctx.textBaseline = 'middle';
    const inner = o.kind === 'box' ? w - 44 : o.kind === 'none' ? w : o.kind === 'shout' ? w * 0.56 : w * 0.72;
    const lines = wrap(ctx, o.text, Math.max(40, inner)), lh = fs * 1.22;
    const left = o.align === 'left';
    ctx.textAlign = left ? 'left' : 'center';
    if (o.kind === 'none') { ctx.lineWidth = fs * 0.18; ctx.strokeStyle = '#fff'; ctx.lineJoin = 'round'; }
    lines.forEach((ln, i) => {
      const ty = cy - (lines.length - 1) * lh / 2 + i * lh, tx = left ? x + 22 : cx;
      if (o.kind === 'none') ctx.strokeText(ln, tx, ty);
      ctx.fillText(ln, tx, ty);
    });
    ctx.restore();
  }

  // 낙서 위 이름표: 색 번호 동그라미 + 글자
  function drawLabel(ctx, o) {
    const cx = o.x + o.w / 2, cy = o.y + o.h / 2, col = LABEL_COLORS[(o.n - 1) % LABEL_COLORS.length];
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, 28, 0, 7); ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.font = '800 34px Pretendard, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.fillText(String(o.n), cx, cy + 1);
    if (o.text) { ctx.font = '700 34px Pretendard, "Apple SD Gothic Neo", sans-serif'; ctx.textAlign = 'left'; ctx.lineWidth = 8; ctx.strokeStyle = '#fff'; ctx.lineJoin = 'round';
      ctx.strokeText(o.text, cx + 38, cy + 1); ctx.fillStyle = col; ctx.fillText(o.text, cx + 38, cy + 1); }
    ctx.restore();
  }

  return { INK, FONTS, STICKERS, POSES, BUBBLES, LABEL_COLORS, drawSticker, drawBubble, drawLabel, hasTail, wrap };
})();
