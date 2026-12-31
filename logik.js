/* ShoppingSlave: gemeinsame Logik für App (app.js), Service Worker (sw.js) und Tests.
   Beträge sind ganze Rappen/Cents, Zeiten sind Millisekunden (Date.now()). */
(function (g) {
  "use strict";
  const STUNDE = 3600000, TAG = 24 * STUNDE, FRIST = 72 * STUNDE;
  const KATEGORIEN = ["Kleidung", "Schuhe", "Beauty", "Wohnen", "Technik", "Freizeit", "Anderes"];
  const WAEHRUNGEN = ["CHF", "EUR", "USD", "GBP"];
  const MAX_PREIS = 100000000; /* 1'000'000.00 */

  /* ---------- Beträge ---------- */
  /* Liest «1'299.90», «1299,90», «CHF 129.–» oder «1.299,90». Gibt Rappen zurück, sonst null. */
  function preisLesen(text) {
    let s = String(text == null ? "" : text).replace(/[a-z€$£\s\u00a0\u202f'’`]/gi, "").replace(/[.,]?[-–—]+$/, "");
    if (!/^\d[\d.,]*$|^[.,]\d{1,2}$/.test(s)) return null;
    const i = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
    let ganz = s, rest = "";
    if (i >= 0) {
      const nach = s.slice(i + 1);
      if (nach.length <= 2) { ganz = s.slice(0, i); rest = nach; }
      else if (nach.length !== 3) return null;   /* drei Stellen = Tausendertrennung */
    }
    if (/[.,]/.test(ganz) && !/^\d{1,3}([.,]\d{3})+$/.test(ganz)) return null;
    const rp = Number(ganz.replace(/[.,]/g, "") || 0) * 100 + Number((rest + "00").slice(0, 2));
    return Number.isSafeInteger(rp) && rp > 0 && rp <= MAX_PREIS ? rp : null;
  }
  function zahl(rp) {
    const v = Math.abs(Math.round(rp)), f = Math.floor(v / 100);
    return (rp < 0 ? "-" : "") + String(f).replace(/\B(?=(\d{3})+(?!\d))/g, "'") + "." + String(v % 100).padStart(2, "0");
  }
  const betrag = (rp, w) => (w || "CHF") + "\u00a0" + zahl(rp);

  /* ---------- Einträge ---------- */
  const uuid = () => g.crypto.randomUUID();
  function felder(d) {
    const name = String(d.name || "").replace(/\s+/g, " ").trim().slice(0, 80);
    const preis = typeof d.preis === "number" ? d.preis : preisLesen(d.preis);
    if (!name) throw new Error("Bitte eine Bezeichnung eingeben.");
    if (!Number.isInteger(preis) || preis <= 0 || preis > MAX_PREIS) throw new Error("Bitte einen Preis eingeben, zum Beispiel 129.90.");
    return { name, preis, kategorie: KATEGORIEN.includes(d.kategorie) ? d.kategorie : null };
  }
  function neuerEintrag(d, jetzt) {
    return { id: uuid(), ...felder(d), erfasst: jetzt, faellig: jetzt + FRIST, status: "wartet", entschieden: null, geaendert: jetzt };
  }
  /* Bezeichnung, Preis und Kategorie ändern: die Frist läuft unverändert weiter. */
  function aendern(e, d, jetzt) {
    if (e.status !== "wartet") throw new Error("Der Eintrag ist bereits entschieden.");
    return { ...e, ...felder(d), geaendert: jetzt };
  }
  const istFaellig = (e, jetzt) => e.status === "wartet" && jetzt >= e.faellig;
  /* ja=true gibt frei (erst nach Ablauf), ja=false lehnt ab (jederzeit). */
  function entscheiden(e, ja, jetzt, ausMitteilung) {
    if (e.status !== "wartet") throw new Error("Der Eintrag ist bereits entschieden.");
    if (ja && jetzt < e.faellig && !ausMitteilung) throw new Error("Freigeben geht erst nach Ablauf der 72 Stunden.");
    return { ...e, status: ja ? "bestaetigt" : "abgelehnt", entschieden: jetzt, geaendert: jetzt };
  }
  /* Zurück in die Warteliste. Die ursprüngliche Frist gilt weiter. */
  function zuruecknehmen(e, jetzt) {
    if (e.status === "wartet") throw new Error("Der Eintrag ist noch offen.");
    return { ...e, status: "wartet", entschieden: null, geaendert: jetzt };
  }

  /* ---------- Anzeige der Frist ---------- */
  function restText(ms) {
    if (ms <= 0) return "Frist abgelaufen";
    const min = Math.ceil(ms / 60000), t = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
    if (ms < 60000) return "noch " + Math.ceil(ms / 1000) + " Sek.";
    if (t) return "noch " + t + (t === 1 ? " Tag" : " Tage") + (h ? " " + h + " Std." : "");
    if (h) return "noch " + h + " Std." + (m ? " " + m + " Min." : "");
    return "noch " + m + " Min.";
  }
  /* Drei Nächte: je 24 Stunden ein Anteil von 0 bis 1 */
  function phasen(e, jetzt) {
    const v = Math.min(Math.max(jetzt - e.erfasst, 0), FRIST) / TAG;
    return [0, 1, 2].map(i => Math.min(Math.max(v - i, 0), 1));
  }

  /* ---------- Auswertung ---------- */
  /* Das Sparschwein ist kein eigener Zähler, sondern immer die Summe der abgelehnten Einträge. */
  function statistik(liste) {
    const ab = liste.filter(e => e.status === "abgelehnt"), ja = liste.filter(e => e.status === "bestaetigt");
    const n = ab.length + ja.length;
    return { gespart: ab.reduce((s, e) => s + e.preis, 0), abgelehnt: ab.length, bestaetigt: ja.length, entschieden: n, quote: n ? ja.length / n : null };
  }
  function monate(liste, jetzt) {
    const ab = liste.filter(e => e.status === "abgelehnt"), d = new Date(jetzt);
    const idx = t => { const x = new Date(t); return x.getFullYear() * 12 + x.getMonth(); };
    const heute = idx(d), alt = ab.reduce((m, e) => Math.min(m, idx(e.entschieden)), heute);
    const n = heute - alt >= 6 ? 12 : 6, out = [];
    for (let k = heute - n + 1; k <= heute; k++) {
      const x = ab.filter(e => idx(e.entschieden) === k);
      out.push({ jahr: Math.floor(k / 12), monat: k % 12, summe: x.reduce((s, e) => s + e.preis, 0), anzahl: x.length });
    }
    return out;
  }

  /* ---------- Sicherung ---------- */
  const sicherung = (liste, waehrung, jetzt) => ({ app: "shoppingslave", format: 1, erstellt: new Date(jetzt).toISOString(), waehrung, eintraege: liste });
  function sicherungLesen(text) {
    let j; try { j = JSON.parse(text); } catch (_) { throw new Error("Die Datei ist keine gültige Sicherung."); }
    if (!j || j.app !== "shoppingslave" || j.format !== 1 || !Array.isArray(j.eintraege)) throw new Error("Die Datei ist keine ShoppingSlave-Sicherung.");
    const zeit = v => Number.isFinite(v) && v > 0;
    const liste = j.eintraege.map((e, i) => {
      const ok = e && /^[0-9a-f-]{36}$/i.test(e.id) && zeit(e.erfasst) && e.faellig === e.erfasst + FRIST && zeit(e.geaendert)
        && (e.status === "wartet" ? e.entschieden === null : ["bestaetigt", "abgelehnt"].includes(e.status) && zeit(e.entschieden));
      if (!ok) throw new Error("Eintrag " + (i + 1) + " in der Sicherung ist beschädigt. Es wurde nichts übernommen.");
      return { id: e.id, ...felder(e), erfasst: e.erfasst, faellig: e.faellig, status: e.status, entschieden: e.entschieden, geaendert: e.geaendert };
    });
    return { waehrung: WAEHRUNGEN.includes(j.waehrung) ? j.waehrung : null, liste };
  }
  /* Beim Einlesen gewinnt pro Eintrag der neuere Stand, vorhandene Einträge bleiben. */
  function zusammenfuehren(hier, neu) {
    const m = new Map(hier.map(e => [e.id, e])), geschrieben = [];
    for (const e of neu) { const a = m.get(e.id); if (!a || e.geaendert > a.geaendert) geschrieben.push(e); }
    return geschrieben;
  }

  /* ---------- Speicher (IndexedDB, auch vom Service Worker lesbar) ---------- */
  let dbP = null;
  function oeffnen() {
    return dbP || (dbP = new Promise((ok, nein) => {
      const r = g.indexedDB.open("shoppingslave", 1);
      r.onupgradeneeded = () => { r.result.createObjectStore("eintraege", { keyPath: "id" }); r.result.createObjectStore("meta"); };
      r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbP = null; }; ok(r.result); };
      r.onerror = () => { dbP = null; nein(r.error); };
    }));
  }
  async function tx(store, art, tun) {
    const db = await oeffnen();
    return new Promise((ok, nein) => {
      const t = db.transaction(store, art, art === "readwrite" ? { durability: "strict" } : undefined);
      let wert, fehler;
      t.oncomplete = () => ok(wert);
      t.onabort = t.onerror = () => nein(fehler || t.error || new Error("Speichern ist fehlgeschlagen."));
      tun(t.objectStore(store), v => { wert = v; }, f => { fehler = f; t.abort(); });
    });
  }
  const alle = () => tx("eintraege", "readonly", (s, ok) => { const r = s.getAll(); r.onsuccess = () => ok(r.result); });
  const lesen = id => tx("eintraege", "readonly", (s, ok) => { const r = s.get(id); r.onsuccess = () => ok(r.result || null); });
  const schreiben = liste => tx("eintraege", "readwrite", s => { for (const e of [].concat(liste)) s.put(e); });
  const loeschen = id => tx("eintraege", "readwrite", s => { s.delete(id); });
  /* Lesen und Schreiben in einer Transaktion: App und Mitteilung können nie doppelt entscheiden. */
  const veraendern = (id, fn) => tx("eintraege", "readwrite", (s, ok, abbruch) => {
    const r = s.get(id);
    r.onsuccess = () => {
      try { if (!r.result) throw new Error("Der Eintrag wurde nicht gefunden."); const n = fn(r.result); s.put(n); ok(n); }
      catch (f) { abbruch(f); }
    };
  });
  const metaLesen = k => tx("meta", "readonly", (s, ok) => { const r = s.get(k); r.onsuccess = () => ok(r.result === undefined ? null : r.result); });
  const metaSchreiben = (k, v) => tx("meta", "readwrite", s => { if (v === null) s.delete(k); else s.put(v, k); });

  /* ---------- Push-Dienst: erhält nur Kennung, Push-Adresse und Zeitpunkte ---------- */
  const pushUrl = () => (g.SHOPPINGSLAVE_CONFIG && g.SHOPPINGSLAVE_CONFIG.pushUrl) || "";
  async function geraet() {
    let d = await metaLesen("geraet");
    if (!d) {
      const b = g.crypto.getRandomValues(new Uint8Array(32));
      d = { id: uuid(), geheim: Array.from(b, x => x.toString(16).padStart(2, "0")).join("") };
      await metaSchreiben("geraet", d);
    }
    return d;
  }
  async function senden(body) {
    const r = await fetch(pushUrl(), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "Der Push-Dienst antwortet nicht (" + r.status + ").");
    return j;
  }
  let kette = Promise.resolve();
  function abgleich() {
    const lauf = async () => {
      const abo = await metaLesen("abo");
      if (!pushUrl() || !abo) return false;
      const stand = Date.now(), d = await geraet();
      const offen = (await alle()).filter(e => e.status === "wartet").sort((a, b) => b.faellig - a.faellig).slice(0, 200);
      await senden({ action: "abgleich", geraet: d.id, geheim: d.geheim, abo, stand, fristen: offen.map(e => ({ id: e.id, faellig: e.faellig })) });
      await metaSchreiben("abgeglichen", { at: stand, ids: offen.map(e => e.id) });
      return true;
    };
    const p = kette.then(lauf, lauf);
    kette = p.catch(() => {});
    return p;
  }

  g.ShoppingSlave = {
    STUNDE, TAG, FRIST, KATEGORIEN, WAEHRUNGEN,
    preisLesen, zahl, betrag, neuerEintrag, aendern, istFaellig, entscheiden, zuruecknehmen, restText, phasen,
    statistik, monate, sicherung, sicherungLesen, zusammenfuehren,
    alle, lesen, schreiben, loeschen, veraendern, metaLesen, metaSchreiben, pushUrl, geraet, senden, abgleich,
  };
})(typeof self !== "undefined" ? self : globalThis);
