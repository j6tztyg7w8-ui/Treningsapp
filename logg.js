"use strict";
/* Logg-siden: skjemaet, løping, redigering av økter og kladd. */

/* ---------- Logg ---------- */
const form = $("log-form"), fDate = $("f-date"), fOkt = $("f-okt"), fNote = $("f-note"), fSted = $("f-sted");
const fSave = $("f-save"), fStatus = $("f-status"), exBox = $("ex-fields");
function buildOktOptions() {
  const cur = fOkt.value; fOkt.textContent = "";
  ORDER.concat(["annet"]).forEach((k) => { if (PLAN[k] && !PLAN[k].hidden) fOkt.appendChild(el("option", null, PLAN[k].navn, { value: k })); });
  if (cur && PLAN[cur] && !PLAN[cur].hidden) fOkt.value = cur;
}
buildOktOptions();
/* Økta og «Annet»-navnet som står i ukeplanen for en dato */
function defaultKey(s) { return WEEK[weekIdx(parseISO(s))].key || "loping"; }
function defaultTittel(s) { return WEEK[weekIdx(parseISO(s))].tittel || ""; }
let lopInne = true;
function renderLoping() {
  const old = {}; exBox.querySelectorAll("input[data-navn]").forEach((i) => { old[i.dataset.navn] = i.value; });
  exBox.textContent = "";
  const seg = el("div", "seg"); seg.setAttribute("role", "radiogroup"); seg.setAttribute("aria-label", "Inne eller ute");
  ["Inne", "Ute"].forEach((v) => {
    const b = btn(null, v, () => { lopInne = v === "Inne"; renderLoping(); saveDraft(); });
    b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String((v === "Inne") === lopInne));
    seg.appendChild(b);
  });
  exBox.appendChild(seg);
  const row = el("div", "row2");
  [["Tid", "Tid", "f.eks. 42,54"], ["Distanse", "Distanse (km)", "f.eks. 6,01"]].forEach((f) => {
    const i = textInput({ id: "lp-" + f[0], inputMode: "decimal", placeholder: f[2], value: old[f[0]] || "" }, f[0]);
    i.addEventListener("input", updTempo); row.appendChild(labeled(f[1], i));
  });
  exBox.appendChild(row);
  exBox.appendChild(el("div", "tempo-box", null, { id: "lp-tempo" }));
  const last = entries.find((e) => e.okt === "loping" && e.id !== editingId && (e.tittel || "") === (lopInne ? "Inne" : "Ute"));
  if (last) { const d = lopData(last); exBox.appendChild(el("p", "small", "Sist (" + (lopInne ? "inne" : "ute") + "): " + [d.tid, d.km, d.tempo].filter(Boolean).join(" · "))); }
  exBox.appendChild(el("p", "small", "Tid skrives som minutter,sekunder, f.eks. 42,54. Over en time: t,mm,ss, f.eks. 1,05,30."));
  updTempo();
}
function updTempo() {
  const tb = $("lp-tempo"); if (!tb) return;
  const sec = parseTid($("lp-Tid").value), km = parseKm($("lp-Distanse").value);
  tb.replaceChildren(el("span", "tl", "Tempo"), el("span", "tv", sec && km ? tempoTxt(sec, km) : "–"));
}

