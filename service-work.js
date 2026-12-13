const CACHE_NAME = "shopmaster-shell-v1";

const FILES = [
  "./",
  "./index.html",
  "./admin-login.html",
  "./signup.html",
  "./employee-signup.html",
  "./login.html",
  "./dashboard.html",
  "./employee-dashboard.html",
  "./inventory.html",
  "./sales.html",
  "./employees.html",
  "./employee-history.html",
  "./employee-profile.html",
  "./reports.html",
  "./notifications.html",
  "./settings.html",
  "./forgot-password.html",
  "./reset-password.html",
  "./css/style.css",
  "./js/appwrite.js",
  "./js/api.js",
  "./js/auth.js",
  "./js/app.js",
  "./js/theme.js",
  "./js/sales.js",
  "./js/inventory.js",
  "./js/employees.js",
  "./js/employee-history.js",
  "./js/employee-profile.js",
  "./js/admin-dashboard.js",
  "./js/reports.js",
  "./js/notifications.js",
  "./js/settings.js",
  "./js/barcode.js",
  "./js/registration.js"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys.filter(key => key !== CACHE_NAME)
          .map(key => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== "GET" || url.origin !== location.origin) return;

  event.respondWith(
    fetch(request).then(response => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
      }
      return response;
    }).catch(() => caches.match(request))
  );
});