// Keeps a copy of the site on the device. after-build.mjs fills in the version and the files.
const CACHE = "site-__VERSION__";
const FILES = ["__FILES__"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k.startsWith("site-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin) return;
  // Pages: newest first, the copy when there is no internet. Files with a fixed name: the copy first.
  const copy = async () => {
    const found = await caches.match(request, { ignoreSearch: true });
    // A worker reads its settings from its own address. A saved file has the address without them, a new answer has not.
    return found && request.destination === "worker" ? new Response(found.body, { headers: found.headers }) : found;
  };
  e.respondWith(request.mode === "navigate"
    ? fetch(request).catch(async () => (await copy()) ?? (await caches.match("/")) ?? Response.error())
    : copy().then((found) => found ?? fetch(request)));
});
