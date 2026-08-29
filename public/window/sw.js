const CACHE_NAME = 'yi-shan-chuang-offline-v1';
const APP_HOME = '/window/index.html';
const OFFLINE_ASSETS = [
  APP_HOME,
  '/window/style.css',
  '/window/script.js',
  '/window/manifest.webmanifest',
  '/window/icons/icon-192.png',
  '/window/icons/icon-512.png',
  '/window/icons/apple-touch-icon.png',
  '/window/assets/audio/day.m4a',
  '/window/assets/audio/night.m4a'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(OFFLINE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

async function cachedFullResponse(url) {
  const cache = await caches.open(CACHE_NAME);
  let response = await cache.match(url);

  if (!response) {
    response = await fetch(url);
    if (response.ok) await cache.put(url, response.clone());
  }

  return response;
}

// iPhone/Safari 播放 m4a 时会请求字节范围。Cache Storage 保存的是完整文件，
// 因此离线时需要由 Service Worker 切出对应片段并返回 206。
async function rangeResponse(request) {
  const full = await cachedFullResponse(request.url);
  if (!full || !full.ok) return full;

  const range = request.headers.get('range') || '';
  const match = /bytes=(\d*)-(\d*)/.exec(range);
  if (!match) return full;

  const bytes = await full.arrayBuffer();
  const size = bytes.byteLength;
  const start = match[1] ? Number(match[1]) : 0;
  const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;

  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${size}` }
    });
  }

  return new Response(bytes.slice(start, end + 1), {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Accept-Ranges': 'bytes',
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Content-Length': String(end - start + 1),
      'Content-Type': full.headers.get('Content-Type') || 'audio/mp4'
    }
  });
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith('/window/')) return;

  if (request.headers.has('range')) {
    event.respondWith(rangeResponse(request));
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;

    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    } catch (error) {
      if (request.mode === 'navigate') {
        const fallback = await cache.match(APP_HOME);
        if (fallback) return fallback;
      }
      throw error;
    }
  })());
});
