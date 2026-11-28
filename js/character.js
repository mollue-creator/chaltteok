// 내 캐릭터: 정하기 → 그림체 → 시안 → 캐릭터 시트 → 도장 세트
let S = null;        // 설정 (캐릭터, 그림체, 시트)
let STAMPS = [];     // 도장 목록

const CATS = [
  { key: 'angle', name: '방향' }, { key: 'face', name: '표정' }, { key: 'action', name: '동작' },
  { key: 'bg', name: '배경' }, { key: 'prop', name: '소품' }, { key: 'etc', name: '기타' },
];
const QUADS = ['왼쪽 위', '오른쪽 위', '왼쪽 아래', '오른쪽 아래'];
// 5×5 표정 시트의 칸 순서대로 붙일 이름 (왼쪽 위부터 오른쪽으로)
const FACE25 = [
  '기본', '신남', '걱정', '깜짝', '울음',
  '화남', '흥', '어질어질', '부끄', '못마땅',
  '멍', '알아챔', { name: '옆모습 왼쪽', cat: 'angle' }, { name: '옆모습 오른쪽', cat: 'angle' }, { name: '뒷모습', cat: 'angle' },
  '흥얼흥얼', '웃음', '두근두근', '이불 속', '엎드려 짜증',
  '꾸벅꾸벅', '궁금', '시무룩', '하트', '진땀',
].map(n => typeof n === 'string' ? { name: n, cat: 'face' } : n);

async function loadSettings() {
  S = (await DB.get('kv', 'settings')) || { id: 'settings' };
  S.char = S.char || { kind: '사람', selfie: false, body: '2등신', traits: [] };
  const def = Prompts.STYLES.find(s => s.key === Prompts.DEFAULT_STYLE);
  if (!S.styleRules) { S.styleKey = def.key; S.styleRules = def.rules; }
  // 예전 기본 그림체를 그대로 두었다면 새 기본(흑백 펜 낙서)으로
  else if (S.styleKey === 'round' && !S.styleCmpId) { S.styleKey = def.key; S.styleRules = def.rules; }
  else if (S.styleKey && S.styleKey !== 'custom') { const cur = Prompts.STYLES.find(s => s.key === S.styleKey); if (cur) S.styleRules = cur.rules; }
  STAMPS = (await DB.all('stamps')).sort((a, b) => a.created - b.created);
}
function saveS() { return DB.put('kv', S); }
function hasCharacter() { return !!(S.sheetId || STAMPS.some(s => s.cat !== 'bg' && s.cat !== 'prop')); }

function stampImg(st, cls = '') {
  const im = h('img', { class: cls, alt: st.name, draggable: 'false' });
  Img.url(st.imageId).then(u => { im.src = u; });
  return im;
}
function idImg(id, cls = '') {
  const im = h('img', { class: cls, draggable: 'false' });
  if (id) Img.url(id).then(u => { im.src = u; });
  return im;
}
// 불러온 그림을 적당한 크기의 JPEG로 저장
async function storePhoto(file, maxSide = 1800) {
  const c = await blobToCanvas(file, maxSide);
  const id = await Img.save(await canvasBlob(c, 'image/jpeg', 0.92));
  return { id, w: c.width, h: c.height };
}
async function attachById(id, name) {
  if (!id) return [];
  const b = await Img.blob(id);
  return b ? [{ name, blob: b }] : [];
}

