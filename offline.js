"use strict";

const cacheName = "airmere-station-2";
const appFiles = ["index.html", "style.css", "hero.css", "station.css", "app.js", "specimen.js", "station.js",
  "assets/pressure.webp", "assets/wind.webp", "assets/cloud.webp", "assets/summit.webp", "assets/ridge.webp"];
const urls = new Set(appFiles.map(file => new URL(file, self.registration.scope).href));

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([...urls].map(url => new Request(url, {cache:"reload"})));
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith("airmere-station-") && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  const page = new URL("index.html", self.registration.scope).href;
  const key = url.href === self.registration.scope ? page : url.href;
  if (!urls.has(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    try {
      const response = await fetch(event.request);
      if (response.ok) await cache.put(key, response.clone());
      return response;
    } catch (error) {
      const offline = await cache.match(key);
      if (offline) return offline;
      throw error;
    }
  })());
});
