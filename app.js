/* ShoppingSlave: Oberfläche. Rechenregeln und Speicher stehen in logik.js. */
(() => {
"use strict";
const W = self.ShoppingSlave, $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const WT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"], WTL = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const MO = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const z2 = n => String(n).padStart(2, "0");
const datum = t => { const d = new Date(t); return z2(d.getDate()) + "." + z2(d.getMonth() + 1) + "." + d.getFullYear(); };
const uhr = t => { const d = new Date(t); return z2(d.getHours()) + ":" + z2(d.getMinutes()); };
const kurz = t => WT[new Date(t).getDay()] + ", " + datum(t).slice(0, 6) + ", " + uhr(t);
const lang = t => WTL[new Date(t).getDay()] + ", " + datum(t) + ", " + uhr(t);
const anz = (n, ein, mehr) => n + " " + (n === 1 ? ein : mehr);

let liste = [], waehrung = "CHF", tab = "liste", entschiedenTab = "abgelehnt", monatWahl = null, geplant = new Set();
let versuch = 0, push = "aus", vapid = null, offenId = null, bearbeiten = null, gezeigt = null, faelligStand = "";
const geld = rp => W.betrag(rp, waehrung);

/* ---------- Drei Nächte ---------- */
function mond(f) {
  if (f <= 0.01) return '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="7.25"/></svg>';
  if (f >= 0.995) return '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="7.25" style="fill:var(--salbei);stroke:var(--salbei)"/></svg>';
  const r = 7.25, x = (r * Math.abs(1 - 2 * f)).toFixed(2);
  return `<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="${r}"/><path d="M8 .75A${r} ${r} 0 0 1 8 15.25A${x} ${r} 0 0 ${f < 0.5 ? 0 : 1} 8 .75Z"/></svg>`;
}
const monde = p => p.map(mond).join("");
const naechte = (p, gross) => `<span class="naechte${gross ? " gross" : ""}" aria-hidden="true">${monde(p)}</span>`;
const SCHWEIN = '<svg viewBox="0 0 120 96" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M33 75v13h12v-7c8 1.600 16 1.600 24 0v7h12V75c6-3.400 10.500-8 13-13.500h9.500a3 3 0 0 0 3-3v-14a3 3 0 0 0-3-3h-8.700c-2-5-5-9-9.300-12.300l1.800-12.700c-7.200 1-12.800 4-16.300 8.300-4.300-1-8.800-1.500-13.500-1.500-23.500 0-39 12.200-39 29.200 0 9.500 5 17.500 16.500 23.500z"/><path d="M45 31c5-1.300 11-1.600 17-.9M82.500 45v.1M18.500 46c-6 1-9.500-1.500-9.500-5s4.500-4.500 5.500-1.500-3 5.500-7 4.500"/><circle cx="54" cy="9" r="6.500"/></svg>';

/* ---------- Ansichten ---------- */
const nachFrist = (a, b) => a.faellig - b.faellig;
function zeichnen() {
  const jetzt = Date.now(), y = scrollY;
  $("titel").textContent = tab === "liste" ? "Warteliste" : "Sparschwein";
  for (const b of document.querySelectorAll("[data-tab]")) b.dataset.tab === tab ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current");
  $("haupt").innerHTML = tab === "liste" ? ansichtListe(jetzt) : ansichtSchwein(jetzt);
  faelligStand = liste.filter(e => W.istFaellig(e, jetzt)).map(e => e.id).join();
  if (tab === "schwein") zaehlen();
  scrollTo(0, y);
}
function hinweis() {
  if (!liste.some(e => e.status === "wartet")) return "";
  const knopf = '<button class="k" data-tu="push">Mitteilungen einschalten</button>';
  if (push === "installieren") return '<div class="hinweis"><p>Für die Mitteilung nach 72 Stunden muss ShoppingSlave auf dem Home-Bildschirm liegen: in Safari auf «Teilen» und dann auf «Zum Home-Bildschirm» tippen.</p></div>';
  if (push === "aus") return `<div class="hinweis"><p>ShoppingSlave fragt nach 72 Stunden nach, auch wenn die App geschlossen ist. Dafür braucht es deine Erlaubnis.</p>${knopf}</div>`;
  if (push === "fehler") return '<div class="hinweis"><p>Der Push-Dienst ist nicht erreichbar. Neue Mitteilungen werden eingeplant, sobald die App wieder online ist.</p><button class="t" data-tu="nochmals">Erneut versuchen</button></div>';
  return "";
}
function ansichtListe(jetzt) {
  const offen = liste.filter(e => e.status === "wartet").sort(nachFrist), da = offen.filter(e => W.istFaellig(e, jetzt)), rest = offen.filter(e => !W.istFaellig(e, jetzt));
  if (!offen.length) {
    const erste = !liste.length;
    return `<div class="leer">${naechte([0, 0, 0], true)}<p>${erste ? "Notiere hier, was du gern kaufen möchtest. Nach drei Nächten entscheidest du." : "Gerade wartet nichts. Der nächste Wunsch kommt bestimmt."}</p><button class="k" data-tu="neu">Kauf erfassen</button></div>`;
  }
  const summe = offen.reduce((s, e) => s + e.preis, 0);
  return `<p class="unter">${anz(offen.length, "Kauf", "Käufe")}, zusammen ${geld(summe)}</p>${hinweis()}`
    + (da.length ? `<section aria-label="Entscheidung fällig">${da.map(e => `<article class="faellig"><button class="oben" data-id="${e.id}"><b>${esc(e.name)}</b><span class="p">${geld(e.preis)}</span></button><p>Die 72 Stunden sind um. Möchtest du das noch kaufen?</p><div class="paar"><button class="k" data-nein="${e.id}">Nein, sparen</button><button class="k zweit" data-ja="${e.id}">Ja, freigeben</button></div></article>`).join("")}</section>` : "")
    + (rest.length ? `${da.length ? '<div class="teil"><h2>In der Wartefrist</h2></div>' : ""}<ul>${rest.map(e => `<li><button class="zeile" data-id="${e.id}"><b>${esc(e.name)}</b><span class="p">${geld(e.preis)}</span><span class="f" data-frist="${e.id}">${naechte(W.phasen(e, jetzt))}<span>${W.restText(e.faellig - jetzt)}</span></span><span class="f rechts"><span class="vh">bis </span>${kurz(e.faellig)}</span></button></li>`).join("")}</ul>` : "");
}
function ansichtSchwein(jetzt) {
  const s = W.statistik(liste), m = W.monate(liste, jetzt);
  if (monatWahl === null || monatWahl >= m.length) monatWahl = m.length - 1;
  const max = Math.max(...m.map(x => x.summe), 1), mw = m[monatWahl], lg = W.zahl(s.gespart).length;
  const ab = liste.filter(e => e.status === entschiedenTab).sort((a, b) => b.entschieden - a.entschieden), ok = entschiedenTab === "bestaetigt";
  return `<div class="schwein"><div><p class="summe" style="font-size:${lg > 10 ? 36 : lg > 8 ? 44 : 54}px"><small>${waehrung}</small><span id="zaehler">${W.zahl(s.gespart)}</span></p><p class="aus">${s.abgelehnt ? "gespart mit " + anz(s.abgelehnt, "abgelehnten Kauf", "abgelehnten Käufen") : "Noch leer. Jeder abgelehnte Kauf landet hier."}</p></div>${SCHWEIN}</div>
  <div class="quote"><div><h2 style="font-size:inherit;font-weight:400">Bestätigungsquote</h2><span class="wert">${s.quote === null ? "–" : Math.round(s.quote * 100) + " %"}</span></div><span class="bahn" aria-hidden="true"><i style="width:${(s.quote || 0) * 100}%"></i></span><p class="leise">${s.entschieden ? `${s.bestaetigt} von ${anz(s.entschieden, "Kauf", "Käufen")} freigegeben` : "Erscheint nach der ersten Entscheidung."}</p></div>`
  + (s.abgelehnt ? `<div class="teil"><h2>Gespart pro Monat</h2></div><p style="display:flex;justify-content:space-between;gap:12px;margin-bottom:14px"><span class="leise">${MO[mw.monat]} ${mw.jahr}</span><span>${geld(mw.summe)}</span></p><div class="monate" role="group" aria-label="Gespart pro Monat">${m.map((x, i) => `<button data-monat="${i}" aria-pressed="${i === monatWahl}" aria-label="${MO[x.monat]} ${x.jahr}: ${geld(x.summe)}, ${anz(x.anzahl, "Kauf", "Käufe")}"><i class="${x.summe ? "" : "null"}" style="height:${x.summe ? Math.max(4, Math.round(x.summe / max * 118)) : 2}px"></i></button>`).join("")}</div><div class="achse" aria-hidden="true">${m.map((x, i) => `<span class="${i === monatWahl ? "an" : ""}">${m.length > 6 ? MO[x.monat][0] : MO[x.monat].slice(0, 3)}</span>`).join("")}</div>` : "")
  + (s.entschieden ? `<div class="teil"><h2>Entschieden</h2></div><div class="wahl" role="group" aria-label="Entschiedene Käufe"><button data-ent="abgelehnt" aria-pressed="${!ok}">Abgelehnt (${s.abgelehnt})</button><button data-ent="bestaetigt" aria-pressed="${ok}">Freigegeben (${s.bestaetigt})</button></div>`
    + (ab.length ? `<ul>${ab.map(e => `<li><button class="zeile" data-id="${e.id}"><b>${esc(e.name)}</b><span class="p">${geld(e.preis)}</span><span class="f ganz">${ok ? "freigegeben" : "abgelehnt"} am ${datum(e.entschieden)}, ${uhr(e.entschieden)}</span></button></li>`).join("")}</ul>` : `<p class="leise" style="padding:14px 0">${ok ? "Noch kein Kauf freigegeben." : "Noch kein Kauf abgelehnt."}</p>`) : "");
}
/* Zählt vom zuletzt gesehenen Stand zum neuen hoch */
function zaehlen() {
  const neu = W.statistik(liste).gespart, alt = gezeigt === null ? neu : gezeigt; gezeigt = neu;
  if (alt === neu || matchMedia("(prefers-reduced-motion:reduce)").matches) return;
  const t0 = performance.now(), el = $("zaehler");
  const schritt = t => { const p = Math.min((t - t0) / 700, 1), q = 1 - Math.pow(1 - p, 3); if (!el.isConnected) return; el.textContent = W.zahl(alt + (neu - alt) * q); if (p < 1) requestAnimationFrame(schritt); };
  requestAnimationFrame(schritt);
}
/* Nur die Fristen auffrischen; ist eine abgelaufen, alles neu zeichnen */
setInterval(() => {
  if (document.hidden) return;
  if (push === "fehler" && ++versuch % 30 === 0) nachfuehren();
  const jetzt = Date.now();
  if (liste.filter(e => W.istFaellig(e, jetzt)).map(e => e.id).join() !== faelligStand) { zeichnen(); if (offenId) eintragZeichnen(); return; }
  for (const el of document.querySelectorAll("[data-frist]")) {
    const e = liste.find(x => x.id === el.dataset.frist); if (!e) continue;
    const t = W.restText(e.faellig - jetzt), s = el.lastElementChild;
    if (s.textContent !== t) { s.textContent = t; el.firstElementChild.innerHTML = monde(W.phasen(e, jetzt)); }
  }
}, 1000);

/* ---------- Dialoge ---------- */
const auf = d => { if (!d.open) d.showModal(); document.documentElement.style.overflow = "hidden"; };
for (const d of document.querySelectorAll("dialog")) {
  d.addEventListener("close", () => { if (!document.querySelector("dialog[open]")) document.documentElement.style.overflow = ""; if (d.id === "d-eintrag") offenId = null; });
  if (d.id !== "d-start") d.addEventListener("click", e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) d.close(); } });
}
$("d-start").addEventListener("cancel", e => e.preventDefault());
document.addEventListener("click", e => { const b = e.target.closest("[data-zu]"); if (b) b.closest("dialog").close(); });

