// 제미나이에게 보낼 프롬프트를 만드는 곳 (화면과 무관한 순수 함수)
(function (root) {
  const NO_TEXT = '글자, 말풍선, 효과음, 번호, 라벨, 서명은 절대 넣지 마.';

  const DEFAULT_STYLE = 'doodle';
  const STYLES = [
    { key: 'round', name: '동글동글 굵은 선',
      rules: '굵고 일정한 검은 외곽선, 동글동글하고 단순한 형태, 2등신 비율. 면은 흰색 위주에 연한 색 1~2가지를 평면으로만 칠함. 명암, 그라데이션, 질감 없음. 눈은 점이나 짧은 선.' },
    { key: 'doodle', name: '흑백 펜 낙서',
      rules: '흰 바탕에 검은 펜 선만 쓰는 흑백 낙서 그림체. 선은 중간 굵기로 거의 일정하고, 끝이 둥글며 손으로 그린 듯 살짝 흔들림. 채색, 회색, 명암, 그라데이션 없음. 머리가 큰 2등신, 얼굴은 동그랗고 앞머리는 가운데가 뾰족한 ∧ 모양 두 줄, 귀는 작은 C자. 눈은 작은 검은 점, 입은 아주 작은 선이나 점. 감정은 얼굴보다 머리 주변의 작은 만화 기호(느낌표, 땀방울, 화남 표시, 빙글빙글, 음표, 하트, 말줄임표)로 표현. 몸과 배경은 선 몇 개로만 최소한으로.' },
    { key: 'pastel', name: '가는 선과 연한 색',
      rules: '가늘고 깔끔한 진갈색 선, 연한 파스텔 색을 평면으로 칠함. 부드럽고 차분한 느낌, 2~3등신 비율. 명암은 없거나 한 단계만. 그라데이션 없음.' },
    { key: 'mono', name: '흑백에 포인트 색 하나',
      rules: '검은 선과 흰 면만 사용하고, 포인트 색은 코랄 한 가지만 볼이나 소품에 사용. 단순한 2등신 비율, 눈은 점. 명암, 그라데이션 없음.' },
  ];

  const SHOTS = [
    { key: 'auto', name: '알아서', text: '장면이 가장 잘 전달되는 구도' },
    { key: 'face', name: '얼굴 가까이', text: '얼굴 클로즈업' },
    { key: 'bust', name: '상반신', text: '상반신이 보이는 구도' },
    { key: 'full', name: '전신', text: '전신이 다 보이는 구도' },
    { key: 'far', name: '멀리서', text: '멀리서 본 구도. 장소가 넓게 보이고 인물은 작게' },
    { key: 'top', name: '위에서', text: '위에서 내려다본 구도' },
  ];
  const EMOTIONS = ['기본', '기쁨', '신남', '슬픔', '당황', '화남', '짜증', '놀람', '체념', '졸림', '부끄러움', '멍함'];
  const BGS = [
    { key: 'none', name: '없음', text: '배경 없이 흰 바탕' },
    { key: 'simple', name: '간단히', text: '선 몇 개와 소품 한두 개로만 표현한 간단한 배경' },
    { key: 'full', name: '자세히', text: '어떤 장소인지 잘 보이는 배경. 그래도 그림체는 단순하게' },
  ];
  const FOLLOWS = [
    { key: 'layout', name: '배치만 참고', text: '누가 어디쯤 있는지 위치만 참고해.' },
    { key: 'pose', name: '포즈까지 따름', text: '위치와 포즈, 몸의 방향까지 따라 줘.' },
  ];

  const PACKS = [
    { key: 'angle', cat: 'angle', name: '방향 묶음', frame: '전신', cols: 2, rows: 2,
      items: ['정면', '반측면', '측면', '뒷모습'],
      detail: ['정면을 보고 서 있는 모습', '몸을 살짝 옆으로 돌린 반측면', '완전히 옆을 본 측면', '뒤돌아선 뒷모습'] },
    { key: 'face1', cat: 'face', name: '표정 묶음 1', frame: '상반신', cols: 3, rows: 2,
      items: ['기본', '기쁨', '신남', '슬픔', '당황', '화남'] },
    { key: 'face2', cat: 'face', name: '표정 묶음 2', frame: '상반신', cols: 3, rows: 2,
      items: ['짜증', '놀람', '체념', '졸림', '부끄러움', '멍함'] },
    { key: 'act1', cat: 'action', name: '동작 묶음 1', frame: '전신', cols: 3, rows: 2,
      items: ['걷기', '달리기', '앉기', '눕기', '만세', '손 흔들기'],
      detail: ['옆으로 걸어가는 모습', '급하게 달리는 모습', '의자에 앉아 있는 모습(의자는 그리지 않음)', '바닥에 대자로 누워 있는 모습', '두 팔을 번쩍 든 만세', '한 손을 들어 흔드는 모습'] },
    { key: 'act2', cat: 'action', name: '동작 묶음 2', frame: '전신', cols: 3, rows: 2,
      items: ['좌절', '폰 보기', '먹기', '노트북 하기', '팔짱', '생각하기'],
      detail: ['무릎 꿇고 바닥을 짚은 좌절 자세', '서서 휴대폰을 들여다보는 모습', '무언가를 맛있게 먹는 모습', '앉아서 노트북을 두드리는 모습', '팔짱을 끼고 선 모습', '턱을 괴고 생각하는 모습'] },
  ];

  function join(lines) { return lines.filter(Boolean).join('\n'); }

  // 캐릭터 선택지 → 한 문단 설명
  function characterDesc(c) {
    if (!c) return '';
    const p = [];
    const kind = c.kind || '사람';
    if (kind === '사람') p.push('사람 캐릭터');
    else p.push(`${kind} 캐릭터${c.kindDetail ? ` (${c.kindDetail})` : ''}`);
    if (kind === '사람') {
      if (c.hair) p.push(`머리는 ${c.hair}`);
      if (c.glasses && c.glasses !== '없음') p.push(`${c.glasses}을 씀`);
    }
    if (c.outfit) p.push(`옷은 ${c.outfit}`);
    if (c.body) p.push(`${c.body} 비율`);
    if (c.traits && c.traits.length) p.push(`분위기는 ${c.traits.join(', ')}`);
    if (c.symbol) p.push(`항상 달고 다니는 상징은 ${c.symbol}`);
    let s = p.join(', ') + '.';
    if (c.extra) s += ' ' + c.extra.trim();
    return s;
  }

  function styleCompare(c) {
    return join([
      c.selfie ? '첨부한 사진 속 사람을 닮은 인스타툰 주인공 캐릭터를 만들려고 해. 사진을 그대로 그리지 말고 특징만 살려서 아주 단순한 캐릭터로 바꿔줘.' : '인스타툰(SNS 일상 만화) 주인공 캐릭터를 만들려고 해.',
      `캐릭터: ${characterDesc(c)}`,
      '',
      '이 캐릭터 하나를 서로 다른 그림체 4가지로 그려서 비교하고 싶어. 한 장을 가로 2칸, 세로 2줄로 나누고 칸마다 같은 캐릭터의 정면 전신을 하나씩 그려줘.',
      ...STYLES.map((s, i) => `${['왼쪽 위', '오른쪽 위', '왼쪽 아래', '오른쪽 아래'][i]}: ${s.rules}`),
      '',
      '네 칸 모두 같은 캐릭터여야 하고, 그림체만 달라야 해. 배경은 흰색. 정사각형 그림. ' + NO_TEXT,
    ]);
  }

  // 좋아하는 인스타툰 캡처에서 그림체 규칙만 뽑아 달라고 하기
  function styleFromRefs() {
    return join([
      '첨부한 그림들은 내가 좋아하는 인스타툰 화면이야. 이 그림들의 그림체만 분석해서, 다른 그림을 그릴 때 그대로 따라 할 수 있는 "그림체 규칙" 한 문단(4~6문장)으로 써줘.',
      '꼭 넣을 것: 선(굵기, 색, 매끈한지 삐뚤빼뚤한지), 캐릭터 비율(몇 등신)과 형태, 눈과 입을 그리는 방식, 채색(색 개수, 평면인지 명암이 있는지, 자주 쓰는 색감), 배경을 처리하는 방식, 전체 분위기.',
      '여러 장의 공통점을 중심으로 써줘. 특정 캐릭터의 생김새, 작가 이름, 작품 이름은 넣지 마. 그림체 특징만.',
      '설명이나 인사 없이 규칙 문단만 출력해.',
    ]);
  }

  function candidates(c, style) {
    return join([
      c.selfie ? '첨부한 사진 속 사람을 닮은 인스타툰 주인공 캐릭터 시안을 만들어줘. 사진을 그대로 그리지 말고 특징만 살려서 아주 단순한 캐릭터로.' : '인스타툰(SNS 일상 만화) 주인공 캐릭터 시안을 만들어줘.',
      `캐릭터: ${characterDesc(c)}`,
      `그림체: ${style}`,
      '',
      '서로 다른 디자인 시안 4개를 한 장에 그려줘. 가로 2칸, 세로 2줄로 나누고 칸마다 정면 전신 하나씩. 얼굴형, 눈 모양, 머리 모양, 상징을 표현하는 방식을 시안마다 다르게 해줘.',
      '조건: 그림을 못 그리는 사람도 알아볼 만큼 단순할 것. 작게 줄여도 누군지 알 수 있게 실루엣과 상징이 뚜렷할 것. 매번 똑같이 다시 그리기 쉬울 것.',
      '배경은 흰색. 정사각형 그림. ' + NO_TEXT,
    ]);
  }

  function sheet(c, style, hasRef) {
    return join([
      hasRef ? '첨부한 그림의 캐릭터를 내 인스타툰 주인공으로 확정했어. 이 캐릭터의 캐릭터 시트를 만들어줘.' : '인스타툰 주인공의 캐릭터 시트를 만들어줘.',
      `캐릭터: ${characterDesc(c)}`,
      `그림체: ${style}`,
      '',
      '한 장 안에 다음을 흰 배경 위에 간격을 두고 배치해줘.',
      '윗줄: 정면 전신, 옆모습 전신, 뒷모습 전신',
      '아랫줄: 얼굴 표정 6개 (기본, 기쁨, 슬픔, 당황, 화남, 놀람)',
      hasRef ? '첨부한 그림과 얼굴형, 머리 모양, 옷, 비율, 상징이 완전히 같아야 해.' : '',
      '앞으로 모든 컷에서 이 시트를 기준으로 똑같은 캐릭터를 그릴 거야. 그래서 특징이 분명하고 단순해야 해.',
      '정사각형 그림. ' + NO_TEXT,
    ]);
  }

  function gridFor(n) {
    if (n <= 1) return [1, 1];
    if (n <= 2) return [2, 1];
    if (n <= 4) return [2, 2];
    if (n <= 6) return [3, 2];
    return [3, 3];
  }

  // 도장 묶음: 한 장에 여러 개를 띄워서 그리게 한다
  function pack(p, style, hasSheet, c) {
    const n = p.items.length;
    const [cols, rows] = p.cols ? [p.cols, p.rows] : gridFor(n);
    const list = p.items.map((it, i) => `${i + 1}. ${(p.detail && p.detail[i]) || it}`);
    const who = p.cat === 'prop'
      ? '아래 소품들을 내 인스타툰 그림체로 그려줘.'
      : (hasSheet ? '첨부한 캐릭터 시트의 캐릭터를 얼굴형, 머리, 옷, 비율, 상징까지 똑같이 유지해서 아래 모습들을 그려줘.'
                  : `아래 캐릭터의 여러 모습을 그려줘.\n캐릭터: ${characterDesc(c)}`);
    return join([
      who,
      ...list,
      '',
      `배치: 한 장을 가로 ${cols}칸, 세로 ${rows}줄로 생각하고 왼쪽 위부터 오른쪽으로 순서대로 하나씩 그려줘.`,
      p.cat === 'prop' ? '' : `각 그림은 ${p.frame || '전신'}이 잘리지 않게.`,
      '중요: 나중에 하나씩 오려서 스티커로 쓸 거야. 그래서',
      '- 그림끼리 넉넉히 떨어뜨리고, 서로 닿거나 겹치지 않게',
      '- 배경은 아무것도 없는 순백(#FFFFFF). 그림자, 바닥선, 테두리, 칸을 나누는 선 금지',
      '- 흰색인 부분(얼굴, 옷 등)은 외곽선이 끊기지 않게 완전히 닫아줘',
      '- 땀방울이나 반짝이 같은 효과는 넣지 마',
      `그림체: ${style}`,
      '정사각형 그림. ' + NO_TEXT,
    ]);
  }

  function background(place, style) {
    return join([
      `내 인스타툰에 쓸 배경 그림을 그려줘. 장소: ${place}`,
      '사람이나 캐릭터는 그리지 마. 나중에 캐릭터 스티커를 위에 올릴 거라서, 가운데 아래쪽은 캐릭터가 설 수 있게 비교적 비워 줘.',
      '선은 캐릭터보다 연하게, 색도 연하게 해서 캐릭터가 묻히지 않게.',
      `그림체: ${style}`,
      '세로 4:5 비율, 화면을 꽉 채우게(여백이나 테두리 없이). ' + NO_TEXT,
    ]);
  }

  // 낙서 → 완성 컷
  function cut(o) {
    const shot = SHOTS.find(s => s.key === o.shot) || SHOTS[0];
    const bg = BGS.find(s => s.key === o.bg) || BGS[1];
    const follow = FOLLOWS.find(s => s.key === o.follow) || FOLLOWS[0];
    const att = [];
    if (o.hasSketch) att.push('내 낙서');
    if (o.hasSheet) att.push('캐릭터 시트');
    const attLine = att.length === 2 ? '첨부한 그림 두 장 중 첫 번째는 내 낙서, 두 번째는 캐릭터 시트야.'
      : att.length === 1 ? `첨부한 그림은 ${att[0]}야.` : '';
    const labels = (o.labels || []).filter(l => l.text);
    return join([
      attLine,
      '아래 장면을 인스타툰 한 컷으로 그려줘.',
      `장면: ${o.note || '(장면 설명 없음)'}`,
      `구도: ${o.hasSketch && o.shot === 'auto' ? '낙서의 배치를 따름' : shot.text}`,
      o.emotion && o.emotion !== '기본' ? `주인공 표정: ${o.emotion}` : '',
      `배경: ${bg.text}`,
      '',
      o.hasSketch ? join([
        '낙서 읽는 법: 낙서는 그림을 못 그리는 내가 어린아이 수준으로 대충 그린 배치 메모야. ' + follow.text,
        labels.length ? '낙서 속 번호 뜻: ' + labels.map(l => `${l.n}번 = ${l.text}`).join(', ') : '',
        '낙서의 선, 비율, 서툰 느낌, 번호 동그라미, 글씨는 그림에 옮기지 마. 완성도 있는 그림으로 새로 그려줘.',
        '',
      ]) : '',
      o.hasSheet ? '캐릭터: 캐릭터 시트의 캐릭터를 얼굴형, 머리, 옷, 비율, 상징까지 그대로 유지해줘.'
                 : (o.desc ? `캐릭터: ${o.desc}` : ''),
      `그림체: ${o.style}`,
      '형식: 세로 4:5 비율, 그림이 화면을 꽉 채우게(여백이나 테두리 없이). 나중에 말풍선을 올릴 수 있게 위쪽에 빈 공간을 조금 남겨줘. ' + NO_TEXT,
    ]);
  }

  function fix(text) {
    return join([
      '방금 그린 그림에서 아래 내용만 고쳐줘. 나머지(캐릭터, 그림체, 구도, 비율)는 그대로 유지해.',
      `고칠 점: ${text || '(고칠 점을 적어 주세요)'}`,
      NO_TEXT,
    ]);
  }

  const api = { DEFAULT_STYLE, STYLES, SHOTS, EMOTIONS, BGS, FOLLOWS, PACKS, characterDesc, styleCompare, styleFromRefs, candidates, sheet, pack, background, cut, fix, gridFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Prompts = api;
})(typeof window !== 'undefined' ? window : globalThis);
