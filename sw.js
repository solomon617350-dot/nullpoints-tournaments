/* Only cache the public, static HTML shell. Never intercept Supabase or account requests. */
const CACHE = "np-static-shell-v4";
const scopeURL = new URL(self.registration.scope);
self.addEventListener("install", event => { self.skipWaiting(); });
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith("np-static-shell-") && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== "GET" || request.mode !== "navigate" || url.origin !== scopeURL.origin ||
      (url.pathname !== scopeURL.pathname && url.pathname !== scopeURL.pathname+"index.html") || url.search) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(request, { cache: "reload" });
      if (response.ok && response.type === "basic") {
        try { await cache.put(scopeURL.href, response.clone()); } catch {}
      }
      return response;
    } catch (error) {
      const fallback = await cache.match(scopeURL.href);
      if (fallback) return fallback;
      throw error;
    }
  })());
});