let toastT = 0;
function toast(text, zurueck) {
  const t = $("toast"), b = t.lastElementChild;
  t.firstElementChild.textContent = text; b.hidden = !zurueck; b.onclick = () => { t.classList.remove("an"); zurueck(); };
  t.classList.add("an"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("an"), zurueck ? 7000 : 4500);
}

/* ---------- Eintrag ansehen und entscheiden ---------- */
const KREUZ = '<button type="button" class="rund" data-zu aria-label="Schliessen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
function eintragZeichnen() {
  const e = liste.find(x => x.id === offenId), d = $("d-eintrag"); if (!e) { d.close(); return; }
  const jetzt = Date.now(), kopf = `<div class="dk"><span class="leise">${e.kategorie || ""}</span>${KREUZ}</div><h2 id="e-name" tabindex="-1">${esc(e.name)}</h2><p class="p">${geld(e.preis)}</p>`;
  if (W.istFaellig(e, jetzt)) d.innerHTML = kopf + `${naechte([1, 1, 1], true)}<p class="rest">Möchtest du das noch kaufen?</p><p class="mehr">Erfasst am ${lang(e.erfasst)}. Die 72 Stunden sind um.</p><div class="paar"><button class="k" data-nein="${e.id}">Nein, sparen</button><button class="k zweit" data-ja="${e.id}">Ja, freigeben</button></div><button class="t" data-bearb="${e.id}">Bearbeiten</button>`;
  else if (e.status === "wartet") d.innerHTML = kopf + `<div data-frist="${e.id}">${naechte(W.phasen(e, jetzt), true)}<p class="rest">${W.restText(e.faellig - jetzt)}</p></div><p class="mehr">Entscheidung ab ${lang(e.faellig)}.${push === "ein" || push === "fehler" ? (geplant.has(e.id) ? " Die Mitteilung ist eingeplant." : " Die Mitteilung ist noch nicht eingeplant, dafür muss die App online sein.") : ""}</p><div class="paar"><button class="k zweit" data-bearb="${e.id}">Bearbeiten</button><button class="k" data-nein="${e.id}">Jetzt ablehnen</button></div>`;
  else d.innerHTML = kopf + `<p class="frage">${e.status === "abgelehnt" ? "Abgelehnt, der Betrag liegt im Sparschwein." : "Zum Kauf freigegeben."}</p><p class="mehr">Entschieden am ${lang(e.entschieden)}.</p><button class="k zweit breit" data-zurueck="${e.id}">Entscheidung zurücknehmen</button>`;
}
function eintragOeffnen(id) {
  if (!liste.some(e => e.id === id)) return;
  offenId = id; eintragZeichnen(); auf($("d-eintrag")); $("d-eintrag").scrollTop = 0; $("e-name").focus({ preventScroll: true });
}

