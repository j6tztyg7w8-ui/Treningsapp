"use strict";
/* Faner, engangsreparasjoner og oppstart. Lastes sist. */

/* ---------- Faner ---------- */
const TABS = ["program", "progedit", "logg", "historikk", "ovelser", "annet"];
let current = null; const scrollPos = {};
function showTab(name) {
  if (!TABS.includes(name)) name = "program";
  if (current && current !== name) scrollPos[current] = window.scrollY;
  TABS.forEach((t) => { $("tab-" + t).hidden = t !== name; });
  const sel = name === "progedit" ? "program" : name;
  document.querySelectorAll(".tabbar button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.go === sel)));
  if (name === "progedit" && !editProg) startProgEdit();
  if (current !== name) window.scrollTo(0, scrollPos[name] || 0);
  current = name;
  try { localStorage.setItem("tl-fane", name); } catch (e) {}
}
document.querySelectorAll(".tabbar button").forEach((b) => b.addEventListener("click", () => {
  if (b.dataset.go === current) { window.scrollTo({ top: 0, behavior: "smooth" }); return; }
  if (location.hash !== "#" + b.dataset.go) location.hash = b.dataset.go; else showTab(b.dataset.go);
}));
window.addEventListener("hashchange", () => showTab(location.hash.slice(1)));
function goTab(name) { if (location.hash !== "#" + name) location.hash = name; else showTab(name); }

/* ---------- Reparasjon: økter som ble lagret som «Annet · Pull A» flyttes til riktig økt ---------- */
async function repairAnnet() {
  const byName = {}; Object.keys(PLAN).forEach((k) => { if (!FIXED.includes(k)) byName[PLAN[k].navn.toLowerCase()] = k; });
  const fix = entries.filter((e) => e.okt === "annet" && e.tittel && byName[e.tittel.toLowerCase()]);
  if (!fix.length) return 0;
  fix.forEach((e) => { e.okt = byName[e.tittel.toLowerCase()]; delete e.tittel; });
  await dbPut(fix);
  return fix.length;
}

/* ---------- Engangsrydding etter at GitHub-synk ble fjernet (des. 2026). Kan slettes om en stund. ---------- */
async function ryddGithub() {
  try { localStorage.removeItem("tl-gh"); } catch (e) {} /* tilgangsnøkkelen */
  await run("kv", "readwrite", (s) => { ["ghDirty", "ghSist", "ghSlett", "bibliotekEndret"].forEach((k) => s.delete(k)); });
}

/* ---------- Oppstart ---------- */
function renderAll() { renderLib(); renderProgram(); renderTiles(); renderFilter(); renderEntries(); renderBackup(); renderStoreInfo(); renderNaring(); if (!exBox.contains(document.activeElement)) renderFields(); }

const standalone = window.navigator.standalone === true || window.matchMedia("(display-mode: standalone)").matches;
$("safari-banner").hidden = standalone;
let startTab = location.hash.slice(1);
if (!startTab) { try { startTab = localStorage.getItem("tl-fane") || ""; } catch (e) {} if (startTab) history.replaceState(null, "", "#" + startTab); }
showTab(startTab);
try { if (localStorage.getItem("tl-histdel") === "naring") visHistDel("naring"); } catch (e) {}
renderProgram(); renderFields(); renderLib(); renderHint();
fSave.disabled = true;

(async () => {
  try {
    idb = await openDb();
    await ryddGithub();
    await loadMeta();
    const [all, l, pg, ml] = await Promise.all([dbAll(), kvGet("bibliotek"), kvGet("program"), kvGet("matlogg")]);
    matlogg = Array.isArray(ml) ? ml : [];
    /* Første gang (eller hvis det lagrede programmet er ødelagt) brukes startprogrammet */
    if (!applyProgram(pg)) { await kvSet("program", currentProgram()); await setMeta({ programStandard: true }); }
    buildOktOptions();
    entries = Array.isArray(all) ? all : []; sortEntries();
    lib = Array.isArray(l) ? l.filter((x) => typeof x === "string" && x) : [];
    ready = true; fSave.disabled = false;
    renderAll();
    const rep = await repairAnnet(); if (rep) { renderAll(); say(histStatus, plural(rep, "økt", "økter") + " er flyttet tilbake til riktig økt i programmet."); }
    draftOn = true;
    restoreDraft();
    if (entries.length) requestPersist();
  } catch (e) {
    const msg = "Lagringen på telefonen kunne ikke åpnes. Last appen på nytt.";
    say(histStatus, msg); say(fStatus, msg);
  }
})();

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
