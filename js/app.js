// 홈, 설정, 백업, 시작
const App = (() => {
  async function home() {
    show('home');
    const top = $('#homeTop'); top.innerHTML = '';
    if (!hasCharacter()) {
      top.append(h('div', { class: 'card hero' }, h('div', {}, h('h2', {}, '먼저 내 캐릭터를 만들어요'),
        h('p', { class: 'help' }, '몇 가지만 고르면 제미나이가 시안을 그려 줘요. 캐릭터가 정해지면 정면, 측면, 표정, 동작을 도장으로 만들어 두고 눌러서 써요.')),
        h('button', { class: 'btn accent big', onclick: () => Char.open() }, '캐릭터 만들기')));
    } else {
      top.append(h('div', { class: 'card row slim' }, S.sheetId ? idImg(S.sheetId, 'ref-thumb') : null,
        h('div', { class: 'grow' }, h('h3', {}, '내 캐릭터'), h('p', { class: 'help' }, `도장 ${STAMPS.length}개 · ${(Prompts.STYLES.find(s => s.key === S.styleKey) || { name: '직접 정한 그림체' }).name}`)),
        h('button', { class: 'btn', onclick: () => Char.open(5) }, '도장 관리')));
    }
    const grid = $('#epGrid'); grid.innerHTML = '';
    grid.append(h('button', { class: 'ep new', onclick: () => Ed.open(null) }, h('div', { class: 'ep-thumb plus' }, '+'), h('b', {}, '새 에피소드')));
    const eps = (await DB.all('episodes')).sort((a, b) => b.updated - a.updated);
    for (const e of eps) {
      const im = h('img', { alt: '', draggable: 'false' });
      Ed.thumbOf(e.pages[0]).then(u => { im.src = u; });
      grid.append(h('div', { class: 'ep' },
        h('button', { class: 'ep-open', onclick: () => Ed.open(e.id) }, h('div', { class: 'ep-thumb' }, im), h('b', {}, e.title), h('span', {}, `${e.pages.length}컷 · ${fmtDate(e.updated)}`)),
        h('button', { class: 'ep-more', html: icon('more'), onclick: () => epMenu(e) })));
    }
    const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
    $('#installHint').hidden = !!standalone;
  }

  async function epMenu(e) {
    const r = await modal({ title: e.title, body: [], buttons: [{ label: '삭제', value: 'del', kind: 'danger' }, { label: '복제', value: 'dup' }, { label: '닫기', value: null, kind: 'accent' }] });
    if (r === 'dup') { const c = JSON.parse(JSON.stringify(e)); c.id = 'ep_' + uid(); c.title = e.title + ' 사본'; c.updated = Date.now(); c.pages.forEach(p => { p.id = 'pg_' + uid(); }); await DB.put('episodes', c); }
    if (r === 'del' && await confirmBox(`"${e.title}"을(를) 지울까요? 되돌릴 수 없어요.`, '지우기', true)) await DB.del('episodes', e.id);
    if (r) home();
  }

  const toDataURL = blob => new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
  async function backup() {
    toast('백업 파일을 만드는 중이에요');
    const images = [];
    for (const im of await DB.all('images')) images.push({ id: im.id, data: await toDataURL(im.blob) });
    const data = { app: 'chaltteok', version: 1, at: Date.now(), settings: S, stamps: await DB.all('stamps'), episodes: await DB.all('episodes'), images };
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const d = new Date(), name = `찰떡툰-백업-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.json`;
    const r = await shareFiles([{ name, blob }], '찰떡툰 백업');
    if (r === 'downloaded') toast('백업 파일을 내려받았어요');
  }
  async function restore() {
    const f = await pickFile('backupInput'); if (!f) return;
    let data; try { data = JSON.parse(await f.text()); } catch (e) { return toast('백업 파일이 아니에요'); }
    if (data.app !== 'chaltteok') return toast('찰떡툰 백업 파일이 아니에요');
    if (!await confirmBox('백업을 불러올까요? 같은 항목은 백업 내용으로 바뀌어요.', '불러오기')) return;
    for (const im of data.images || []) await DB.put('images', { id: im.id, blob: await (await fetch(im.data)).blob() });
    for (const st of data.stamps || []) await DB.put('stamps', st);
    for (const e of data.episodes || []) await DB.put('episodes', e);
    if (data.settings) await DB.put('kv', data.settings);
    await loadSettings(); toast('백업을 불러왔어요'); home();
  }

  async function settings() {
    const ta = h('textarea', { class: 'field', rows: 5, oninput: () => { S.styleRules = ta.value; S.styleKey = 'custom'; saveS(); } }); ta.value = S.styleRules;
    let usage = '';
    try { const e = await navigator.storage.estimate(); usage = `지금 ${(e.usage / 1048576).toFixed(1)}MB를 쓰고 있어요.`; } catch (_) {}
    await modal({ title: '설정', body: [
      h('label', { class: 'mini' }, '내 그림체 규칙 (모든 요청에 붙는 문장)'), ta,
      h('label', { class: 'mini' }, '백업'),
      h('p', { class: 'help' }, `그림은 이 아이패드 안에만 있어요. ${usage} 가끔 백업 파일을 만들어 파일 앱이나 아이클라우드에 넣어 두세요.`),
      h('div', { class: 'pop-row' }, h('button', { class: 'btn', onclick: backup }, '백업 파일 만들기'), h('button', { class: 'btn ghost', onclick: () => { closeModal(null); restore(); } }, '백업 불러오기')),
    ], buttons: [{ label: '닫기', value: null, kind: 'accent' }] });
  }

  async function init() {
    await loadSettings();
    Ed.init();
    $('#btnChar').onclick = () => Char.open();
    $('#btnSettings').onclick = settings;
    $('#charBack').innerHTML = icon('back'); $('#charBack').onclick = home;
    $('#modalWrap').addEventListener('pointerdown', e => { if (e.target.id === 'modalWrap') closeModal(null); });
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
    if (document.fonts) for (const f of Art.FONTS) document.fonts.load(`700 20px "${f.key}"`, '가나다 ABC 123').catch(() => {});
    home();
  }
  return { init, home };
})();
window.addEventListener('DOMContentLoaded', App.init);
