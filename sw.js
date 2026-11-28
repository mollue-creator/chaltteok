// 오프라인에서도 열리게 앱 파일을 보관한다. 새 버전을 올릴 때 VERSION을 바꾼다.
const VERSION = 'v2';
const SHELL = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-180.png',
  'js/db.js', 'js/prompts.js', 'js/slicer.js', 'js/art.js', 'js/ui.js', 'js/character.js', 'js/editor.js', 'js/app.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open('shell-' + VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('shell-') && k !== 'shell-' + VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    // 앱 파일: 새 것을 먼저 받아 보고, 안 되면 보관한 것
    e.respondWith(fetch(req).then(res => { const copy = res.clone(); caches.open('shell-' + VERSION).then(c => c.put(req, copy)); return res; }).catch(() => caches.match(req).then(r => r || caches.match('index.html'))));
  } else if (/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/.test(url.host)) {
    // 글꼴: 보관한 것을 먼저
    e.respondWith(caches.open('fonts').then(c => c.match(req).then(hit => hit || fetch(req).then(res => { c.put(req, res.clone()); return res; }))));
  }
});
