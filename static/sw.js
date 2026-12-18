// Service worker: lets the website install as an app, opens instantly,
// shows a friendly screen when there is no internet, and shows plant alerts.
// Bump the version whenever the website changes, so installed apps fetch the new files.
const CACHE = 'sprout-v42';
const VOICE = 'sprout-voice';   // Minty's recorded lines: kept across updates
const SHELL = ['/js/focus.js', '/offline.html', '/js/offline.js', '/icons/icon-192.png', '/icons/icon.svg'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== VOICE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // Live plant data is never cached, so the app never shows old readings as if they were new.
  if (new URL(req.url).pathname.startsWith('/api/')) return;
  // Minty's recorded lines (static/voice): from the device first, so the tour speaks at once, even offline.
  const path = new URL(req.url).pathname;
  if (path.startsWith('/voice/') && path.endsWith('.mp3')) {
    event.respondWith(caches.open(VOICE).then(c => c.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) c.put(req, res.clone());
      return res;
    }))));
    return;
  }
  if (req.mode === 'navigate') {
    // Pages: always try the internet first; without it, show the offline screen.
    event.respondWith(fetch(req).catch(() => caches.match('/offline.html')));   // it shows the last reading kept in the browser
    return;
  }
  // JS and CSS with ?v= (the page asks for them so): the address changes with every update, so a copy on the
  // device is always the right one. From the device first: pages open at once, also as an installed app.
  const url = new URL(req.url);
  if (/^\/(js|css)\//.test(url.pathname) && url.searchParams.has('v')) {
    event.respondWith(caches.open(CACHE).then(c => c.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) c.put(req, res.clone());
      return res;
    }).catch(() => c.match(req, { ignoreSearch: true })))));   // offline after an update: the last copy kept
    return;
  }
  // Other files (icons, the voice list): internet first (so updates arrive at once), cached copy when offline.
  event.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req)));
});

// A push alert from the server: arrives even when the app is closed.
self.addEventListener('push', event => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (err) { d = { body: event.data && event.data.text() }; }
  event.waitUntil(self.registration.showNotification(d.title || 'Sprout', {
    body: d.body || '', tag: d.tag, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png',
  }));
});

// Tapping a plant alert opens the app (or brings it to the front).
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      const open = list.find(c => new URL(c.url).origin === location.origin);
      return open ? open.focus() : self.clients.openWindow('/');
    }));
});