/* ---------- Ändern: speichern, neu zeichnen, Push-Dienst nachführen ---------- */
async function laden() { liste = await W.alle(); const a = await W.metaLesen("abgeglichen"); geplant = new Set(a ? a.ids : []); }
async function nachfuehren() {
  if (push !== "ein" && push !== "fehler") return;
  try { await W.abgleich(); push = "ein"; }
  catch (_) {
    push = "fehler";
    navigator.serviceWorker.ready.then(r => r.sync && r.sync.register("abgleich")).catch(() => {});
  }
  await laden(); zeichnen(); if (offenId) eintragZeichnen();
}
async function geaendert() { await laden(); zeichnen(); nachfuehren(); }
async function sicher(fn) { try { return await fn(); } catch (f) { console.error(f); await laden().catch(() => {}); zeichnen(); toast(f.message || "Das hat nicht geklappt."); return null; } }
const entscheiden = (id, ja) => sicher(async () => {
  const e = await W.veraendern(id, x => W.entscheiden(x, ja, Date.now()));
  $("d-eintrag").close(); await geaendert();
  if (!ja) { const b = $("b-schwein"); b.classList.remove("fall"); void b.offsetWidth; b.classList.add("fall"); }
  toast(ja ? `«${e.name}» ist zum Kauf freigegeben.` : `${geld(e.preis)} ins Sparschwein gelegt.`, () => zuruecknehmen(id));
});
const zuruecknehmen = id => sicher(async () => {
  const e = await W.veraendern(id, x => W.zuruecknehmen(x, Date.now()));
  $("d-eintrag").close(); await geaendert(); toast(`«${e.name}» ist wieder auf der Warteliste.`);
});

