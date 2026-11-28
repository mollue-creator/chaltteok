// 기기 안 저장소 (IndexedDB)
const DB = (() => {
  let dbp;
  function open() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const r = indexedDB.open('chaltteok', 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        for (const s of ['episodes', 'images', 'stamps', 'kv']) d.createObjectStore(s, { keyPath: 'id' });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function run(store, mode, fn) {
    const d = await open();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode);
      const rq = fn(t.objectStore(store));
      t.oncomplete = () => res(rq ? rq.result : undefined);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    });
  }
  return {
    get: (s, k) => run(s, 'readonly', st => st.get(k)),
    all: s => run(s, 'readonly', st => st.getAll()),
    put: (s, v) => run(s, 'readwrite', st => st.put(v)),
    del: (s, k) => run(s, 'readwrite', st => st.delete(k)),
    clear: s => run(s, 'readwrite', st => st.clear()),
  };
})();

function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

// 그림 보관: blob 저장 + 화면용 <img> 캐시
const Img = (() => {
  const cache = new Map();   // id -> HTMLImageElement (로드 완료)
  const pending = new Map(); // id -> Promise
  let onLoad = () => {};
  async function save(blob) {
    const id = 'img_' + uid();
    await DB.put('images', { id, blob });
    return id;
  }
  function get(id) {
    if (cache.has(id)) return Promise.resolve(cache.get(id));
    if (pending.has(id)) return pending.get(id);
    const p = DB.get('images', id).then(rec => new Promise(res => {
      if (!rec) { pending.delete(id); return res(null); }
      const im = new Image();
      im.onload = () => { cache.set(id, im); pending.delete(id); res(im); onLoad(id); };
      im.onerror = () => { pending.delete(id); res(null); };
      im.src = URL.createObjectURL(rec.blob);
    }));
    pending.set(id, p);
    return p;
  }
  function now(id) { if (cache.has(id)) return cache.get(id); get(id); return null; }
  async function blob(id) { const r = await DB.get('images', id); return r ? r.blob : null; }
  async function url(id) { const im = await get(id); return im ? im.src : ''; }
  return { save, get, now, blob, url, setOnLoad: f => { onLoad = f; } };
})();
