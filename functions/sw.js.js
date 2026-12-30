// Cloudflare Pages Function — dynamic service worker.
//
// Replaces the static /sw.js. Returns the SW source with the cache-bust
// token derived from CF_PAGES_COMMIT_SHA, so every deploy gets a fresh
// cache name automatically. No more manual `tfgn-vNN` bumps in PRs.
//
// Why a function instead of a static file:
//   The browser detects a new SW only when /sw.js bytes change. Without
//   build-time substitution we had to manually edit the version string on
//   every deploy. With CF Pages auto-injecting the commit hash, the SW
//   bytes change naturally on every deploy.
//
// Local dev / preview without CF env: BUILD falls back to "dev" so the
// file still parses and runs.

export async function onRequest({ env }) {
  const sha = env.CF_PAGES_COMMIT_SHA || 'dev';
  const BUILD = String(sha).substring(0, 7);

  const SW = `// TFUGEN Service Worker — minimal shell cache.
// Strategy:
//   shell (index.html & friends) — cache-first, refreshed in the background
//   everything else of ours      — network-first, cache as offline fallback
//   API / REST / fonts           — bypassed entirely
// Build: ${BUILD} (auto-injected from CF_PAGES_COMMIT_SHA)

const CACHE = 'tfgn-${BUILD}';
// '/' and this deploy's app.js are ESSENTIAL: an install that cannot get both fails, and the previous
// worker (with its matching pair) stays (15/10/2026: a swallowed failure still activated and deleted the
// old cache, so the next open with no signal had no app). '/index.html' is not fetched separately any
// more: it was the same 170 KB a second time on every install.
// The two tail scripts (16/10/2026, BACKLOG 14.11) are part of the page as much as app.js is.
const ESSENTIAL = ['/', '/app.js?v=${BUILD}', '/app.js?p=t1&v=${BUILD}', '/app.js?p=t2&v=${BUILD}'];
const EXTRA = ['/manifest.webmanifest', '/icon.svg', '/logo.jpg'];
const SHELL = ESSENTIAL.concat(EXTRA, ['/index.html']);
// /app.js (10/10/2026) is the page's main script, cut out of index.html by the server: it
// is shell, and its ?v= is this deploy. /?inline=1 is the fallback page when it fails to
// load: always from the network, never the cached shell (or the fallback would loop).
// supabase-js is the whole login. Without it _sbBoot leaves _sbClient null,
// the boot path falls through to showLogin(), and typing the password answers
// "Supabase \u05d0\u05d9\u05e0\u05d5 \u05d6\u05de\u05d9\u05df" \u2014 a message that erases itself after 2.5s. So a cold
// open with no signal locked the MANAGER out of data already on the device
// (employee mode has no such dependency and got in fine). It is cross-origin,
// so it needs crossorigin="anonymous" on the tag (index.html) to come back as
// a CORS response rather than an opaque one a worker may not cache.
const VENDOR = [
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js',
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE).then((c) => Promise.all([
      c.addAll(ESSENTIAL),
      Promise.all(EXTRA.map((u) => c.add(u).catch(() => {}))),
      // One at a time: one vendor URL that 404s must not take the shell with it.
      Promise.all(VENDOR.map((u) => c.add(new Request(u, { mode: 'cors' })).catch(() => {}))),
    ]))
  );
});

self.addEventListener('activate', (e) => {
  let replaced = false;
  e.waitUntil(
    caches.keys()
      .then((keys) => { replaced = keys.some((k) => k !== CACHE && /^tfgn-/.test(k)); return Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))); })
      .then(() => self.clients.claim())
      // Tell every open tab a new version is ready (the pill). Only when this worker replaced an older
      // one: on the very first visit there is nothing new to tell (15/10/2026).
      .then(() => (replaced ? self.clients.matchAll({ type: 'window' }) : []))
      .then((clients) => clients.forEach((c) => c.postMessage({ type: 'sw-updated', cache: CACHE })))
  );
});

function isShell(req) {
  try {
    const u = new URL(req.url);
    if (/[?&]inline=1/.test(u.search)) return false;
    if (req.mode === 'navigate') return true;
    return u.origin === self.location.origin && (SHELL.indexOf(u.pathname) >= 0 || u.pathname === '/app.js');
  } catch (err) {
    return false;
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = req.url;
  // Bypass: Supabase REST/Storage, our /api/*, Claude direct calls, analytics
  if (
    url.includes('supabase.co') ||
    url.includes('/api/') ||
    url.includes('anthropic.com') ||
    url.includes('googleapis.com')
  ) {
    return;
  }
  // /chat (25/10/2026, Michael: "to update the assistant I have to go into the other app"): this worker served the
  // chat page from its own cache as a navigation, and only a new app worker, installed when the app was opened,
  // let a new chat page in. The chat is not this app's page: always from the network, and /chat-sw.js does its pop-ups.
  try { const pn = new URL(url).pathname; if (pn === '/chat' || pn.indexOf('/chat-') === 0) return;
    // /go/<kind>/<token> (30/12/2026): a redirect to /api, straight from the network like /api itself, never the cached shell
    if (pn.indexOf('/go/') === 0) return; } catch (err) { /* not a URL: as before */ }

  // Keep the freshest copy around, but never let a cache error break the page.
  const isVendor = VENDOR.indexOf(url.split('?')[0]) >= 0;
  const store = (resp) => {
    if (resp && resp.ok && (resp.type === 'basic' || (isVendor && resp.type === 'cors'))) {
      const copy = resp.clone();
      caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
    }
    return resp;
  };

  // index.html is ~1.4MB (250KB over the wire). Network-first made every
  // single open wait for that download, even though the bytes only change on
  // a deploy. Serve the cached shell straight away and refresh it in the
  // background instead — a deploy still reaches the user, because /sw.js is
  // no-cache, the new worker re-fills SHELL on install, and the page shows
  // the "new version" pill the moment that worker activates.
  // app.js is matched EXACTLY (15/10/2026): with ignoreSearch the new page's /app.js?v=new was answered
  // with the cached /app.js?v=old, the new HTML ran with the old script. Its ?v= never changes content,
  // so a hit needs no refresh, and a miss goes to the network.
  if (isShell(req) && new URL(req.url).pathname === '/app.js') {
    e.respondWith(caches.match(req, { cacheName: CACHE }).then((hit) => hit || fetch(req).then(store)));
    return;
  }
  // The page itself: from this worker's cache, which holds the page of THIS deploy, filled at install.
  // It is not refreshed in the background any more: that wrote the next deploy's HTML into this
  // deploy's cache, next to this deploy's app.js. A new deploy arrives with its own worker (the pill).
  if (isShell(req)) {
    e.respondWith(
      caches.match(req, { cacheName: CACHE, ignoreSearch: true }).then((hit) => {
        if (hit) return hit;
        return fetch(req).then(store).catch(() => caches.match('/', { cacheName: CACHE }));
      })
    );
    return;
  }

  // A vendor script must come from the cache the moment the network is gone,
  // and must never fall back to index.html: nosniff refuses to execute an
  // HTML document as a script, so the page would break in a way that reads as
  // "the app is broken" rather than "you are offline".
  if (isVendor) {
    e.respondWith(
      caches.match(req, { cacheName: CACHE }).then((hit) => {
        if (hit) { e.waitUntil(fetch(req).then(store).catch(() => {})); return hit; }
        return fetch(req).then(store);
      })
    );
    return;
  }

  e.respondWith(
    fetch(req)
      .then(store)
      // Only a navigation may fall back to the shell. A script or a stylesheet
      // served index.html is refused by nosniff and looks like a broken app.
      .catch(() => caches.match(req).then((r) => r || (req.mode === 'navigate' ? caches.match('/') : Promise.reject(new Error('offline')))))
  );
});
`;

  return new Response(SW, {
    status: 200,
    headers: {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'no-cache, must-revalidate',
      'Service-Worker-Allowed': '/'
    }
  });
}
