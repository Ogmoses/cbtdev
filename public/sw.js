/*
 * A deliberately tiny service worker. Its job is to let browsers install the app.
 * It caches NOTHING, so exam pages, answers and results always come fresh from the server and a new deploy
 * is never hidden behind an old copy. The only thing it does is show a friendly page if a page load fails
 * because the computer is offline.
 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const OFFLINE_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>You're offline</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif;background:#f7f7f8;color:#1b1b1f;text-align:center;padding:24px}
.c{max-width:360px}h1{font-size:22px;margin:0 0 8px}p{color:#666;line-height:1.5;margin:0 0 20px}button{border:0;border-radius:10px;padding:12px 22px;font-size:15px;font-weight:600;background:#1b1b1f;color:#fff;cursor:pointer}</style></head>
<body><div class="c"><h1>You're offline</h1><p>This page needs an internet connection. Check your connection, then try again. Anything you already saved is safe.</p><button onclick="location.reload()">Try again</button></div></body></html>`;

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.mode !== "navigate") return; // everything else goes straight to the network, untouched
  event.respondWith(fetch(req).catch(() => new Response(OFFLINE_PAGE, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } })));
});
