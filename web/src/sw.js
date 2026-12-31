// Keeps the whole app on the phone, so it opens at a door where there is no signal. The build fills
// in the two names below. A new version waits until every page of the old one is closed, because an
// open page may still ask for a file that only the old version has.
const FILES = __FILES__;
const SHELF = "baton-" + __VERSION__;
/** The addresses of the contracts, as the server last gave them. */
const NOTES = "baton-config";

self.addEventListener("install", (e) => e.waitUntil(Promise.all([
  caches.open(SHELF).then((c) => c.addAll(FILES)),
  caches.open(NOTES).then((c) => c.add("/api/config")).catch(() => {}),
])));

self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name !== SHELF && name !== NOTES) await caches.delete(name);
  await self.clients.claim();
})()));

/** One bar of signal can be worse than none, so nobody waits longer than this for an answer. */
async function fresh(request, seconds) {
  const res = await fetch(request, { signal: AbortSignal.timeout(seconds * 1000) });
  if (res.status >= 500) throw new Error("The server is not well.");
  return res;
}

self.addEventListener("fetch", (e) => {
  const { request } = e;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== "GET" || origin !== location.origin) return;
  if (pathname === "/api/config") {
    e.respondWith(fresh(request, 4).then(async (res) => {
      if (res.ok) await (await caches.open(NOTES)).put(request, res.clone());
      return res;
    }).catch(async () => (await caches.match(request)) ?? Response.error()));
  } else if (request.mode === "navigate") {
    e.respondWith(fresh(request, 4).catch(async () => (await caches.match("/")) ?? Response.error()));
  } else if (!pathname.startsWith("/api/")) {
    // The big pictures are not kept, but there is a small one of the same thing.
    e.respondWith(caches.match(request).then((kept) => kept ?? fetch(request).catch(async () =>
      (await caches.match(pathname.replace(".webp", "-half.webp"))) ?? Response.error())));
  }
});
