"use strict";
/* Næring: leser matloggen fra matappen og viser protein, karbo, fett, mettet fett og fiber mot målene dine.
   Matloggen er en JSON-liste der hver linje er én ting du har spist, med ferdig utregnede tall:
   { dato: "2026-12-04", tid: "08:17", hva: "Skyr", kcal: 93, protein: 16, karbo: 6.4, fiber: 0.5, fett: 0.3, mettet: 0.2 }
   Treningsappen bare leser matloggen. Den endrer den aldri. */

/* ---------- Næringsstoffene ---------- */
/* [nøkkel i matloggen, navn på skjermen, enhet] */
const NUT = [["kcal", "Energi", "kcal"], ["protein", "Protein", "g"], ["karbo", "Karbo", "g"], ["fett", "Fett", "g"], ["mettet", "Mettet fett", "g"], ["fiber", "Fiber", "g"]];
const nutName = (k) => NUT.find((n) => n[0] === k)[1];
const nutUnit = (k) => NUT.find((n) => n[0] === k)[2];
/* Tak: stoffer du skal holde deg UNDER. Alle de andre er mål du skal opp til. */
const TAK = ["mettet"];
const erTak = (k) => TAK.includes(k);
/* Henter mettet fett fra en linje. Godtar flere skrivemåter, i tilfelle matappen bruker et annet navn.
   Gir null når tallet mangler, så vi kan skille «mangler» fra «0 gram». */
function mettetAv(m) {
  for (const k of ["mettet", "mettetFett", "mettet_fett", "mettetfett"]) {
    if (m[k] !== undefined && m[k] !== null && m[k] !== "" && !isNaN(Number(m[k]))) return Number(m[k]);
  }
  return null;
}

/* ---------- Tilstand ---------- */
let matlogg = [];                              /* hele matloggen, slik den kom fra matappen */
let nDato = todayISO();                        /* dagen som vises */
let nVis = "dag";                              /* "dag", "uke" eller "mal" */
let nStoff = "protein";                        /* næringsstoffet i ukegrafen */
let pendingMat = 0;                            /* tidspunkt da hente-snarveien ble åpnet */
const naringStatus = $("naring-status");

/* ---------- Regning ---------- */
/* Summerer alt du spiste en dag. n er antall ting som er logget. */
function dayTotals(dato) {
  /* mangler = antall linjer uten tall for mettet fett */
  const t = { kcal: 0, protein: 0, karbo: 0, fett: 0, mettet: 0, fiber: 0, n: 0, mangler: 0 };
  matlogg.forEach((m) => {
    if (m.dato !== dato) return;
    NUT.forEach(([k]) => { if (k !== "mettet") t[k] += Number(m[k]) || 0; });
    const mf = mettetAv(m);
    if (mf === null) t.mangler++; else t.mettet += mf;
    t.n++;
  });
  return t;
}
/* Datoen n dager før eller etter */
function addDays(dato, n) { const d = parseISO(dato); d.setDate(d.getDate() + n); return iso(d); }
/* Mandagen i uka datoen ligger i */
function mondayOf(dato) { return addDays(dato, -weekIdx(parseISO(dato))); }
/* Treningsøktene som er logget en dag */
function oktOnDay(dato) { return entries.filter((e) => e.date === dato); }
function rund(v, k) { return k === "kcal" ? String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, " ") : String(Math.round(v)); }

/* ---------- Visning ---------- */
function renderNaring() {
  const box = $("naring"); if (!box) return;
  box.textContent = "";
  if (!matlogg.length) { box.append(emptyCard()); return; }
  if (nVis === "uke") renderUke(box);
  else if (nVis === "mal") renderMal(box);
  else renderDag(box);
}

function emptyCard() {
  const c = el("div", "card glass");
  c.append(el("h3", null, "Ingen matlogg ennå"),
    el("p", "small", "Hent matloggen fra matappen, så ser du protein, karbo, fett, mettet fett og fiber mot målene dine."),
    hentKnapper());
  return c;
}

/* Knappene for å hente matloggen: via snarveien, lime inn, eller velge fila */
function hentKnapper() {
  const row = el("div", "btns2");
  row.append(btn("btn-soft", "Hent mat", startFetchMat), btn("btn-soft", "Lim inn", pasteMat, { id: "mat-paste" }), btn("btn-soft", "Velg fil", () => $("mat-file").click()));
  return row;
}