function renderFields() {
  const key = fOkt.value;
  if (key === "annet") { renderAnnet(); return; }
  if (key === "loping") { renderLoping(); return; }
  const old = {}; exBox.querySelectorAll("input").forEach((i) => { old[i.dataset.navn] = i.value; });
  exBox.textContent = "";
  const field = (id, navn, title, hint, placeholder) => {
    const lab = el("label", null, null, { htmlFor: id });
    lab.append(title, hint ? el("span", "lastx", hint) : "", textInput({ id, placeholder: placeholder || "", value: old[navn] || "" }, navn));
    exBox.appendChild(lab);
  };
  planOf(key).ovelser.forEach((o, i) => {
    const ttl = el("span", null, o.navn); addMerker(ttl, o.merke);
    const last = lastSett(o.navn, key);
    field("ex-" + key + "-" + i, o.navn, ttl, last && "Sist: " + last, "vekt x reps, …");
  });
  /* Øvelser i en økt som redigeres, men som ikke lenger står i programmet */
  const planNames = planOf(key).ovelser.map((o) => o.navn);
  editExtra.filter((n) => !planNames.includes(n)).forEach((navn, i) => field("ex-x-" + i, navn, navn, "Ikke i programmet lenger. Tøm feltet for å fjerne den."));
}
function renderAnnet() {
  exBox.textContent = "";
  const ti = textInput({ id: "annet-tittel", maxLength: 60, placeholder: "f.eks. gruppetime eller crossfit", value: annetTittel });
  ti.addEventListener("input", () => { annetTittel = ti.value; });
  exBox.appendChild(labeled("Navn på økta (valgfritt)", ti));
  if (!lib.length) {
    const a = el("a", null, "Øvelser", { href: "#ovelser" }); a.style.color = "var(--accent)";
    const h = el("p", "small"); h.append("Biblioteket er tomt. Legg til øvelser under ", a, " først.");
    exBox.appendChild(h);
  }
  const sistTxt = (navn) => { const l = navn ? lastSett(navn) : ""; return l ? "Sist: " + l : ""; };
  annetRows.forEach((row, i) => {
    const sel = el("select", null, null, { id: "annet-ov-" + i });
    const names = lib.slice(); if (row.navn && !names.includes(row.navn)) names.unshift(row.navn);
    sel.appendChild(el("option", null, "Velg øvelse", { value: "" }));
    names.forEach((n) => sel.appendChild(el("option", null, n, { value: n })));
    sel.value = row.navn;
    const ls = el("span", "lastx", sistTxt(row.navn));
    const inp = textInput({ id: "annet-sett-" + i, placeholder: "f.eks. 60x8, 60x8", value: row.sett });
    inp.addEventListener("input", () => { row.sett = inp.value; });
    sel.addEventListener("change", () => { row.navn = sel.value; ls.textContent = sistTxt(row.navn); });
    const pl = el("label", "sett", null, { htmlFor: inp.id }); pl.append("Sett ", ls, inp);
    const rm = btn("btn-ghost", "Fjern", () => { annetRows.splice(i, 1); if (!annetRows.length) annetRows.push({ navn: "", sett: "" }); renderAnnet(); saveDraft(); });
    rm.setAttribute("aria-label", "Fjern øvelse " + (i + 1));
    const wrap = el("div", "annet-row"); wrap.append(labeled("Øvelse " + (i + 1), sel), pl, rm); exBox.appendChild(wrap);
  });
  const add = btn("btn-soft", "+ Legg til øvelse", () => { annetRows.push({ navn: "", sett: "" }); renderAnnet(); const s = $("annet-ov-" + (annetRows.length - 1)); if (s) s.focus(); });
  add.style.justifySelf = "start";
  exBox.appendChild(add);
}
function renderHint() {
  $("f-hint").textContent = settings.auto ? "Lagres i appen og i Treningslogg.csv i iCloud." : "Lagres bare i appen. Slå på sikkerhetskopi under Annet › Lagring.";
}

fDate.value = todayISO();
fOkt.value = defaultKey(fDate.value);
if (fOkt.value === "annet") annetTittel = defaultTittel(fDate.value);
fDate.addEventListener("change", () => { if (!oktTouched && fDate.value) { fOkt.value = defaultKey(fDate.value); exBox.textContent = ""; renderFields(); } });
fOkt.addEventListener("change", () => { oktTouched = true; editExtra = []; exBox.textContent = ""; renderFields(); });

