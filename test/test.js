// node test/test.js — 자동 자르기와 프롬프트 규칙 검사
const assert = require('assert');
const S = require('../js/slicer.js');
const P = require('../js/prompts.js');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok  ' + name); };

function canvas(w, h, bg = [255, 255, 255]) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { d[i * 4] = bg[0]; d[i * 4 + 1] = bg[1]; d[i * 4 + 2] = bg[2]; d[i * 4 + 3] = 255; }
  return { d, w, h };
}
// 검은 외곽선 + 흰 속을 가진 동그라미
function ring(c, cx, cy, r, t = 4, fill = [255, 255, 255], gapAt = null) {
  for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
    if (x < 0 || y < 0 || x >= c.w || y >= c.h) continue;
    const dist = Math.hypot(x - cx, y - cy), i = (y * c.w + x) * 4;
    if (dist <= r && dist > r - t) {
      if (gapAt != null && x - cx >= 0 && x - cx < gapAt && y < cy) continue; // 외곽선 위쪽에 틈
      c.d[i] = 20; c.d[i + 1] = 20; c.d[i + 2] = 20;
    } else if (dist <= r - t) { c.d[i] = fill[0]; c.d[i + 1] = fill[1]; c.d[i + 2] = fill[2]; }
  }
}
const alphaAt = (cut, x, y) => cut.rgba[(y * cut.w + x) * 4 + 3];

ok('3x2로 그린 여섯 개를 읽는 순서대로 자른다', () => {
  const c = canvas(900, 600);
  const centers = [];
  for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) centers.push([150 + k * 300, 150 + r * 300 + (k === 1 ? 12 : 0)]);
  centers.forEach(([x, y]) => ring(c, x, y, 90));
  const res = S.analyze(c.d, c.w, c.h);
  assert.strictEqual(res.pieces.length, 6);
  res.pieces.forEach((p, i) => {
    assert.ok(Math.abs(p.x + p.w / 2 - centers[i][0]) < 6, 'x 순서 ' + i);
    assert.ok(Math.abs(p.y + p.h / 2 - centers[i][1]) < 6, 'y 순서 ' + i);
    assert.ok(Math.abs(p.w - 180) <= 4 && Math.abs(p.h - 180) <= 4, '크기 ' + i);
  });
});

ok('바깥 흰색은 투명, 외곽선 안의 흰색은 그대로 남는다', () => {
  const c = canvas(400, 400);
  ring(c, 200, 200, 120);
  const res = S.analyze(c.d, c.w, c.h);
  assert.strictEqual(res.pieces.length, 1);
  const cut = S.cut(c.d, res, res.pieces[0]);
  assert.strictEqual(alphaAt(cut, 1, 1), 0, '모서리는 투명');
  const mid = (cut.w >> 1), midY = (cut.h >> 1);
  assert.strictEqual(alphaAt(cut, mid, midY), 255, '가운데 흰색은 불투명');
  assert.strictEqual(cut.rgba[(midY * cut.w + mid) * 4], 255);
});

ok('외곽선에 2픽셀 틈이 있어도 속이 뚫리지 않는다', () => {
  const c = canvas(400, 400);
  ring(c, 200, 200, 120, 4, [255, 255, 255], 2);
  const res = S.analyze(c.d, c.w, c.h);
  const cut = S.cut(c.d, res, res.pieces[0]);
  assert.strictEqual(alphaAt(cut, cut.w >> 1, cut.h >> 1), 255);
});

ok('큰 그림에서는 더 넓은 틈(4픽셀)도 막는다', () => {
  const c = canvas(1600, 1600);
  ring(c, 800, 800, 500, 10, [255, 255, 255], 4);
  const res = S.analyze(c.d, c.w, c.h);
  const cut = S.cut(c.d, res, res.pieces[0]);
  assert.strictEqual(alphaAt(cut, cut.w >> 1, cut.h >> 1), 255);
  assert.strictEqual(alphaAt(cut, 2, 2), 0);
});

ok('살짝 회색인 바탕도 바탕으로 본다', () => {
  const c = canvas(600, 300, [246, 244, 240]);
  ring(c, 150, 150, 80); ring(c, 450, 150, 80);
  const res = S.analyze(c.d, c.w, c.h);
  assert.strictEqual(res.pieces.length, 2);
});

ok('가까이 뜬 작은 조각은 본체에 붙고, 먼 티끌은 버린다', () => {
  const c = canvas(900, 450);
  ring(c, 220, 230, 120); ring(c, 680, 230, 120);
  ring(c, 350, 120, 9, 9);   // 왼쪽 본체 근처의 땀방울
  ring(c, 450, 20, 3, 3);    // 멀리 떨어진 티끌
  const res = S.analyze(c.d, c.w, c.h);
  assert.strictEqual(res.pieces.length, 2);
  assert.ok(res.pieces[0].x + res.pieces[0].w >= 355, '땀방울이 왼쪽 조각에 포함');
});