/* ---------- Erfassen und Bearbeiten ---------- */
$("f-kat").innerHTML = W.KATEGORIEN.map(k => `<label><input type="radio" name="kat" value="${k}">${k}</label>`).join("");
/* Nochmals auf die gewählte Kategorie tippen hebt die Wahl auf */
let katVorher = null;
$("f-kat").addEventListener("pointerdown", e => { const l = e.target.closest("label"); katVorher = l && l.firstElementChild.checked ? l.firstElementChild : null; });
$("f-kat").addEventListener("click", e => { if (e.target.matches("input") && e.target === katVorher) { e.target.checked = false; katVorher = null; } });
let loeschBereit = false;
$("form").addEventListener("input", () => { $("f-fehler").textContent = ""; });
function formOeffnen(e) {
  bearbeiten = e ? e.id : null; loeschBereit = false; $("form").reset(); $("f-fehler").textContent = "";
  $("f-titel").textContent = e ? "Eintrag bearbeiten" : "Kauf erfassen"; $("f-ok").textContent = e ? "Änderungen speichern" : "72 Stunden warten";
  $("f-unter").textContent = e ? "Die Wartefrist läuft unverändert weiter." : "Die Frist endet am " + lang(Date.now() + W.FRIST).replace(/, (\d\d:\d\d)$/, " um $1") + ".";
  $("f-w").textContent = waehrung; $("f-weg").hidden = !e; $("f-weg").textContent = "Eintrag löschen";
  if (e) { $("f-name").value = e.name; $("f-preis").value = W.zahl(e.preis); if (e.kategorie) $("form").elements.kat.value = e.kategorie; }
  auf($("d-form")); $("d-form").scrollTop = 0; $("f-name").focus();
}
$("f-name").addEventListener("keydown", e => { if (e.key === "Enter" && !W.preisLesen($("f-preis").value)) { e.preventDefault(); $("f-preis").focus(); } });
$("form").addEventListener("submit", async ev => {
  ev.preventDefault();
  const d = { name: $("f-name").value, preis: $("f-preis").value, kategorie: $("form").elements.kat.value }, jetzt = Date.now();
  if ($("f-ok").disabled) return;
  try {
    $("f-ok").disabled = true;
    const e = bearbeiten ? await W.veraendern(bearbeiten, x => W.aendern(x, d, jetzt)) : W.neuerEintrag(d, jetzt);
    if (!bearbeiten) await W.schreiben(e);
    const neu = !bearbeiten; $("d-form").close(); if (neu) tab = "liste";
    await geaendert(); if (offenId) eintragZeichnen();
    toast(neu ? `«${e.name}» wartet bis ${kurz(e.faellig)}.` : "Änderungen gespeichert.");
    if (neu && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  } catch (f) { $("f-fehler").textContent = f.message; (/Preis/.test(f.message) ? $("f-preis") : $("f-name")).focus(); }
  finally { $("f-ok").disabled = false; }
});
$("f-weg").addEventListener("click", () => {
  if (!loeschBereit) { loeschBereit = true; $("f-weg").textContent = "Wirklich löschen? Der Betrag zählt dann nicht als gespart."; return; }
  const id = bearbeiten; sicher(async () => { await W.loeschen(id); $("d-form").close(); $("d-eintrag").close(); await geaendert(); toast("Eintrag gelöscht."); });
});

/* ---------- Mitteilungen ---------- */
const istIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const alsApp = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const bytes = s => Uint8Array.from(atob((s + "=".repeat((4 - s.length % 4) % 4)).replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
async function vapidLaden() {
  if (vapid) return vapid;
  const r = await fetch(W.pushUrl() + "?vapid=1"), j = await r.json();
  if (!r.ok || !j.publicKey) throw new Error("Der Push-Dienst antwortet nicht.");
  await W.metaSchreiben("vapid", j.publicKey); return vapid = j.publicKey;
}
/* «ready» wartet ewig, wenn sw.js fehlt oder nicht geladen werden konnte */
const swBereit = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, nein) => setTimeout(() => nein(new Error("Die App ist noch nicht vollständig geladen. Bitte neu öffnen.")), 10000))]);
async function abonnieren() {
  const r = await swBereit(), key = bytes(await vapidLaden());
  let s = await r.pushManager.getSubscription();
  if (s && s.options.applicationServerKey && String(new Uint8Array(s.options.applicationServerKey)) !== String(key)) { await s.unsubscribe(); s = null; }
  s = s || await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await W.metaSchreiben("abo", s.toJSON());
}
async function pushStand() {
  if (!W.pushUrl()) return "ohne";
  if (istIOS() && !alsApp()) return "installieren";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unmoeglich";
  if (Notification.permission === "denied") return "blockiert";
  if (Notification.permission !== "granted" || !(await W.metaLesen("abo"))) return "aus";
  return "ein";
}
async function pushEin(melde) {
  try {
    /* Zuerst die Erlaubnis: iOS verlangt sie direkt nach dem Tippen */
    if (await Notification.requestPermission() !== "granted") { push = await pushStand(); melde(push === "blockiert" ? "Mitteilungen sind für ShoppingSlave gesperrt." : "Ohne Erlaubnis kommen keine Mitteilungen."); return; }
    await abonnieren(); await W.abgleich(); push = "ein"; melde("Mitteilungen sind eingeschaltet.");
  } catch (f) {
    console.error(f); await W.metaSchreiben("abo", null).catch(() => {}); push = await pushStand();
    melde(f instanceof TypeError ? "Der Push-Dienst ist nicht erreichbar. Bitte Internetverbindung prüfen." : f.message);
  } finally { await laden(); zeichnen(); einstZeichnen(); }
}
async function pushStart() {
  push = await pushStand(); vapid = await W.metaLesen("vapid");
  if (push === "aus") vapidLaden().catch(() => {});
  if (push === "ein") { try { await abonnieren(); } catch (_) { /* offline: späterer Abgleich */ } await nachfuehren(); }
}

