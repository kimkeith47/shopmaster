
const CACHE_NAME = "shopmaster-shell-v4";

const FILES = [
  "./",
  "./index.html",
  "./chat.html",
  "./signup.html",
  "./billing.html",
  "./payment-callback.html",
  "./dashboard.html",
  "./employee-dashboard.html",
  "./inventory.html",
  "./sales.html",
  "./css/style.css",
  "./js/appwrite.js",
  "./js/api.js",
  "./js/chat.js",
  "./js/billing.js",
  "./js/payment-callback.js",
  "./js/plan-selection.js",
  "./js/auth.js",
  "./js/app.js",
  "./js/theme.js",
  "./js/admin-dashboard.js",
  "./js/inventory.js",
  "./js/sales.js"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async cache => {
      await Promise.all(
        FILES.map(async file => {
          try {
            const response = await fetch(file);
            if (response.ok) {
              await cache.put(file, response);
            }
          } catch (err) {
            console.warn("Could not cache:", file);
          }
        })
      );
      await self.skipWaiting();
    })
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key.startsWith("shopmaster-shell-") &&
                         key !== CACHE_NAME)
          .map(key => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);

  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin
  ) return;

  event.respondWith(
    fetch(request).then(response => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME)
          .then(cache => cache.put(request, copy));
      }
      return response;
    }).catch(async () => {
      return await caches.match(request) ||
        Response.error();
    })
  );
});
