/* Only cache the public, static HTML shell. Never intercept Supabase or account requests. */
const CACHE = "np-static-shell-v14";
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
      (url.pathname !== scopeURL.pathname && url.pathname !== scopeURL.pathname+"index.html")) return;
  // Allow only public navigation parameters. Auth callbacks, password recovery, and cache-busting requests bypass this worker.
  if ([...url.searchParams.keys()].some(key => !["np_page","np_event","np_view","np_checkin"].includes(key))) return;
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

self.addEventListener("notificationclick", event => {
  const id = event.notification.data?.tournamentId;
  event.notification.close();
  if (typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({type:"window",includeUncontrolled:true});
    const client = windows.find(c=>{
      const u=new URL(c.url);
      return u.origin===scopeURL.origin&&(u.pathname===scopeURL.pathname||u.pathname===scopeURL.pathname+"index.html");
    });
    if(client){await client.focus();client.postMessage({type:"NP_OPEN_CHECKIN",id});return;}
    const url=new URL(scopeURL.href);url.searchParams.set("np_checkin",id);
    await self.clients.openWindow(url.href);
  })());
});