/* ---------- Einstellungen ---------- */
const wahlKnoepfe = () => W.WAEHRUNGEN.map(w => `<button data-w="${w}" aria-pressed="${w === waehrung}">${w}</button>`).join("");
let sicherungAm = null;
function einstZeichnen() {
  $("s-push").textContent = {
    ohne: "In dieser Installation ist kein Push-Dienst eingetragen (config.js).",
    installieren: "Lege ShoppingSlave zuerst auf den Home-Bildschirm: in Safari auf «Teilen» und dann auf «Zum Home-Bildschirm» tippen. Nur dort erlaubt iOS Mitteilungen (ab iOS 16.4).",
    unmoeglich: "Dieser Browser unterstützt keine Mitteilungen.",
    blockiert: "Mitteilungen sind gesperrt. Erlaube sie für ShoppingSlave in den Systemeinstellungen und öffne die App neu.",
    aus: "Nach 72 Stunden fragt ShoppingSlave nach. Reagierst du nicht, folgt 24 Stunden später eine einzige Erinnerung.",
    ein: "Eingeschaltet. Nach 72 Stunden kommt die Frage, 24 Stunden später höchstens eine Erinnerung.",
    fehler: "Eingeschaltet, aber der Push-Dienst ist gerade nicht erreichbar.",
  }[push];
  $("s-ein").hidden = push !== "aus"; $("s-test").hidden = $("s-aus").hidden = push !== "ein" && push !== "fehler";
  $("s-w").innerHTML = wahlKnoepfe();
  $("s-sich").textContent = "Die Daten liegen nur auf diesem Gerät. " + (sicherungAm ? "Letzte Sicherung: " + datum(sicherungAm) + "." : "Bisher wurde keine Sicherung erstellt.");
  $("s-version").textContent = "ShoppingSlave " + self.SHOPPINGSLAVE_CONFIG.version;
}
const waehrungSetzen = async w => { waehrung = w; await W.metaSchreiben("waehrung", w); zeichnen(); einstZeichnen(); };
$("b-einst").addEventListener("click", () => { $("s-push-m").textContent = $("s-sich-m").textContent = ""; einstZeichnen(); auf($("d-einst")); $("d-einst").scrollTop = 0; });
$("s-w").addEventListener("click", e => { const b = e.target.closest("[data-w]"); if (b) sicher(() => waehrungSetzen(b.dataset.w)).then(() => $("s-w").querySelector("[aria-pressed=true]").focus()); });
$("s-ein").addEventListener("click", () => pushEin(t => { $("s-push-m").textContent = t; }));
$("s-test").addEventListener("click", async () => {
  const m = $("s-push-m"); m.textContent = "Wird gesendet …";
  try { await W.abgleich(); const d = await W.geraet(); await W.senden({ action: "test", geraet: d.id, geheim: d.geheim }); m.textContent = "Gesendet. Die Mitteilung kommt in wenigen Sekunden."; }
  catch (f) { m.textContent = f instanceof TypeError ? "Der Push-Dienst ist nicht erreichbar." : f.message; }
});
$("s-aus").addEventListener("click", () => sicher(async () => {
  const d = await W.geraet(); let ok = true;
  try { await W.senden({ action: "abmelden", geraet: d.id, geheim: d.geheim }); } catch (_) { ok = false; }
  const s = await (await swBereit()).pushManager.getSubscription(); if (s) await s.unsubscribe();
  await W.metaSchreiben("abo", null); await W.metaSchreiben("abgeglichen", null);
  push = await pushStand(); await laden(); zeichnen(); einstZeichnen();
  $("s-push-m").textContent = ok ? "Mitteilungen sind ausgeschaltet." : "Ausgeschaltet. Der Push-Dienst war nicht erreichbar und löscht das Gerät später von selbst.";
}));
$("s-export").addEventListener("click", async () => {
  const jetzt = Date.now(), d = new Date(jetzt), m = $("s-sich-m");
  const datei = new File([JSON.stringify(W.sicherung(liste, waehrung, jetzt), null, 1)], `shoppingslave-sicherung-${d.getFullYear()}-${z2(d.getMonth() + 1)}-${z2(d.getDate())}.json`, { type: "application/json" });
  try {
    if (matchMedia("(pointer:coarse)").matches && navigator.canShare && navigator.canShare({ files: [datei] })) await navigator.share({ files: [datei] });
    else { const a = document.createElement("a"); a.href = URL.createObjectURL(datei); a.download = datei.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
    sicherungAm = jetzt; await W.metaSchreiben("sicherung", jetzt); einstZeichnen(); m.textContent = `Sicherung mit ${anz(liste.length, "Eintrag", "Einträgen")} erstellt.`;
  } catch (f) { m.textContent = f.name === "AbortError" ? "Export abgebrochen." : "Der Export hat nicht geklappt: " + f.message; }
});
$("s-import").addEventListener("click", () => $("s-datei").click());
$("s-datei").addEventListener("change", async e => {
  const f = e.target.files[0], m = $("s-sich-m"); e.target.value = ""; if (!f) return;
  try {
    const s = W.sicherungLesen(await f.text()), vorher = liste.length, neu = W.zusammenfuehren(liste, s.liste);
    await W.schreiben(neu); if (s.waehrung && !vorher) await waehrungSetzen(s.waehrung);
    await geaendert(); einstZeichnen();
    m.textContent = neu.length ? `${anz(neu.length, "Eintrag", "Einträge")} übernommen.` + (s.waehrung && s.waehrung !== waehrung ? ` Achtung: Die Sicherung ist in ${s.waehrung}, die App in ${waehrung}.` : "") : "Alle Einträge der Sicherung sind schon vorhanden.";
  } catch (x) { m.textContent = x.message; }
});

/* ---------- Erster Start ---------- */
function start(trotzdem) {
  const d = $("d-start"), zuerst = istIOS() && !alsApp() && !trotzdem;
  d.innerHTML = `${naechte([1, 0.5, 0], true)}<h2 class="marke" id="m-titel" tabindex="-1">ShoppingSlave</h2><p class="worum">Notiere, was du kaufen möchtest. Nach 72 Stunden entscheidest du. Was du nicht mehr willst, landet als Betrag im Sparschwein.</p>`
    + (zuerst ? '<div style="margin-bottom:auto"><p style="font-weight:500;margin-bottom:6px">Zuerst auf den Home-Bildschirm</p><ol><li>In Safari auf «Teilen» tippen</li><li>«Zum Home-Bildschirm» wählen</li><li>ShoppingSlave dort öffnen</li></ol><p class="leise">Nur so kann ShoppingSlave dir Mitteilungen schicken. Einträge aus Safari werden nicht in die App übernommen.</p><button class="t" id="m-trotzdem" style="margin-top:10px">Trotzdem im Browser starten</button></div>'
      : `<form><fieldset><legend>Währung</legend><div class="wahl">${W.WAEHRUNGEN.map((w, i) => `<label><input type="radio" name="w" value="${w}"${i ? "" : " checked"}>${w}</label>`).join("")}</div></fieldset><button class="k breit">Loslegen</button></form>`);
  auf(d); $("m-titel").focus({ preventScroll: true });
  if (zuerst) $("m-trotzdem").onclick = () => start(true);
  else d.querySelector("form").onsubmit = e => { e.preventDefault(); const w = e.target.elements.w.value; sicher(async () => { await waehrungSetzen(w); d.close(); }); };
}

/* ---------- Bedienung ---------- */
document.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
  if (d.nein) entscheiden(d.nein, false);
  else if (d.ja) entscheiden(d.ja, true);
  else if (d.zurueck) zuruecknehmen(d.zurueck);
  else if (d.bearb) formOeffnen(liste.find(x => x.id === d.bearb));
  else if (d.id) eintragOeffnen(d.id);
  else if (d.tab) { tab = d.tab; monatWahl = null; zeichnen(); scrollTo(0, 0); $("titel").focus({ preventScroll: true }); }
  else if (d.monat) { monatWahl = +d.monat; zeichnen(); document.querySelector(`[data-monat="${d.monat}"]`).focus({ preventScroll: true }); }
  else if (d.ent) { entschiedenTab = d.ent; zeichnen(); document.querySelector(`[data-ent="${d.ent}"]`).focus({ preventScroll: true }); }
  else if (d.tu === "push") pushEin(toast);
  else if (d.tu === "nochmals") nachfuehren();
  else if (d.tu === "neu" || b.id === "b-neu") formOeffnen(null);
});

