/*
 * Service worker. Two jobs, both deliberately narrow:
 *   1. Let browsers install the app.
 *   2. Keep a RUNNING exam alive through a dropped connection: remember the static files (they never change for a
 *      given URL) and the page shell of /student/exam/* so a reload without internet still opens the exam page.
 * It never caches: anything under /api, sign-in or auth, /owner, /admin, other people's pages, or any data.
 * Exam questions and answers live in the browser's IndexedDB, written by the app (lib/examOffline.ts), not here.
 *
 * SW_VERSION must match STATIC_CACHE in lib/examOffline.ts. Bump it to drop every old cache.
 */
const SW_VERSION = "v2";
const STATIC = `static-${SW_VERSION}`;
const SHELL = `exam-shell-${SW_VERSION}`;
const MAX_STATIC_ENTRIES = 400;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name !== STATIC && name !== SHELL) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

// Sign-out on a shared computer: the page asks us to forget the exam page shells.
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "purge-exam-shell") event.waitUntil(caches.delete(SHELL));
});

const OFFLINE_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>You're offline</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif;background:#f7f7f8;color:#1b1b1f;text-align:center;padding:24px}
.c{max-width:360px}h1{font-size:22px;margin:0 0 8px}p{color:#666;line-height:1.5;margin:0 0 20px}button{border:0;border-radius:10px;padding:12px 22px;font-size:15px;font-weight:600;background:#1b1b1f;color:#fff;cursor:pointer}</style></head>
<body><div class="c"><h1>You're offline</h1><p>This page needs an internet connection. Check your connection, then try again. Anything you already saved is safe.</p><button onclick="location.reload()">Try again</button></div></body></html>`;
const offlineResponse = () => new Response(OFFLINE_PAGE, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });

const NEVER_CACHE = ["/api/", "/login", "/auth", "/owner", "/admin", "/teacher", "/set-password", "/reset-password", "/register", "/pwa/"];
const isExamShell = (url) => /^\/student\/exam\/[^/]+\/?$/.test(url.pathname); // the exam page itself, not its review page

async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_STATIC_ENTRIES; i++) await cache.delete(keys[i]);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // other sites (including the database) are never touched
  if (NEVER_CACHE.some((p) => url.pathname.startsWith(p))) {
    if (req.mode === "navigate") event.respondWith(fetch(req).catch(offlineResponse));
    return;
  }

  // Files whose URL changes whenever their content does: safe to keep and serve straight from the cache.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/fonts/")) {
    event.respondWith(
      caches.open(STATIC).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) {
          cache.put(req, res.clone());
          trim(cache);
        }
        return res;
      }),
    );
    return;
  }

  // The running exam's page shell: always try the network first; fall back to the last copy only when offline.
  // (The app primes this copy itself with an "x-exam-shell" request while the connection is good.)
  const isPrime = req.headers.get("x-exam-shell") === "1";
  if (isExamShell(url) && (req.mode === "navigate" || isPrime)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL);
        try {
          const res = await fetch(req);
          if (res.ok && !res.redirected) cache.put(url.pathname + url.search, res.clone());
          return res;
        } catch {
          return (await cache.match(url.pathname + url.search)) || offlineResponse();
        }
      })(),
    );
    return;
  }

  if (req.mode === "navigate") event.respondWith(fetch(req).catch(offlineResponse)); // everything else: network only
});
