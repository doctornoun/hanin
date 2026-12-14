/* «حنين» — تخزين كامل عشان يشتغل من غير نت */
const VERSION = 'hanin-v5';
const CORE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'assets/css/app.css',
  'assets/fonts/fonts.css',
  'assets/js/data.js',
  'assets/js/stories.js',
  'assets/js/app.js',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/icon-maskable-512.png',
  'assets/icons/apple-touch-icon.png',
  'assets/img/hanin-01-canal.jpg',
  'assets/img/hanin-02-street.jpg',
  'assets/img/hanin-03-balcony.jpg',
  'assets/img/hanin-04-cassette.jpg',
  'assets/img/hanin-05-tv.jpg',
  'assets/img/hanin-06-school.jpg',
  'assets/img/hanin-07-table.jpg',
  'assets/img/hanin-08-roof.jpg',
  'assets/img/hanin-09-radio.jpg',
  'assets/img/hanin-10-bicycle.jpg',
  'assets/img/hanin-11-kettle.jpg',
  'assets/img/hanin-12-taxi.jpg',
  'assets/img/hanin-13-rooftop.jpg',
  'assets/img/hanin-14-album.jpg',
  'assets/audio/rain.mp3',
  'assets/audio/birds.mp3',
  'assets/audio/countryside.mp3',
  'assets/audio/train.mp3',
  'assets/audio/market.mp3',
  'assets/audio/kettle.mp3',
  'assets/audio/cassette.mp3',
  'assets/audio/static.mp3',
  'assets/audio/track-1.mp3',
  'assets/audio/track-2.mp3',
  'assets/audio/track-3.mp3',
  'assets/audio/track-4.mp3',
  'assets/audio/track-5.mp3',
  'assets/audio/track-6.mp3',
  'assets/audio/sabah-voice.mp3',
  'assets/audio/stories/canal.mp3',
  'assets/audio/stories/friday.mp3',
  'assets/audio/stories/tv.mp3',
  'assets/audio/stories/cassette.mp3',
  'assets/audio/stories/roof.mp3',
  'assets/audio/stories/kettle.mp3',
  'assets/audio/stories/geda-teta.mp3',
  'assets/audio/stories/school.mp3'
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    // نضيف الملفات واحدة واحدة عشان لو واحد فشل ما يفشلش التثبيت كله
    await Promise.all(CORE.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    const fonts = await c.match('assets/fonts/fonts.css');
    if (fonts) {
      const css = await fonts.text();
      const urls = Array.from(css.matchAll(/url\(([^)]+)\)/g)).map((m) => m[1].replace(/['"]/g, ''));
      await Promise.all(urls.map((u) => {
        const abs = new URL(u, new URL('assets/fonts/', self.location.href)).href;
        return c.add(new Request(abs, { cache: 'reload' })).catch(() => {});
      }));
    }
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const c = await caches.open(VERSION);
      return (await c.match('index.html')) || fetch(req);
    })());
    return;
  }

  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    const hit = await c.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res && res.ok && res.type === 'basic') c.put(req, res.clone());
      return res;
    } catch (err) {
      return new Response('', { status: 504, statusText: 'offline' });
    }
  })());
});
