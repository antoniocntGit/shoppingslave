/* ShoppingSlave: Service Worker für Offline-Betrieb und Mitteilungen */
importScripts("config.js", "logik.js");
const CACHE = "shoppingslave-" + self.SHOPPINGSLAVE_CONFIG.version;
const KERN = ["./", "index.html", "app.js", "logik.js", "config.js", "manifest.webmanifest", "jost.woff2", "icon-192.png", "icon-512.png", "apple-touch-icon.png"];
const W = self.ShoppingSlave;

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(KERN.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  /* Nur eigene Speicher aufräumen: Optimus liegt auf derselben github.io-Adresse. */
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("shoppingslave-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

/* Zuerst aus dem Netz (Updates kommen ohne Zutun an), nach 3 Sekunden oder offline aus dem Speicher */
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const ablage = r.mode === "navigate" ? "index.html" : r;
    const alt = await c.match(ablage, { ignoreSearch: true });
    if (alt && /\.(woff2|png)$/.test(u.pathname)) return alt;
    const netz = fetch(r.mode === "navigate" ? r : new Request(r, { cache: "no-cache" })).then(async res => {
      if (res.ok) await c.put(ablage, res.clone());
      return res;
    });
    if (!alt) return netz;
    e.waitUntil(netz.catch(() => {}));
    return Promise.race([netz.catch(() => alt), new Promise(ok => setTimeout(() => ok(alt), 3000))]);
  })());
});

const melden = art => { try { const b = new BroadcastChannel("shoppingslave"); b.postMessage(art); b.close(); } catch (_) { /* ohne Belang */ } };
const zeigen = (titel, text, mehr) => self.registration.showNotification(titel, { body: text, icon: "icon-192.png", badge: "badge-96.png", lang: "de-CH", ...mehr });

/* Der Push enthält nur die Nummer des Eintrags. Bezeichnung und Preis kommen aus dem Speicher des Geräts. */
self.addEventListener("push", e => {
  e.waitUntil((async () => {
    let d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) { /* leer */ }
    if (d.art === "test") return zeigen("Mitteilungen sind eingerichtet", "So meldet sich ShoppingSlave, wenn 72 Stunden um sind.", { tag: "test" });
    const x = d.id ? await W.lesen(d.id).catch(() => null) : null;
    if (!x || x.status !== "wartet") return zeigen("ShoppingSlave", x ? "«" + x.name + "» ist bereits entschieden." : "Eine Wartefrist ist abgelaufen.", { tag: d.id || "shoppingslave", silent: true });
    const w = await W.metaLesen("waehrung"), wieder = d.art === "erinnerung";
    melden("neu");
    return zeigen(wieder ? "Noch offen: " + x.name : "Möchtest du das noch kaufen?",
      wieder ? "Die 72 Stunden sind seit gestern um. " + W.betrag(x.preis, w) + ": kaufen oder ins Sparschwein?" : x.name + ", " + W.betrag(x.preis, w) + ". Die 72 Stunden sind um.",
      { tag: x.id, renotify: wieder, requireInteraction: true, data: { id: x.id }, actions: [{ action: "nein", title: "Nein, sparen" }, { action: "ja", title: "Ja, freigeben" }] });
  })());
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  const id = e.notification.data && e.notification.data.id;
  e.waitUntil((async () => {
    if (id && (e.action === "ja" || e.action === "nein")) {
      try {
        const x = await W.veraendern(id, v => W.entscheiden(v, e.action === "ja", Date.now(), true));
        const b = W.betrag(x.preis, await W.metaLesen("waehrung"));
        melden("neu");
        await zeigen(e.action === "ja" ? "Zum Kauf freigegeben" : b + " gespart", e.action === "ja" ? x.name + ", " + b : x.name + " ist abgelehnt, der Betrag liegt im Sparschwein.", { tag: id, silent: true });
        await W.abgleich().catch(() => {});
        return;
      } catch (_) { /* schon entschieden: App öffnen */ }
    }
    /* iOS öffnet teils nur die Startseite. Darum liegt die Nummer zusätzlich im Speicher. */
    if (id) await W.metaSchreiben("zeigen", { id, at: Date.now() }).catch(() => {});
    const ziel = new URL(id ? "./#entscheid=" + id : "./", self.registration.scope).href;
    const offen = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const c = offen.find(k => k.url.startsWith(self.registration.scope));
    if (c) { melden("zeigen"); return c.focus().catch(() => self.clients.openWindow(ziel)); }
    return self.clients.openWindow(ziel);
  })());
});

/* Android: verpassten Abgleich nachholen, sobald wieder Netz da ist */
self.addEventListener("sync", e => { if (e.tag === "abgleich") e.waitUntil(W.abgleich()); });
/* Der Browser hat die Push-Adresse gewechselt */
self.addEventListener("pushsubscriptionchange", e => {
  e.waitUntil((async () => {
    const alt = e.oldSubscription, s = e.newSubscription || (alt && await self.registration.pushManager.subscribe(alt.options));
    if (s) { await W.metaSchreiben("abo", s.toJSON()); await W.abgleich(); }
  })());
});