const Char = (() => {
  let step = 1;
  const STEPS = ['캐릭터 정하기', '그림체', '시안', '캐릭터 시트', '도장 세트'];

  function open(n) {
    step = n || S.charStep || 1;
    show('char'); render();
  }
  function go(n) { step = n; S.charStep = n; saveS(); render(); window.scrollTo(0, 0); }

  function render() {
    const nav = $('#charNav'); nav.innerHTML = '';
    STEPS.forEach((name, i) => nav.append(h('button', { class: 'step-tab' + (step === i + 1 ? ' on' : ''), onclick: () => go(i + 1) }, h('b', {}, String(i + 1)), name)));
    const body = $('#charBody'); body.innerHTML = '';
    body.append([step1, step2, step3, step4, step5][step - 1]());
  }
  const nextBtn = (label, n) => h('div', { class: 'next-row' }, h('button', { class: 'btn accent big', onclick: () => go(n) }, label));

  // 1. 캐릭터 정하기
  function step1() {
    const c = S.char;
    const descEl = h('p', { class: 'desc-preview' });
    const upd = () => { descEl.textContent = Prompts.characterDesc(c); saveS(); };
    const field = (label, key, options, opt = {}) => {
      const row = h('div', { class: 'f-row' }, h('label', {}, label));
      let inp = null;
      const ch = chips(options, c[key], v => { c[key] = v; if (inp) inp.value = ''; upd(); if (opt.rerender) render(); }, opt);
      row.append(ch);
      if (opt.custom) {
        inp = h('input', { class: 'field inline', placeholder: '직접 입력', maxlength: 30, oninput: () => { c[key] = inp.value.trim(); $$('.chip', ch).forEach(b => b.classList.remove('on')); upd(); } });
        if (c[key] && !options.includes(c[key])) inp.value = c[key];
        row.append(inp);
      }
      return row;
    };
    const el = h('div', { class: 'card' },
      h('h2', {}, '어떤 캐릭터인가요?'),
      h('p', { class: 'help' }, '누르기만 하면 돼요. 단순할수록 매번 똑같이 그려져요.'),
      field('종류', 'kind', ['사람', '동물', '사물·먹을 것', '정체불명 덩어리'], { rerender: true }));
    if (c.kind !== '사람') {
      const d = h('input', { class: 'field', placeholder: c.kind === '동물' ? '어떤 동물? 예: 오리, 고양이' : '어떤 것? 예: 식빵, 물방울', maxlength: 30, value: c.kindDetail || '', oninput: () => { c.kindDetail = d.value.trim(); upd(); } });
      el.append(h('div', { class: 'f-row' }, h('label', {}, '무엇'), d));
    }
    const selfie = h('div', { class: 'f-row' }, h('label', {}, '출발점'),
      chips([{ key: 'new', name: '완전히 새로' }, { key: 'me', name: '나를 닮게' }], c.selfie ? 'me' : 'new', v => { c.selfie = v === 'me'; upd(); render(); }));
    el.append(selfie);
    if (c.selfie) el.append(h('p', { class: 'help indent' }, '제미나이에 프롬프트를 붙여 넣을 때 내 사진을 직접 첨부하세요. 사진은 이 앱을 거치지 않아요.'));
    if (c.kind === '사람') {
      el.append(field('머리', 'hair', ['단발', '긴 생머리', '묶은 머리', '똥머리', '곱슬', '짧은 머리'], { custom: true, toggle: true }));
      el.append(field('안경', 'glasses', ['없음', '동그란 안경', '뿔테 안경'], { toggle: true }));
    }
    el.append(
      field('옷', 'outfit', ['후드티', '맨투맨', '셔츠', '원피스', '트레이닝복'], { custom: true, toggle: true }),
      field('비율', 'body', ['2등신', '3등신']),
      field('분위기 (2개까지)', 'traits', ['무기력', '발랄', '시니컬', '소심', '덤벙', '다정', '예민', '엉뚱'], { multi: true, max: 2 }),
      field('상징 하나', 'symbol', ['볼 터치', '머리핀', '후드 모자', '삐죽 나온 머리 한 가닥', '큰 안경', '늘 든 커피 컵'], { custom: true, toggle: true }),
      h('p', { class: 'help indent' }, '상징은 항상 달고 다니는 것 하나예요. 이게 있어야 작게 그려도 누군지 알아봐요.'));
    const ex = h('textarea', { class: 'field', rows: 2, placeholder: '더 알려 줄 것 (없어도 돼요). 예: 눈이 늘 반쯤 감겨 있다', oninput: () => { c.extra = ex.value; upd(); } });
    ex.value = c.extra || '';
    el.append(h('div', { class: 'f-row' }, h('label', {}, '추가 설명'), ex), h('div', { class: 'f-row' }, h('label', {}, '정리하면'), descEl), nextBtn('다음: 그림체 고르기', 2));
    upd();
    return el;
  }

  // 한 장에 2×2로 그려진 그림에서 한 칸 고르기
  function quadPicker(imageId, onPick, picked) {
    const wrap = h('div', { class: 'quad' }, idImg(imageId));
    QUADS.forEach((q, i) => wrap.append(h('button', { class: 'quad-btn q' + i + (picked === i ? ' on' : ''), onclick: () => onPick(i) }, h('span', {}, String(i + 1)))));
    return wrap;
  }

  // 2. 그림체
  function step2() {
    const el = h('div', {});
    const ta = h('textarea', { class: 'field', rows: 5, oninput: () => { S.styleRules = ta.value; S.styleKey = 'custom'; saveS(); $$('.style-card', el).forEach(b => b.classList.remove('on')); } });
    ta.value = S.styleRules;
    const refCard = geminiCard({
      title: '좋아하는 인스타툰의 느낌으로 맞추기',
      desc: '마음에 드는 인스타툰 화면을 3~5장 캡처해 두세요. 제미나이에 캡처를 첨부하고 프롬프트를 붙여 넣으면 그림체를 글로 정리해 줘요. 그 답을 복사한 뒤 아래 버튼을 누르면 내 그림체 규칙으로 들어가요.',
      prompt: () => Prompts.styleFromRefs(),
      geminiNote: '캡처한 그림들을 직접 첨부하고 붙여 넣어요',
    });
    refCard.el.append(h('div', { class: 'next-row' }, h('button', { class: 'btn', onclick: async () => {
      let t = ''; try { t = await navigator.clipboard.readText(); } catch (_) {}
      if (!t || !t.trim()) return toast('복사된 글이 없어요. 아래 "직접 고치기" 칸에 붙여 넣으세요');
      ta.value = t.trim(); S.styleRules = ta.value; S.styleKey = 'custom'; await saveS();
      $$('.style-card', el).forEach(b => b.classList.remove('on'));
      ta.scrollIntoView({ block: 'center', behavior: 'smooth' }); toast('내 그림체 규칙에 넣었어요');
    } }, '제미나이의 답 붙여 넣기')));
    el.append(h('div', { class: 'card' }, refCard.el));
    const card = geminiCard({
      title: '아직 원하는 느낌이 없다면: 그림체 4가지 비교',
      desc: '결과를 불러온 뒤 마음에 드는 칸을 누르면 그 그림체가 내 그림체로 저장돼요.',
      prompt: () => Prompts.styleCompare(S.char),
      geminiNote: S.char.selfie ? '내 사진도 같이 첨부해요. 결과 그림은 사진 앱에 저장해요' : null,
      onImport: async f => { S.styleCmpId = (await storePhoto(f)).id; await saveS(); render(); toast('마음에 드는 칸을 눌러 주세요'); },
    });
    el.append(h('div', { class: 'card' }, card.el));
    if (S.styleCmpId) {
      const idx = Prompts.STYLES.findIndex(s => s.key === S.styleKey);
      el.append(h('div', { class: 'card' }, h('h3', {}, '어느 그림체가 좋아요?'),
        quadPicker(S.styleCmpId, i => { const st = Prompts.STYLES[i]; S.styleKey = st.key; S.styleRules = st.rules; saveS(); render(); toast(`"${st.name}"로 정했어요`); }, idx)));
    }
    el.append(h('div', { class: 'card' },
      h('h3', {}, '내 그림체 규칙'),
      h('p', { class: 'help' }, '그림 없이 글만 보고 골라도 돼요. 이 문장이 앞으로 모든 요청에 붙어요.'),
      h('div', { class: 'style-list' }, Prompts.STYLES.map(st => h('button', { class: 'style-card' + (S.styleKey === st.key ? ' on' : ''), onclick: () => { S.styleKey = st.key; S.styleRules = st.rules; saveS(); render(); } }, h('b', {}, st.name), h('span', {}, st.rules)))),
      h('label', { class: 'mini' }, '직접 고치기'), ta,
      nextBtn('다음: 시안 뽑기', 3)));
    return el;
  }

  // 3. 시안
  function step3() {
    const el = h('div', {});
    const card = geminiCard({
      title: '캐릭터 시안 4개 뽑기',
      desc: '고른 그림체로 서로 다른 디자인 4개를 뽑아요. 마음에 드는 게 없으면 제미나이에서 "다시 4개"라고 하면 돼요.',
      prompt: () => Prompts.candidates(S.char, S.styleRules),
      geminiNote: S.char.selfie ? '내 사진도 같이 첨부해요. 결과 그림은 사진 앱에 저장해요' : null,
      onImport: async f => { S.candId = (await storePhoto(f)).id; S.candPick = null; await saveS(); render(); toast('마음에 드는 시안을 눌러 주세요'); },
    });
    el.append(h('div', { class: 'card' }, card.el));
    if (S.candId) el.append(h('div', { class: 'card' }, h('h3', {}, '어느 시안으로 할까요?'),
      quadPicker(S.candId, async i => {
        const im = await Img.get(S.candId); if (!im) return;
        const w = im.naturalWidth / 2, hh = im.naturalHeight / 2, c = mkCanvas(Math.round(w), Math.round(hh));
        c.getContext('2d').drawImage(im, (i % 2) * w, (i >> 1) * hh, w, hh, 0, 0, c.width, c.height);
        S.refId = await Img.save(await canvasBlob(c, 'image/jpeg', 0.92)); S.candPick = i; await saveS(); render(); toast(`${i + 1}번 시안으로 정했어요`);
      }, S.candPick)));
    if (S.refId) el.append(h('div', { class: 'card row' }, idImg(S.refId, 'ref-thumb'), h('div', {}, h('h3', {}, '확정한 시안'), h('p', { class: 'help' }, '다음 단계에서 이 그림이 캐릭터 시트 요청에 첨부돼요. 눈을 더 작게 하는 식의 수정은 제미나이 대화에서 하고, 고친 그림을 다시 불러오면 돼요.'),
      h('button', { class: 'btn ghost', onclick: async () => { const f = await pickFile(); if (!f) return; S.refId = (await storePhoto(f)).id; await saveS(); render(); } }, '다른 그림으로 바꾸기'))));
    el.append(nextBtn(S.refId ? '다음: 캐릭터 시트 만들기' : '건너뛰고 캐릭터 시트 만들기', 4));
    return el;
  }

  // 4. 캐릭터 시트
  function step4() {
    const el = h('div', {});
    const card = geminiCard({
      title: '캐릭터 시트 만들기',
      desc: '정면, 옆모습, 뒷모습, 표정 6개가 담긴 기준 그림이에요. 한 번 만들면 이후 모든 요청에 자동으로 첨부돼요.',
      prompt: () => Prompts.sheet(S.char, S.styleRules, !!S.refId),
      attachments: S.refId ? () => attachById(S.refId, '확정-시안.jpg') : null,
      attachLabel: '확정한 시안 보내기',
      onImport: async f => { S.sheetId = (await storePhoto(f, 2048)).id; await saveS(); render(); toast('캐릭터 시트를 저장했어요'); },
    });
    el.append(h('div', { class: 'card' }, card.el));
    if (S.sheetId) el.append(h('div', { class: 'card' }, h('h3', {}, '내 캐릭터 시트'), idImg(S.sheetId, 'sheet-img'), nextBtn('다음: 도장 세트 만들기', 5)));
    return el;
  }

  // 5. 도장 세트
  function step5() {
    const el = h('div', {});
    // 보관함
    const lib = h('div', { class: 'card' }, h('h2', {}, `내 도장 ${STAMPS.length}개`));
    if (!STAMPS.length) lib.append(h('p', { class: 'help' }, '아직 도장이 없어요. 아래 묶음을 하나씩 만들어 보세요. 방향 묶음부터 추천해요.'));
    for (const cat of CATS) {
      const list = STAMPS.filter(s => s.cat === cat.key); if (!list.length) continue;
      lib.append(h('h4', {}, cat.name), h('div', { class: 'stamp-grid' }, list.map(st => h('button', { class: 'stamp' + (st.cat === 'bg' ? ' bg' : ''), onclick: () => stampMenu(st) }, stampImg(st), h('span', {}, st.name)))));
    }
    el.append(lib);
    // 묶음
    const packs = h('div', { class: 'card' }, h('h2', {}, '도장 묶음 만들기'),
      h('p', { class: 'help' }, S.sheetId ? '묶음마다 제미나이를 한 번 다녀오면 돼요. 결과를 불러오면 자동으로 하나씩 잘라 드려요.' : '캐릭터 시트가 아직 없어요. 4단계에서 먼저 만들면 캐릭터가 훨씬 일정하게 나와요.'));
    for (const p of Prompts.PACKS) {
      const done = p.items.filter(n => STAMPS.some(s => s.cat === p.cat && s.name === n)).length;
      packs.append(h('details', { class: 'pack' }, h('summary', {}, h('b', {}, p.name), h('span', { class: 'pack-items' }, p.items.join(', ')), done ? h('span', { class: 'done' }, `${done}/${p.items.length}`) : null),
        geminiCard({
          prompt: () => Prompts.pack(p, S.styleRules, !!S.sheetId, S.char),
          attachments: S.sheetId ? () => attachById(S.sheetId, '캐릭터-시트.jpg') : null, attachLabel: '캐릭터 시트 보내기',
          importLabel: '결과 불러와서 자르기',
          onImport: f => openSlicer(f, { names: p.items, cat: p.cat, grid: [p.cols, p.rows] }),
        }).el));
    }
    // 직접 정하는 묶음
    const customState = { text: '', cat: 'action' };
    const cin = h('input', { class: 'field', placeholder: '예: 양치하기, 요가하기, 장 보기 (쉼표로 구분, 6개까지)', maxlength: 120, oninput: () => { customState.text = cin.value; } });
    const items = () => customState.text.split(/[,，\n]/).map(s => s.trim()).filter(Boolean).slice(0, 6);
    packs.append(h('details', { class: 'pack' }, h('summary', {}, h('b', {}, '새 도장 추가'), h('span', { class: 'pack-items' }, '필요한 포즈나 소품을 직접 적어요')),
      h('div', { class: 'f-row' }, h('label', {}, '종류'), chips([{ key: 'action', name: '동작' }, { key: 'face', name: '표정' }, { key: 'prop', name: '소품' }], customState.cat, v => { customState.cat = v; })),
      cin,
      geminiCard({
        prompt: () => { const it = items(); return it.length ? Prompts.pack({ cat: customState.cat, items: it, frame: customState.cat === 'face' ? '상반신' : '전신' }, S.styleRules, !!S.sheetId, S.char) : '(위 칸에 도장 이름을 먼저 적어 주세요)'; },
        attachments: () => customState.cat !== 'prop' && S.sheetId ? attachById(S.sheetId, '캐릭터-시트.jpg') : Promise.resolve([]), attachLabel: '캐릭터 시트 보내기',
        importLabel: '결과 불러와서 자르기',
        onImport: f => openSlicer(f, { names: items(), cat: customState.cat, grid: Prompts.gridFor(items().length) }),
      }).el));
    // 배경
    const bin = h('input', { class: 'field', placeholder: '예: 내 방, 사무실 책상, 지하철 안, 카페', maxlength: 60 });
    packs.append(h('details', { class: 'pack' }, h('summary', {}, h('b', {}, '배경 도장'), h('span', { class: 'pack-items' }, '자주 나오는 장소를 한 장씩')),
      bin,
      geminiCard({
        prompt: () => Prompts.background(bin.value.trim() || '(위 칸에 장소를 먼저 적어 주세요)', S.styleRules),
        importLabel: '결과를 배경 도장으로 저장',
        onImport: async f => {
          const r = await storePhoto(f, 1600);
          await addStamp({ cat: 'bg', name: bin.value.trim() || '배경', imageId: r.id, w: r.w, h: r.h });
          render(); toast('배경 도장을 저장했어요');
        },
      }).el));
    packs.append(h('div', { class: 'next-row' }, h('button', { class: 'btn', onclick: async () => { const f = await pickFile(); if (f) openSlicer(f, { names: [], cat: 'etc' }); } }, '가진 그림에서 도장 만들기')));
    el.append(packs);
    // 이미 가진 표정 시트 (5×5)
    el.insertBefore(h('div', { class: 'card row' },
      h('div', { class: 'grow' }, h('h3', {}, '가진 표정 시트로 한 번에 만들기'),
        h('p', { class: 'help' }, '한 캐릭터의 표정이 5칸 × 5줄로 그려진 그림이 있으면, 25개를 한 번에 도장으로 잘라 이름까지 붙여요. 시트는 캐릭터 시트로도 저장돼요.')),
      h('button', { class: 'btn accent', onclick: async () => {
        const f = await pickFile(); if (!f) return;
        const n = await openSlicer(f, { names: FACE25, cat: 'face', grid: [5, 5], asSheet: true });
        if (n && S.styleKey !== 'custom') { S.styleKey = 'doodle'; S.styleRules = Prompts.STYLES.find(x => x.key === 'doodle').rules; await saveS(); }
      } }, '표정 시트 불러오기')), packs);
    return el;
  }

  async function addStamp(o) {
    const st = Object.assign({ id: 'st_' + uid(), created: Date.now() }, o);
    await DB.put('stamps', st); STAMPS.push(st); return st;
  }
  async function stampMenu(st) {
    const r = await modal({ title: st.name, body: [h('div', { class: 'stamp-big' }, stampImg(st)),
      h('div', { class: 'f-row' }, h('label', {}, '종류'), chips(CATS, st.cat, v => { st.cat = v; DB.put('stamps', st); }))],
      buttons: [{ label: '삭제', value: 'del', kind: 'danger' }, { label: '이름 바꾸기', value: 'ren' }, { label: '닫기', value: null, kind: 'accent' }] });
    if (r === 'ren') { const n = await promptBox('도장 이름', st.name, { max: 20 }); if (n && n.trim()) { st.name = n.trim(); await DB.put('stamps', st); } }
    if (r === 'del' && await confirmBox(`"${st.name}" 도장을 지울까요?`, '지우기', true)) { await DB.del('stamps', st.id); STAMPS = STAMPS.filter(s => s.id !== st.id); }
    if (!$('#char').hidden) render();
  }

  // 자동 자르기 창
  const GRIDS = [{ key: 'auto', name: '자동' }, { key: '2x2', name: '2×2' }, { key: '3x2', name: '3×2' }, { key: '3x3', name: '3×3' }, { key: '4x4', name: '4×4' }, { key: '5x5', name: '5×5' }];
  async function openSlicer(file, { names, cat, grid, asSheet }) {
    names = (names || []).map(n => typeof n === 'string' ? { name: n } : n);
    const src = await blobToCanvas(file, 2048);
    const sctx = src.getContext('2d', { willReadFrequently: true });
    const data = sctx.getImageData(0, 0, src.width, src.height).data;
    let res, tol = 30, manualMode = false, sel = new Set(), drag = null, fill = true, useSheet = !!asSheet;
    let gridKey = grid ? `${grid[0]}x${grid[1]}` : 'auto';
    const view = h('canvas', { class: 'slice-view' });
    const listEl = h('div', { class: 'slice-list' });
    const info = h('p', { class: 'help' });
    const k = Math.min(1, 900 / src.width); view.width = Math.round(src.width * k); view.height = Math.round(src.height * k);
    const analyze = () => {
      const g = gridKey === 'auto' ? null : gridKey.split('x').map(Number);
      res = Slicer.analyze(data, src.width, src.height, { tol, grid: g });
      res.pieces.forEach((p, i) => { p.name = (names[i] && names[i].name) || `도장 ${i + 1}`; p.cat = names[i] && names[i].cat; });
      sel = new Set(); paint();
    };
    const pieceCanvas = p => { const c = Slicer.cut(data, res, p, 6, fill); const cv = mkCanvas(c.w, c.h); cv.getContext('2d').putImageData(new ImageData(c.rgba, c.w, c.h), 0, 0); return cv; };
    function paint() {
      const ctx = view.getContext('2d'); ctx.clearRect(0, 0, view.width, view.height); ctx.drawImage(src, 0, 0, view.width, view.height);
      res.pieces.forEach((p, i) => {
        const on = sel.has(p);
        ctx.lineWidth = on ? 4 : 2; ctx.strokeStyle = on ? '#FF5C39' : '#2F6BFF'; ctx.strokeRect(p.x * k, p.y * k, p.w * k, p.h * k);
        ctx.fillStyle = on ? '#FF5C39' : '#2F6BFF'; ctx.fillRect(p.x * k, p.y * k, 26, 26);
        ctx.fillStyle = '#fff'; ctx.font = '700 16px Pretendard, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(i + 1), p.x * k + 13, p.y * k + 14);
      });
      if (drag) { ctx.setLineDash([6, 4]); ctx.lineWidth = 2; ctx.strokeStyle = '#FF5C39'; ctx.strokeRect(drag.x * k, drag.y * k, drag.w * k, drag.h * k); ctx.setLineDash([]); }
      listEl.innerHTML = '';
      res.pieces.forEach((p, i) => {
        const cv = pieceCanvas(p); cv.className = 'slice-thumb';
        const inp = h('input', { class: 'field', value: p.name, maxlength: 20, oninput: () => { p.name = inp.value; } });
        listEl.append(h('div', { class: 'slice-item' + (sel.has(p) ? ' on' : '') }, h('b', {}, String(i + 1)), cv, inp));
      });
      const want = names.length;
      info.textContent = `${res.pieces.length}개로 나눴어요.` + (want && want !== res.pieces.length ? ` 요청한 것은 ${want}개예요. 그림이 칸에 맞춰 반듯하게 놓여 있다면 아래 "나누기"에서 칸 수를 골라 보세요. 그래도 틀리면 조각을 눌러 합치거나 빼고, 빠진 것은 "직접 범위 그리기"로 추가하세요.` : ' 이름이 맞는지 확인하세요.');
      mergeBtn.disabled = sel.size < 2; delBtn.disabled = sel.size < 1;
    }
    const pt = e => { const r = view.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * src.width, (e.clientY - r.top) / r.height * src.height]; };
    view.addEventListener('pointerdown', e => {
      const [x, y] = pt(e);
      if (manualMode) { drag = { x0: x, y0: y, x, y, w: 0, h: 0 }; view.setPointerCapture(e.pointerId); return; }
      const hit = res.pieces.slice().reverse().find(p => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h);
      if (hit) { sel.has(hit) ? sel.delete(hit) : sel.add(hit); paint(); }
    });
    view.addEventListener('pointermove', e => { if (!drag) return; const [x, y] = pt(e); drag.x = Math.min(drag.x0, x); drag.y = Math.min(drag.y0, y); drag.w = Math.abs(x - drag.x0); drag.h = Math.abs(y - drag.y0); paint(); });
    view.addEventListener('pointerup', () => {
      if (!drag) return; const d = drag; drag = null;
      if (d.w > 20 && d.h > 20) {
        const np = Slicer.manual(res, d);
        // 범위가 겹친 기존 조각은 다시 잰다
        const kept = [];
        for (const p of res.pieces) { const b = boxOf(p.label); if (b) kept.push(Object.assign(p, b)); }
        if (np) { np.name = `도장 ${kept.length + 1}`; kept.push(np); }
        res.pieces = kept;
      }
      manualMode = false; manBtn.classList.remove('on'); paint();
    });
    const boxOf = label => { const t = Slicer.merge(res, [{ label }]); return t; };
    const mergeBtn = h('button', { class: 'btn', onclick: () => { const arr = res.pieces.filter(p => sel.has(p)); const b = Slicer.merge(res, arr); Object.assign(arr[0], b); res.pieces = res.pieces.filter(p => p === arr[0] || !sel.has(p)); sel = new Set(); paint(); } }, '고른 조각 합치기');
    const delBtn = h('button', { class: 'btn', onclick: () => { res.pieces = res.pieces.filter(p => !sel.has(p)); sel = new Set(); paint(); } }, '고른 조각 빼기');
    const manBtn = h('button', { class: 'btn', onclick: () => { manualMode = !manualMode; manBtn.classList.toggle('on', manualMode); if (manualMode) toast('그림 위에서 끌어서 범위를 그리세요'); } }, '직접 범위 그리기');
    let curCat = cat;
    analyze();
    const r = await modal({ title: '도장으로 자르기', wide: true, body: [
      info,
      h('div', { class: 'slice-wrap' }, h('div', { class: 'slice-left' }, view,
        h('div', { class: 'slice-tools' }, mergeBtn, delBtn, manBtn),
        h('div', { class: 'f-row' }, h('label', {}, '나누기'), chips(GRIDS, gridKey, v => { gridKey = v; analyze(); })),
        h('div', { class: 'f-row' }, h('label', {}, '바탕 지우기'), chips([{ key: 18, name: '약하게' }, { key: 30, name: '보통' }, { key: 48, name: '강하게' }], tol, v => { tol = v; analyze(); })),
        h('label', { class: 'check' }, h('input', Object.assign({ type: 'checkbox', onchange: e => { fill = e.target.checked; paint(); } }, fill ? { checked: true } : {})), '선 안쪽을 흰색으로 채우기 (색 있는 배경 위에서 머리카락 등이 비치지 않게)'),
        h('label', { class: 'check' }, h('input', Object.assign({ type: 'checkbox', onchange: e => { useSheet = e.target.checked; } }, useSheet ? { checked: true } : {})), '이 그림을 캐릭터 시트로도 쓰기 (제미나이 요청에 자동 첨부)'),
        names.some(n => n.cat) ? null : h('div', { class: 'f-row' }, h('label', {}, '종류'), chips(CATS.filter(c => c.key !== 'bg'), curCat, v => { curCat = v; }))),
        listEl),
    ], buttons: [{ label: '취소', value: null }, { label: '도장으로 저장', value: 'save', kind: 'accent' }] });
    if (r !== 'save') return;
    for (const p of res.pieces) {
      let cv = pieceCanvas(p);
      const m = Math.max(cv.width, cv.height);
      if (m > 900) { const s = 900 / m, c2 = mkCanvas(Math.round(cv.width * s), Math.round(cv.height * s)); c2.getContext('2d').drawImage(cv, 0, 0, c2.width, c2.height); cv = c2; }
      const imageId = await Img.save(await canvasBlob(cv, 'image/png'));
      await addStamp({ cat: p.cat || curCat, name: (p.name || '도장').trim() || '도장', imageId, w: cv.width, h: cv.height });
    }
    if (useSheet) { S.sheetId = await Img.save(await canvasBlob(src, 'image/jpeg', 0.92)); await saveS(); }
    toast(`도장 ${res.pieces.length}개를 저장했어요`);
    if (!$('#char').hidden) render();
    return res.pieces.length;
  }

  return { open, render, openSlicer, addStamp, stampMenu };
})();