function renderDag(box) {
  const t = dayTotals(nDato), okter = oktOnDay(nDato), erIdag = nDato === todayISO();
  /* Datolinja med piler */
  const nav = el("div", "n-nav");
  const prev = btn("n-arrow", "‹", () => { nDato = addDays(nDato, -1); renderNaring(); }, { ariaLabel: "Forrige dag" });
  const next = btn("n-arrow", "›", () => { nDato = addDays(nDato, 1); renderNaring(); }, { ariaLabel: "Neste dag", disabled: erIdag });
  const mid = el("div", "n-dato");
  mid.append(el("strong", null, (erIdag ? "I dag, " : "") + fmtDate(nDato)),
    el("span", "small", okter.length ? "● " + okter.map(entryTitle).join(", ") : "Ingen økt logget"));
  nav.append(prev, mid, next);
  box.appendChild(nav);

  if (!t.n) box.appendChild(el("p", "small", "Ingenting logget i matappen denne dagen."));
  else if (t.mangler) box.appendChild(el("p", "small n-mangler", "Mettet fett mangler for " + t.mangler + " av " + t.n + " linjer denne dagen, så tallet kan være litt for lavt."));

  /* Ett kort med energi og de fire næringsstoffene */
  const card = el("div", "card glass n-card");
  NUT.forEach(([k]) => card.appendChild(nutRow(k, t[k], MAL[k])));
  box.appendChild(card);

  const links = el("div", "n-links");
  links.append(btn("pe-link", "Se uka som graf ›", () => { nVis = "uke"; renderNaring(); }), btn("pe-link", "Endre mål", () => { nVis = "mal"; renderNaring(); }));
  box.appendChild(links);
  box.append(el("p", "small", "Matloggen ble hentet " + (meta.matHentet ? fmtWhen(meta.matHentet) : "–") + "."), hentKnapper());
}

/* Én linje: navn, verdi mot mål, fremdriftslinje og hvor mye som gjenstår.
   For et tak (mettet fett) står det «maks», og linja blir oransje når du går over. */
function nutRow(k, v, mal) {
  const pct = mal > 0 ? Math.round((v / mal) * 100) : 0;
  const tak = erTak(k), over = tak && v > mal;
  const row = el("div", "n-row n-" + k + (tak ? " n-sub" : "") + (over ? " n-over" : ""));
  const head = el("div", "n-head");
  const verdi = el("span", "n-val", rund(v, k) + " "); verdi.appendChild(el("span", "n-goal", "/ " + (tak ? "maks " : "") + rund(mal, k) + " " + nutUnit(k)));
  head.append(el("span", "n-name", tak ? "hvorav mettet" : nutName(k)), verdi);
  const bar = el("div", "n-bar"), fill = el("div", "n-fill"); fill.style.width = Math.min(100, pct) + "%"; bar.appendChild(fill);
  const rest = mal - v;
  let tekst;
  if (tak) tekst = over ? rund(-rest, k) + " " + nutUnit(k) + " over taket" : rund(rest, k) + " " + nutUnit(k) + " under taket";
  else tekst = rest > 0 ? rund(rest, k) + " " + nutUnit(k) + " igjen" : "Målet er nådd";
  row.append(head, bar, el("span", "small", tekst + " · " + pct + " %"));
  return row;
}