/* Aus der Mitteilung geöffnet: Entscheidung direkt anzeigen */
async function ausMitteilung() {
  const m = /^#entscheid=([0-9a-f-]{36})$/.exec(location.hash), z = await W.metaLesen("zeigen");
  const id = m ? m[1] : z && Date.now() - z.at < 300000 ? z.id : null;
  if (z) await W.metaSchreiben("zeigen", null);
  if (location.hash === "#neu") setTimeout(() => formOeffnen(null));
  if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  if (id) { tab = "liste"; await laden(); zeichnen(); eintragOeffnen(id); }
}
async function auffrischen() { await laden(); zeichnen(); if (offenId) eintragZeichnen(); await ausMitteilung(); }
if ("BroadcastChannel" in window) new BroadcastChannel("shoppingslave").onmessage = auffrischen;
document.addEventListener("visibilitychange", () => { if (!document.hidden) auffrischen().then(nachfuehren); });
addEventListener("online", nachfuehren);
addEventListener("hashchange", ausMitteilung);

(async () => {
  try {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(f => console.error(f));
    await laden(); const w = await W.metaLesen("waehrung"); waehrung = w || "CHF"; sicherungAm = await W.metaLesen("sicherung");
    zeichnen(); if (!w) start(false); else await ausMitteilung();
    await pushStart(); zeichnen(); if (offenId) eintragZeichnen();
  } catch (f) {
    console.error(f); $("haupt").innerHTML = '<p class="unter">Der Speicher dieses Browsers ist nicht verfügbar. Im privaten Modus funktioniert ShoppingSlave nicht.</p>';
  }
})();
})();
