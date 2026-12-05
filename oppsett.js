"use strict";
/* Startprogram, hjelpefunksjoner, lagring i IndexedDB og felles tilstand. */

/* =====================================================================
   STARTPROGRAMMET
   Brukes bare første gang appen åpnes. Etterpå redigerer du programmet
   i appen (Program › Rediger), og det lagres på telefonen og i iCloud-filen.
   Hver øvelse er { navn, sr: sett × reps, kg: startvekt, merke: merkelapper }.
   kg og merke kan utelates.
   ===================================================================== */
let PLAN = {
  "push": { navn: "Push", type: "push", tag: "Bryst, skuldre og triceps", ovelser: [
    { navn: "Benkpress", sr: "3 × 6–8" }, { navn: "Skulderpress", sr: "3 × 8–10" }, { navn: "Sidehev", sr: "3 × 12–15" }, { navn: "Triceps pushdown", sr: "3 × 10–12" }] },
  "pull": { navn: "Pull", type: "pull", tag: "Rygg og biceps", ovelser: [
    { navn: "Nedtrekk", sr: "3 × 8–10" }, { navn: "Roing", sr: "3 × 8–10" }, { navn: "Face pulls", sr: "3 × 12–15" }, { navn: "Bicepscurl", sr: "3 × 10–12" }] },
  "bein": { navn: "Bein", type: "legs", tag: "Bein og sete", ovelser: [
    { navn: "Knebøy", sr: "3 × 6–8" }, { navn: "Rumensk markløft", sr: "3 × 8–10" }, { navn: "Leg press", sr: "3 × 10–12" }, { navn: "Tåhev", sr: "3 × 12–15" }] },
  "loping": { navn: "Løping", type: "cardio", tag: "Inne eller ute", ovelser: [] },
  "annet": { navn: "Annet", type: "other", tag: "Fra øvelsesbiblioteket", ovelser: [] }
};
let ORDER = ["push", "pull", "bein", "loping"];
/* Uka, mandag først. key = økta den dagen, null = hvile */
let WEEK = [
  { d: "Man", key: "push", w: "Push" }, { d: "Tir", key: null, w: "Hvile" }, { d: "Ons", key: "pull", w: "Pull" },
  { d: "Tor", key: null, w: "Hvile" }, { d: "Fre", key: "bein", w: "Bein" }, { d: "Lør", key: "loping", w: "Løping" }, { d: "Søn", key: null, w: "Hvile" }
];
/* Mål for næring. Brukes til du setter egne under Historikk › Næring › Endre mål. */
let MAL = { kcal: 2500, protein: 120, karbo: 300, fett: 70, mettet: 28, fiber: 30 };
const SUGGEST = ["Markløft", "Knebøy", "Rumensk markløft", "Utfall", "Pull-ups", "Dips", "Kettlebell swing", "Farmers walk", "Push-ups", "Planke", "Arnold press", "Kabelflyes", "Goblet squat", "Step-ups"];
const CSV_HEAD = ["ID", "Dato", "Økt", "Navn på økt", "Sted", "Øvelse", "Sett", "Notat", "Lagret"];
const XLSX_URL = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
/* ===================================================================== */

