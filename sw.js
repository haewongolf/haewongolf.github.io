// 🔔 해원골프 아이폰 홈 화면 앱 알림 (2026-12-07) — https://haewongolf.github.io/sw.js
//  연습장 서버가 '빈 신호'(웹 푸시)를 보내면 이 파일이 깨어나 서버 appNotice 를 물어보고 그 내용을 알림으로 띄움
//  (안드로이드 앱이 30분마다 묻는 것과 같은 답 — 이벤트·깜짝 할인은 "(광고)", 이용권 끝나기는 개인 알림)
//  상태(켜짐·since·열쇠·띄운 id)는 앱 화면(AppView)이 IndexedDB "hwwp" 에 넣어 줌
const API = 'https://script.google.com/macros/s/AKfycbztbVcQCRfSmx2ebEp4oUlJvkOOguSVWX6M1rrhuzjvT0ifWBO49a9HMvCnqMXb9D4k/exec';
const ICON = 'apple-touch-icon.png';

function idb() {
  return new Promise((res, rej) => {
    const q = indexedDB.open('hwwp', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('kv');
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  });
}
async function kv(key, val) {
  const db = await idb();
  return new Promise((res, rej) => {
    const tx = db.transaction('kv', val === undefined ? 'readonly' : 'readwrite'), st = tx.objectStore('kv');
    const q = val === undefined ? st.get(key) : st.put(val, key);
    q.onsuccess = () => res(val === undefined ? q.result : val);
    q.onerror = () => rej(q.error);
  });
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', e => e.waitUntil(onPush()));
async function onPush() {
  const st = (await kv('st').catch(() => null)) || {};
  if (!st.on) return;
  let items = null;
  try {
    const u = API + '?action=appNotice&since=' + (Number(st.since) || 0) + (st.k ? '&k=' + st.k : '') + '&_=' + Date.now();
    const j = await (await fetch(u, { cache: 'no-store' })).json();
    if (j && j.status === 'success') items = Array.isArray(j.items) ? j.items : [];
  } catch (e) {}
  // 서버를 못 읽으면 (아이폰은 신호를 받으면 꼭 알림을 띄워야 해서) 짧은 안내
  if (items === null) return self.registration.showNotification('해원스크린골프', { body: '새 소식이 있어요 · 앱에서 확인해 주세요', icon: ICON, tag: 'hw-more', data: { url: './app.html' } });
  const seen = new Set(st.seen || []), shows = [];
  let since = Number(st.since) || 0;
  for (const it of items) {
    if (!it || !it.id || seen.has(it.id)) continue;
    seen.add(it.id);
    if (!it.p) since = Math.max(since, Number(it.at) || 0);   // 개인 알림(p)은 since 를 안 움직임 (안드로이드와 같음)
    shows.push(self.registration.showNotification(String(it.t || '해원스크린골프'), { body: String(it.b || ''), icon: ICON, tag: 'hw-' + it.id, data: { url: './app.html' } }));
  }
  await kv('st', Object.assign({}, st, { since, seen: Array.from(seen).slice(-60) })).catch(() => {});
  await Promise.all(shows);
}

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './app.html', self.registration.scope).href;
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) { if ('focus' in c) { try { await c.focus(); return; } catch (err) {} } }
    if (self.clients.openWindow) await self.clients.openWindow(url);
  })());
});