function renderUke(box) {
  const man = mondayOf(nDato), dager = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(man, i)), idag = todayISO();
  /* Uka med piler */
  const nav = el("div", "n-nav");
  nav.append(btn("n-arrow", "‹", () => { nDato = addDays(man, -7); renderNaring(); }, { ariaLabel: "Forrige uke" }));
  const mid = el("div", "n-dato"); mid.append(el("strong", null, "Uke med " + fmtDate(man)), el("span", "small", "til " + fmtDate(dager[6])));
  nav.append(mid, btn("n-arrow", "›", () => { nDato = addDays(man, 7); renderNaring(); }, { ariaLabel: "Neste uke", disabled: dager[6] >= idag }));
  box.appendChild(nav);

  /* Velg næringsstoff */
  const chips = el("div", "chips-scroll"); chips.setAttribute("role", "group"); chips.setAttribute("aria-label", "Velg næringsstoff");
  NUT.forEach(([k]) => { const b = btn("fchip", nutName(k), () => { nStoff = k; renderNaring(); }); b.setAttribute("aria-pressed", String(k === nStoff)); chips.appendChild(b); });
  box.appendChild(chips);

  /* Søylene. Høyden regnes i forhold til den største verdien eller målet. */
  const mal = MAL[nStoff], tot = dager.map((d) => (d > idag ? null : dayTotals(d)));
  const topp = Math.max(mal, ...tot.map((t) => (t ? t[nStoff] : 0))) * 1.15 || 1;
  const card = el("div", "card glass");
  const tak = erTak(nStoff);
  card.appendChild(el("strong", null, nutName(nStoff) + " per dag · " + (tak ? "maks " : "mål ") + rund(mal, nStoff) + " " + nutUnit(nStoff)));
  const chart = el("div", "n-chart n-" + nStoff);
  const line = el("div", "n-goalline"); line.style.bottom = (mal / topp) * 100 + "%"; chart.appendChild(line);
  dager.forEach((d, i) => {
    const col = el("div", "n-col" + (d === idag ? " today" : ""));
    const t = tot[i];
    if (t && t.n) {
      /* Mål: lys søyle når du er under. Tak: oransje søyle når du er over. */
      const v = t[nStoff], b = el("div", "n-barv" + (tak ? (v > mal ? " over" : "") : (v >= mal ? "" : " under"))); b.style.height = (v / topp) * 100 + "%";
      col.append(el("span", "n-num", rund(v, nStoff)), b);
    }
    chart.appendChild(col);
  });
  card.appendChild(chart);
  const labels = el("div", "n-labels");
  dager.forEach((d, i) => { const l = el("div"); l.append(el("span", null, DAYS[i]), el("span", "n-dot" + (oktOnDay(d).length ? " on" : ""))); labels.appendChild(l); });
  card.append(labels, el("p", "small", tak ? "Stiplet linje = taket. Fylt prikk = dag med trening. Oransje søyle = over taket." : "Stiplet linje = målet. Fylt prikk = dag med trening. Lys søyle = under målet."));
  box.appendChild(card);

  /* Tre nøkkeltall for dagene med matlogg */
  const med = tot.map((t, i) => ({ t, d: dager[i] })).filter((x) => x.t && x.t.n);
  const snitt = (xs) => (xs.length ? xs.reduce((s, x) => s + x.t[nStoff], 0) / xs.length : 0);
  const trening = med.filter((x) => oktOnDay(x.d).length);
  const tiles = el("div", "tiles");
  [[med.length ? rund(snitt(med), nStoff) + " " + nutUnit(nStoff) : "–", "snitt per dag"],
   tak ? [med.filter((x) => x.t[nStoff] <= mal).length + " av " + med.length, "dager under taket"]
       : [med.filter((x) => x.t[nStoff] >= mal).length + " av " + med.length, "dager nådd mål"],
   [trening.length ? rund(snitt(trening), nStoff) + " " + nutUnit(nStoff) : "–", "snitt treningsdager"]]
    .forEach((x) => { const tl = el("div", "tile glass"); tl.append(el("span", "v", x[0]), el("span", "l", x[1])); tiles.appendChild(tl); });
  box.appendChild(tiles);
  box.appendChild(btn("pe-link", "‹ Tilbake til dag", () => { nVis = "dag"; renderNaring(); }));
}