ok('두 조각 합치기와 손으로 범위 지정', () => {
  const c = canvas(900, 450);
  ring(c, 220, 230, 120); ring(c, 680, 230, 120);
  const res = S.analyze(c.d, c.w, c.h);
  const m = S.merge(res, res.pieces);
  assert.ok(m.w > 550);
  const one = S.manual(res, { x: 500, y: 50, w: 380, h: 380 });
  assert.ok(Math.abs(one.x + one.w / 2 - 680) < 8 && one.w < 260);
});

ok('칸 수를 알려 주면: 붙어 있는 두 그림도 칸 경계에서 나누고, 기호는 자기 칸으로 간다', () => {
  const c = canvas(600, 300);
  ring(c, 150, 150, 100); ring(c, 452, 150, 100);       // 두 그림이 칸 경계(300)에서 거의 맞닿음
  for (let x = 240; x < 360; x++) for (let t = 0; t < 4; t++) { const i = ((150 + t) * 600 + x) * 4; c.d[i] = c.d[i + 1] = c.d[i + 2] = 20; } // 둘을 잇는 선
  ring(c, 330, 40, 8, 8);                               // 오른쪽 칸에 있는 작은 기호 (왼쪽 그림에 더 가까움)
  const auto = S.analyze(c.d, c.w, c.h);
  assert.strictEqual(auto.pieces.length, 1, '자동으로는 하나로 붙는다');
  const g = S.analyze(c.d, c.w, c.h, { grid: [2, 1] });
  assert.strictEqual(g.pieces.length, 2);
  assert.ok(g.pieces[0].x + g.pieces[0].w <= 301, '왼쪽 조각은 칸 경계를 넘지 않는다');
  assert.ok(g.pieces[1].y <= 33, '작은 기호는 오른쪽 조각에 들어간다');
});

ok('선 안쪽 채우기: 좁은 틈이 열린 머리카락 안쪽도 흰색으로 채운다', () => {
  const c = canvas(300, 300);
  // 머리카락처럼 아래쪽에 좁은 틈(30px)이 열린 모양
  for (let y = 60; y < 260; y++) for (let x = 60; x < 240; x++) {
    const i = (y * 300 + x) * 4, top = y < 66, side = x < 66 || x >= 234, bottom = y >= 254 && (x < 135 || x >= 165);
    if (top || side || bottom) { c.d[i] = c.d[i + 1] = c.d[i + 2] = 20; }
  }
  const res = S.analyze(c.d, c.w, c.h);
  const plain = S.cut(c.d, res, res.pieces[0]), filled = S.cut(c.d, res, res.pieces[0], 6, true);
  const mid = (cut) => cut.rgba[((cut.h >> 1) * cut.w + (cut.w >> 1)) * 4 + 3];
  assert.strictEqual(mid(plain), 0, '채우기 전에는 투명');
  assert.strictEqual(mid(filled), 255, '채운 뒤에는 불투명');
  assert.strictEqual(filled.rgba[3], 0, '바깥 모서리는 여전히 투명');
});

ok('프롬프트: 도장 묶음은 순백 바탕·간격·글자 금지를 요구한다', () => {
  for (const p of P.PACKS) {
    const t = P.pack(p, P.STYLES[0].rules, true);
    assert.ok(t.includes('순백') && t.includes('겹치지 않게') && t.includes('글자'));
    p.items.forEach((_, i) => assert.ok(t.includes(`${i + 1}. `)));
    assert.ok(p.cols * p.rows >= p.items.length);
  }
});

ok('프롬프트: 컷 요청에 장면·이름표·그림체·캐릭터 고정이 들어간다', () => {
  const t = P.cut({ note: '지하철에서 졸다 역을 지나침', shot: 'bust', bg: 'none', follow: 'pose', emotion: '당황', hasSketch: true, hasSheet: true, labels: [{ n: 1, text: '나' }, { n: 2, text: '' }], style: 'STYLE_X' });
  for (const s of ['지하철에서 졸다', '상반신', '당황', '1번 = 나', 'STYLE_X', '캐릭터 시트', '포즈', '4:5']) assert.ok(t.includes(s), s);
  assert.ok(!t.includes('2번'));
  const t2 = P.cut({ note: 'x', hasSketch: false, hasSheet: false, desc: 'DESC_Y', style: 's' });
  assert.ok(t2.includes('DESC_Y') && !t2.includes('낙서'));
});

ok('프롬프트: 캐릭터 설명이 선택지를 문장으로 잇는다', () => {
  const d = P.characterDesc({ kind: '사람', hair: '단발', glasses: '동그란 안경', outfit: '후드티', body: '2등신', traits: ['무기력', '시니컬'], symbol: '볼 터치', extra: '키가 작다.' });
  for (const s of ['단발', '동그란 안경', '후드티', '2등신', '무기력, 시니컬', '볼 터치', '키가 작다.']) assert.ok(d.includes(s), s);
  assert.ok(P.characterDesc({ kind: '동물', kindDetail: '오리' }).includes('오리'));
});

console.log(`\n${n}개 통과`);