/* ---------- Hjelpere ---------- */
const $ = (id) => document.getElementById(id);
/* Lager et element. props settes rett på elementet, f.eks. { type: "text", id: "x", htmlFor: "x" } */
function el(tag, cls, text, props) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (props) Object.assign(e, props); return e; }
/* En vanlig knapp med klikk-handling */
function btn(cls, text, onClick, props) { const b = el("button", cls, text, Object.assign({ type: "button" }, props)); if (onClick) b.addEventListener("click", onClick); return b; }
/* Knapp som må trykkes to ganger: første trykk ber om bekreftelse i 4 sekunder */
function confirmBtn(cls, text, confirmText, onConfirm, props) {
  let timer = null;
  const b = btn(cls, text, () => {
    if (!timer) { b.classList.add("confirm"); b.textContent = confirmText; timer = setTimeout(reset, 4000); return; }
    reset(); onConfirm();
  }, props);
  function reset() { clearTimeout(timer); timer = null; b.classList.remove("confirm"); b.textContent = text; }
  return b;
}
/* Tekstfelt. data-navn brukes for å finne igjen hvilken øvelse feltet hører til. */
function textInput(props, navn) { const i = el("input", null, null, Object.assign({ type: "text", autocomplete: "off" }, props)); if (navn) i.dataset.navn = navn; return i; }
/* Etikett med tekst og et felt inni */
function labeled(text, input, cls) { const l = el("label", cls, null, { htmlFor: input.id || "" }); l.append(text, input); return l; }
function iso(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function todayISO() { return iso(new Date()); }
function parseISO(s) { const p = String(s || "").split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
function weekIdx(d) { return (d.getDay() + 6) % 7; }
function fmtDate(s) { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s))) return s || ""; return parseISO(s).toLocaleDateString("nb-NO", { weekday: "short", day: "numeric", month: "short" }); }
function fmtWhen(s) {
  if (!s) return "";
  const d = new Date(s); if (isNaN(d)) return "";
  const t = d.toLocaleTimeString("nb-NO", { hour: "2-digit", minute: "2-digit" });
  return iso(d) === todayISO() ? "i dag " + t : d.toLocaleDateString("nb-NO", { day: "numeric", month: "short" }) + " " + t;
}
function planOf(key) { return PLAN[key] || { navn: key || "", type: "other", ovelser: [] }; }
function entryTitle(e) { if (e.okt === "loping") return "Løping" + (e.tittel ? " · " + e.tittel : ""); return (e.okt === "annet" && e.tittel) ? "Annet · " + e.tittel : planOf(e.okt).navn; }
/* ---------- Løping: tid, distanse og tempo ---------- */
function parseTid(s) {
  s = String(s || "").trim().replace(/[.,]/g, ":"); if (!s) return null;
  const p = s.split(":").map((x) => x.trim()); if (p.some((x) => !/^\d+$/.test(x))) return null;
  let sec = 0;
  if (p.length === 1) sec = +p[0] * 60; else if (p.length === 2) sec = +p[0] * 60 + +p[1]; else if (p.length === 3) sec = +p[0] * 3600 + +p[1] * 60 + +p[2]; else return null;
  return sec > 0 ? sec : null;
}
function parseKm(s) { const m = String(s || "").replace(",", ".").match(/\d+(\.\d+)?/); const v = m ? parseFloat(m[0]) : NaN; return v > 0 ? v : null; }
function fmtTid(sec) { sec = Math.round(sec); const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s2 = sec % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s2).padStart(2, "0"); }
function fmtKm(km) { return (Number.isInteger(km) ? String(km) : km.toFixed(2).replace(".", ",")) + " km"; }
function tempoTxt(sec, km) { return fmtTid(sec / km) + " min/km"; }
/* Merkelapper: komma eller · deler dem i flere lapper */
function addMerker(parent, txt) { String(txt || "").split(/\s*[,·]\s*/).filter(Boolean).forEach((m) => parent.appendChild(el("span", "merke", m))); }
function lopData(e) { const g = (n) => ((e.ovelser || []).find((o) => o && o.navn === n) || {}).sett || ""; return { tid: g("Tid"), km: g("Distanse"), tempo: g("Tempo") }; }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function say(elm, text) { elm.textContent = text || ""; }
function plural(n, en, fl) { return n + " " + (n === 1 ? en : fl); }
function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
function icon(paths, size, cls) {
  const NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg");
  const attrs = { width: size || 20, height: size || 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" };
  if (cls) attrs.class = cls;
  Object.keys(attrs).forEach((k) => s.setAttribute(k, attrs[k]));
  paths.forEach((d) => { const p = document.createElementNS(NS, "path"); p.setAttribute("d", d); s.appendChild(p); });
  return s;
}
const chevron = () => icon(["M9 6l6 6-6 6"], 18, "chev");
const ICON_OK = ["M12 3l7 3v6c0 4-3 7.5-7 9-4-1.5-7-5-7-9V6z", "M9 12l2 2 4-4"];
const ICON_WARN = ["M12 3l7 3v6c0 4-3 7.5-7 9-4-1.5-7-5-7-9V6z", "M12 8v5", "M12 16.5v.01"];
const loadedScripts = {};
function loadScript(src) {
  if (!loadedScripts[src]) loadedScripts[src] = new Promise((res, rej) => {
    const s = document.createElement("script"); s.src = src; s.onload = res;
    s.onerror = () => { delete loadedScripts[src]; rej(new Error("load")); }; document.head.appendChild(s);
  });
  return loadedScripts[src];
}

/* ---------- Lagring i appen (IndexedDB) ---------- */
let idb = null;
function openDb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open("treningslogg", 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains("okter")) d.createObjectStore("okter", { keyPath: "id" });
      if (!d.objectStoreNames.contains("kv")) d.createObjectStore("kv");
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
function run(store, mode, fn) {
  return new Promise((res, rej) => {
    const t = idb.transaction(store, mode), out = fn(t.objectStore(store));
    t.oncomplete = () => res(out ? out.result : undefined);
    t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
}
const dbAll = () => run("okter", "readonly", (s) => s.getAll());
const dbPut = (list) => run("okter", "readwrite", (s) => { list.forEach((e) => s.put(e)); });
const dbDel = (id) => run("okter", "readwrite", (s) => { s.delete(id); });
const kvGet = (k) => run("kv", "readonly", (s) => s.get(k));
const kvSet = (k, v) => run("kv", "readwrite", (s) => { s.put(v, k); });

/* ---------- Tilstand ---------- */
let entries = [], lib = [];
/* Små verdier som huskes mellom gangene. Navnet er også nøkkelen i IndexedDB. */
const meta = {
  slettKo: [],            /* slettede økter som iCloud-filen ikke har fått beskjed om ennå */
  header: false,          /* om kolonnenavnene er skrevet til iCloud-filen */
  sistSendt: "",          /* når snarveien sist skrev til filen */
  bibUsendt: false,       /* biblioteket er endret siden sist det ble sendt */
  programEndret: "",      /* når programmet sist ble endret */
  programStandard: true,  /* programmet er fortsatt startprogrammet */
  progUsendt: false,      /* programmet er endret siden sist det ble sendt */
  matHentet: ""           /* når matloggen sist ble hentet */
};
/* Leser verdiene. En verdi av feil type (f.eks. ødelagt) ignoreres, og standardverdien beholdes. */
async function loadMeta() {
  for (const k of Object.keys(meta)) {
    const v = await kvGet(k);
    if (v !== undefined && typeof v === typeof meta[k] && Array.isArray(v) === Array.isArray(meta[k])) meta[k] = v;
  }
}
/* setMeta({ header: true, sistSendt: nå }) oppdaterer både variabelen og lagringen */
async function setMeta(changes) { for (const k of Object.keys(changes)) { meta[k] = changes[k]; await kvSet(k, changes[k]); } }
let ready = false, saving = false, oktTouched = false, filter = "";
let annetRows = [{ navn: "", sett: "" }], annetTittel = "";
const settings = { snarvei: "Treningslogg", hent: "Treningslogg hent", mat: "Matlogg hent", auto: true };
try { const s = JSON.parse(localStorage.getItem("tl-innst") || "{}"); if (typeof s.snarvei === "string") settings.snarvei = s.snarvei; if (typeof s.hent === "string") settings.hent = s.hent; if (typeof s.mat === "string") settings.mat = s.mat; if (typeof s.auto === "boolean") settings.auto = s.auto; } catch (e) {}
function saveSettings() { try { localStorage.setItem("tl-innst", JSON.stringify(settings)); } catch (e) {} }

/* Eldste først. Bruk (a, b) => byDate(b, a) for nyeste først. */
function byDate(a, b) { return cmp(a.date, b.date) || cmp(a.opprettet || "", b.opprettet || ""); }
function cmp(x, y) { return x < y ? -1 : x > y ? 1 : 0; }
/* entries holdes alltid sortert med nyeste først. lastFor er avhengig av det. */
function sortEntries() { entries.sort((a, b) => byDate(b, a)); }
/* Fjerner en økt fra appen. Lå den i iCloud-filen, settes den i kø for en SLETTET-linje. */
async function removeEntry(e) {
  await dbDel(e.id);
  entries = entries.filter((x) => x.id !== e.id);
  if (e.iFil) await setMeta({ slettKo: meta.slettKo.concat([{ id: e.id, date: e.date }]) });
}
/* Finner siste gang en øvelse ble logget. Med okt: bare i den økta. */
function lastFor(navn, okt) {
  for (const e of entries) {
    if (okt && e.okt !== okt) continue;
    for (const o of (e.ovelser || [])) if (o && o.navn === navn && o.sett) return { sett: o.sett, e };
  }
  return null;
}
/* Siste sett for en øvelse: først i denne økta, ellers fra hvilken som helst økt */
function lastSett(navn, okt) { const hit = (okt && lastFor(navn, okt)) || lastFor(navn); return hit ? hit.sett : ""; }