/* ---------- Redigering ---------- */
let editingId = null, editExtra = [];
function setEditMode(on) {
  $("h-logg").textContent = on ? "Rediger økt" : "Logg økt";
  $("logg-sub").textContent = on ? "Rett det som er feil og trykk «Lagre endringer»." : "Skriv sett som vekt × reps, for eksempel 45x6, 45x6, 45x5";
  fSave.textContent = on ? "Lagre endringer" : "Lagre økt";
  $("f-cancel").hidden = !on;
}
/* ---------- Kladd: alt du skriver lagres fortløpende ---------- */
let draftOn = false;
function saveDraft() {
  if (!draftOn) return;
  const fields = {}; exBox.querySelectorAll("input[data-navn]").forEach((i) => { if (i.value) fields[i.dataset.navn] = i.value; });
  const empty = !Object.keys(fields).length && !fNote.value.trim() && !fSted.value.trim() && !annetRows.some((r) => r.navn || r.sett) && !editingId;
  try {
    if (empty) localStorage.removeItem("tl-kladd");
    else localStorage.setItem("tl-kladd", JSON.stringify({ date: fDate.value, okt: fOkt.value, sted: fSted.value, notat: fNote.value, fields, annetRows, annetTittel, editingId, editExtra, lopInne, tid: Date.now() }));
  } catch (e) {}
}
function clearDraft() { try { localStorage.removeItem("tl-kladd"); } catch (e) {} }
function restoreDraft() {
  let d = null; try { d = JSON.parse(localStorage.getItem("tl-kladd") || "null"); } catch (e) {}
  if (!d || !d.okt || !PLAN[d.okt]) return false;
  if (d.editingId && !entries.some((x) => x.id === d.editingId)) d.editingId = null;
  editingId = d.editingId || null; editExtra = Array.isArray(d.editExtra) ? d.editExtra : [];
  oktTouched = true; fDate.value = d.date || todayISO(); fOkt.value = d.okt;
  fSted.value = d.sted || ""; fNote.value = d.notat || "";
  annetRows = Array.isArray(d.annetRows) && d.annetRows.length ? d.annetRows : [{ navn: "", sett: "" }];
  annetTittel = d.annetTittel || ""; lopInne = d.lopInne !== false;
  exBox.textContent = ""; renderFields();
  exBox.querySelectorAll("input[data-navn]").forEach((i) => { if (d.fields && d.fields[i.dataset.navn]) i.value = d.fields[i.dataset.navn]; });
  updTempo();
  setEditMode(!!editingId);
  say(fStatus, "Kladden din er hentet tilbake. Trykk «" + fSave.textContent + "» når økta er ferdig.");
  return true;
}
form.addEventListener("input", saveDraft);
form.addEventListener("change", saveDraft);
/* Retur på tastaturet hopper til neste felt i stedet for å lagre økta */
form.addEventListener("keydown", (ev) => {
  if (ev.key !== "Enter" || ev.target.tagName === "TEXTAREA" || ev.target.tagName === "BUTTON") return;
  ev.preventDefault();
  const all = Array.from(form.querySelectorAll("input, select, textarea")).filter((x) => !x.disabled && x.offsetParent !== null);
  const next = all[all.indexOf(ev.target) + 1];
  if (next) next.focus(); else ev.target.blur();
});
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") saveDraft(); });
window.addEventListener("pagehide", saveDraft);