function renderMal(box) {
  const card = el("div", "card glass");
  card.append(el("h3", null, "Mål for næring"), el("p", "small", "Samme mål hver dag. Mettet fett er et tak du skal holde deg under (rådet er under 10 % av energien, ca. 28 g ved 2 500 kcal)."));
  const grid = el("div", "n-malgrid"), felt = {};
  NUT.forEach(([k, navn, enhet]) => {
    const i = textInput({ id: "mal-" + k, inputMode: "numeric", value: String(MAL[k]) });
    felt[k] = i; grid.appendChild(labeled(navn + (erTak(k) ? ", maks" : "") + " (" + enhet + ")", i));
  });
  card.appendChild(grid);
  const navn = textInput({ id: "mat-snarvei", value: settings.mat });
  navn.addEventListener("input", () => { settings.mat = navn.value; saveSettings(); });
  card.appendChild(labeled("Navn på hente-snarveien", navn));
  const st = el("p", "status"); st.setAttribute("role", "status");
  const knapper = el("div", "btns2");
  knapper.append(btn("btn-soft", "Avbryt", () => { nVis = "dag"; renderNaring(); }), btn("btn", "Lagre", async () => {
    const ny = {};
    for (const [k] of NUT) {
      const v = Math.round(parseFloat(String(felt[k].value).replace(",", ".")));
      if (!(v > 0)) { say(st, "Skriv et tall større enn 0 for " + nutName(k).toLowerCase() + "."); return; }
      ny[k] = v;
    }
    /* Målene lagres sammen med programmet, så de også havner i iCloud-filen */
    const p = currentProgram(); p.mal = ny;
    if (await useProgram(p, new Date().toISOString(), true)) { nVis = "dag"; renderAll(); say(naringStatus, "Målene er lagret."); }
    else say(st, "Kunne ikke lagre målene. Prøv igjen.");
  }));
  card.append(knapper, st);
  box.appendChild(card);
}

/* ---------- Hente matloggen ---------- */
function startFetchMat() {
  const name = (settings.mat || "").trim();
  if (!name) { say(naringStatus, "Skriv inn navnet på hente-snarveien under Endre mål."); return; }
  pendingMat = Date.now();
  say(naringStatus, "Åpner snarveien. Når du er tilbake, trykker du «Lim inn».");
  location.href = "shortcuts://run-shortcut?name=" + encodeURIComponent(name);
}
async function pasteMat() {
  let text = "";
  try { text = await navigator.clipboard.readText(); }
  catch (e) { say(naringStatus, "Fikk ikke lese utklippstavlen. Trykk «Lim inn» igjen og velg «Lim inn» i boblen."); return; }
  pendingMat = 0;
  await importMat(text);
}
$("mat-file").addEventListener("change", async (ev) => {
  const f = ev.target.files && ev.target.files[0]; ev.target.value = "";
  if (f) await importMat(await f.text());
});
/* Leser matloggen, sjekker at den ser riktig ut, og lagrer den i appen */
async function importMat(text) {
  let data = null;
  try { data = JSON.parse(String(text).replace(/^﻿/, "")); } catch (e) {}
  if (!Array.isArray(data)) { say(naringStatus, "Det ser ikke ut som matloggen. Trykk «Hent mat» først, eller velg matlogg.json."); return; }
  const ok = data.filter((m) => m && /^\d{4}-\d{2}-\d{2}$/.test(String(m.dato)));
  matlogg = ok;
  await kvSet("matlogg", ok);
  await setMeta({ matHentet: new Date().toISOString() });
  nVis = "dag"; renderNaring();
  say(naringStatus, "Matloggen er hentet: " + plural(ok.length, "linje", "linjer") + " fra " + plural(new Set(ok.map((m) => m.dato)).size, "dag", "dager") + ".");
}
/* Kom du tilbake fra hente-snarveien, går appen rett til Næring så du kan trykke «Lim inn» */
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible" || !pendingMat) return;
  const fersk = Date.now() - pendingMat < 5 * 60 * 1000;
  pendingMat = 0;
  if (!fersk) return;
  goTab("historikk"); visHistDel("naring");
  setTimeout(() => { const b = $("mat-paste"); if (b) b.focus(); }, 80);
  say(naringStatus, "Trykk «Lim inn» for å hente matloggen inn i appen.");
});

/* ---------- Bryteren Trening | Næring i Historikk ---------- */
function visHistDel(del) {
  const naring = del === "naring";
  $("hist-trening").hidden = naring; $("naring-del").hidden = !naring;
  $("hs-trening").setAttribute("aria-selected", String(!naring)); $("hs-naring").setAttribute("aria-selected", String(naring));
  try { localStorage.setItem("tl-histdel", del); } catch (e) {}
  if (naring) renderNaring();
}
$("hs-trening").addEventListener("click", () => visHistDel("trening"));
$("hs-naring").addEventListener("click", () => visHistDel("naring"));
