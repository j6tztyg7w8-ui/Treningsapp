/* Gjør at appen åpner uten nett. Henter alltid nyeste versjon når du er på nett. */
const CACHE = "treningslogg-v18"; /* Øk tallet hver gang du laster opp nye filer */
const FILES = ["./", "./index.html", "./style.css", "./manifest.json", "./icon.png",
  "./js/oppsett.js", "./js/program.js", "./js/logg.js", "./js/historikk.js", "./js/lagring.js", "./js/bibliotek.js", "./js/start.js"];

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request).then((r) => r || caches.match("./index.html")))
  );
});
