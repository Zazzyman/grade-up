/* Keeps a copy of the app on the device so it opens without a signal.
   With a signal, the newest version always wins. Nothing you type passes through here. */
const CACHE = "grade-up-4";
const CORE = ["./", "manifest.webmanifest", "icon-192.png", "apple-touch-icon.png"];
const FONTS = ["https://fonts.googleapis.com", "https://fonts.gstatic.com"];

/* The lettering comes along on the first visit too. If it can't, the app still installs and tries again as it's used. */
async function lettering(c) {
  const page = await (await c.match("./")).text();
  await Promise.all([...page.matchAll(/href="(https:\/\/fonts\.googleapis\.com\/css2[^"]+)"/g)].map(async m => {
    const url = m[1].replace(/&amp;/g, "&"), css = await fetch(url, {mode: "cors"}); if (!css.ok) return;
    const text = await css.clone().text(); await c.put(url, css);
    const part = text.includes("/* latin */") ? /\/\* latin \*\/[^}]*?url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g : /url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g;
    await Promise.all([...new Set([...text.matchAll(part)].map(x => x[1]))].map(async u => { const r = await fetch(u, {mode: "cors"}); if (r.ok) await c.put(u, r); }));
  }));
}

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, {cache: "reload"}))).then(() => lettering(c).catch(() => {}))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("grade-up-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const keep = async (key, res) => { if (res.ok || res.type === "opaque") { const c = await caches.open(CACHE); await c.put(key, res.clone()); } return res; };

async function newest(req, key) {
  const net = fetch(req, {cache: "no-cache"}).then(r => keep(key, r));
  net.catch(() => {});
  const saved = await caches.match(key);
  if (!saved) return net;
  const slow = new Promise(done => setTimeout(() => done(saved), 3500));
  return Promise.race([net.then(r => r.ok ? r : saved, () => saved), slow]);
}

self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET") return;
  if (url.origin === self.location.origin) {
    if (!url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
    e.respondWith(newest(req, req.mode === "navigate" ? "./" : url.origin + url.pathname));
  } else if (FONTS.includes(url.origin)) {
    e.respondWith(caches.match(req, {ignoreVary: true}).then(hit => hit || fetch(req).then(r => keep(req, r))));
  }
});