function resetForm() {
  editingId = null; editExtra = []; oktTouched = false;
  fDate.value = todayISO(); fOkt.value = defaultKey(fDate.value);
  fSted.value = ""; fNote.value = ""; annetRows = [{ navn: "", sett: "" }];
  annetTittel = fOkt.value === "annet" ? defaultTittel(fDate.value) : "";
  exBox.textContent = ""; setEditMode(false); renderFields();
  clearDraft();
}
function startEdit(e) {
  editingId = e.id; oktTouched = true;
  fDate.value = e.date; fOkt.value = PLAN[e.okt] ? e.okt : "annet";
  fSted.value = e.sted || ""; fNote.value = e.notat || "";
  const ov = (e.ovelser || []).filter((o) => o && o.navn);
  if (fOkt.value === "loping") { lopInne = e.tittel !== "Ute"; editExtra = []; }
  else if (fOkt.value === "annet") {
    annetTittel = e.tittel || "";
    annetRows = ov.length ? ov.map((o) => ({ navn: o.navn, sett: o.sett || "" })) : [{ navn: "", sett: "" }];
    editExtra = [];
  } else editExtra = ov.map((o) => o.navn);
  exBox.textContent = ""; renderFields();
  if (fOkt.value !== "annet") exBox.querySelectorAll("input[data-navn]").forEach((inp) => { const o = ov.find((x) => x.navn === inp.dataset.navn); inp.value = o ? (inp.dataset.navn === "Distanse" ? String(o.sett || "").replace(/\s*km$/, "") : o.sett || "") : ""; });
  updTempo();
  setEditMode(true); say(fStatus, ""); saveDraft();
  goTab("logg"); window.scrollTo(0, 0);
}
$("f-cancel").addEventListener("click", () => { resetForm(); say(fStatus, "Redigeringen er avbrutt."); goTab("historikk"); });

form.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  /* Lagre bare når selve «Lagre økt»-knappen er trykket, aldri fra tastaturet */
  if (ev.submitter !== fSave) { saveDraft(); return; }
  if (!ready || saving) return;
  if (!fDate.value) { say(fStatus, "Velg en dato."); return; }
  const ovelser = [], isAnnet = fOkt.value === "annet", isLop = fOkt.value === "loping";
  if (isLop) {
    const sec = parseTid($("lp-Tid").value), km = parseKm($("lp-Distanse").value);
    if (!sec || !km) { say(fStatus, "Fyll inn tid (f.eks. 42.54) og distanse (f.eks. 6,01)."); return; }
    ovelser.push({ navn: "Tid", sett: fmtTid(sec) }, { navn: "Distanse", sett: fmtKm(km) }, { navn: "Tempo", sett: tempoTxt(sec, km) });
  } else if (isAnnet) {
    let missing = false;
    annetRows.forEach((r) => { const v = String(r.sett || "").trim(); if (r.navn && v) ovelser.push({ navn: r.navn, sett: v.slice(0, 300) }); else if (!r.navn && v) missing = true; });
    if (missing) { say(fStatus, "Velg øvelse for alle sett du har fylt inn."); return; }
  } else {
    exBox.querySelectorAll("input").forEach((i) => { const v = i.value.trim(); if (v) ovelser.push({ navn: i.dataset.navn, sett: v.slice(0, 300) }); });
  }
  const notat = fNote.value.trim().slice(0, 2000);
  if (!ovelser.length && !notat) { say(fStatus, "Fyll inn minst én øvelse eller et notat."); return; }
  const old = editingId ? entries.find((x) => x.id === editingId) : null;
  if (editingId && !old) { resetForm(); say(fStatus, "Fant ikke økta du redigerte. Den kan være slettet."); return; }
  const e = { id: uid(), date: fDate.value, okt: fOkt.value, ovelser, notat, opprettet: old ? old.opprettet : new Date().toISOString(), iFil: false };
  if (isAnnet && annetTittel.trim()) e.tittel = annetTittel.trim().slice(0, 60);
  if (isLop) e.tittel = lopInne ? "Inne" : "Ute";
  if (fSted.value.trim()) e.sted = fSted.value.trim().slice(0, 60);
  saving = true; fSave.disabled = true; say(fStatus, "Lagrer …");
  try {
    await dbPut([e]);
    /* En endret økt lagres som en ny, og den gamle fjernes (og markeres som slettet i filen) */
    if (old) await removeEntry(old);
    entries.push(e); sortEntries();
    const wasEdit = !!old;
    resetForm();
    renderAll(); requestPersist();
    const where = wasEdit ? "Endringene er lagret." : "Lagret i appen.";
    if (settings.auto) await sendToFile(false, fStatus, where + " Åpner snarveien for å skrive til filen …");
    else say(fStatus, where);
  } catch (err) {
    say(fStatus, "Kunne ikke lagre. Prøv igjen.");
  } finally { saving = false; fSave.disabled = false; }
});
