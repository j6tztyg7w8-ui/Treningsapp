"use strict";
/* Program-siden: visning, anbefaling og redigering av programmet. */

/* ---------- Program ---------- */
/* Fullt navn på det som skjer en dag i uka */
function dayTitle(w) { return !w.key ? "Hvile" : w.key === "annet" ? (w.tittel || "Annet") : planOf(w.key).navn; }

function renderProgram() {
  const ti = weekIdx(new Date()), week = $("week"); week.textContent = "";
  WEEK.forEach((w, i) => {
    const b = btn(i === ti ? "today" : null, null, () => { const t = w.key && $("ses-" + w.key); if (t) { t.open = true; t.scrollIntoView({ behavior: "smooth", block: "start" }); } });
    if (i === ti) b.setAttribute("aria-current", "date");
    b.append(el("span", "d", w.d), el("span", "dot " + (w.key ? planOf(w.key).type : "rest")), el("span", "w", w.w));
    b.setAttribute("aria-label", w.d + ": " + dayTitle(w));
    week.appendChild(b);
  });
  const todayKey = WEEK[ti].key, todayTitle = todayKey ? dayTitle(WEEK[ti]) : "hviledag";
  $("program-sub").textContent = "I dag: " + todayTitle;
  const box = $("sessions"), open = {};
  box.querySelectorAll("details").forEach((d) => { open[d.id] = d.open; });
  box.textContent = "";
  if (todayKey === "annet") {
    const c = el("div", "card glass other");
    c.append(el("span", "tag", "I dag"), el("h2", null, todayTitle), el("p", "note", "Logg den under «Annet» med øvelser fra biblioteket."));
    box.appendChild(c);
  }
  ORDER.forEach((key) => {
    const p = planOf(key), d = el("details", "session glass " + p.type, null, { id: "ses-" + key });
    d.open = (d.id in open) ? open[d.id] : key === todayKey;
    const t = el("span", "sum-txt");
    t.append(el("strong", null, p.navn), el("span", "small", (key === todayKey ? "I dag · " : "") + p.tag + (key === "loping" ? "" : " · " + p.ovelser.length + " øvelser")));
    const s = el("summary"); s.append(el("span", "bar"), t, chevron()); d.appendChild(s);
    const body = el("div", "session-body");
    if (key === "loping") {
      body.appendChild(el("p", "note", "Løping inne eller ute. Logg tid og distanse, så regner appen ut tempoet."));
      const lastRun = entries.find((e) => e.okt === "loping");
      if (lastRun) { const l = lopData(lastRun); body.appendChild(el("p", "note", "Sist: " + [lastRun.tittel, l.tid, l.km, l.tempo].filter(Boolean).join(" · "))); }
    } else {
      p.ovelser.forEach((o) => {
        const r = el("div", "ex-row"), nm = el("span", null, o.navn); addMerker(nm, o.merke);
        r.append(nm, el("span", "sr", o.sr), el("span", "kg", ""));
        const hit = lastFor(o.navn, key) || lastFor(o.navn);
        if (hit) {
          const fra = fmtDate(hit.e.date) + (hit.e.okt !== key ? ", " + entryTitle(hit.e) : "");
          r.appendChild(el("span", "last", "Sist (" + fra + "): " + hit.sett));
          const nx = anbefaling(o.sr, hit.sett); if (nx) r.appendChild(el("span", "neste", "Neste: " + nx));
        } else if (o.kg) r.appendChild(el("span", "last", "Ingen logg ennå · startvekt " + o.kg));
        body.appendChild(r);
      });
    }
    d.appendChild(body); box.appendChild(d);
  });
}

/* ---------- Programmet: lagring og redigering ---------- */
const DAYS = ["Man", "Tir", "Ons", "Tor", "Fre", "Lør", "Søn"], DAYS_LONG = ["Mandag", "Tirsdag", "Onsdag", "Torsdag", "Fredag", "Lørdag", "Søndag"];
const FIXED = ["annet", "loping"];
const TYPES = [["push", "Push"], ["pull", "Pull"], ["legs", "Bein"], ["other", "Annet"]];
/* Lager et program-objekt av det appen bruker nå. Dette er formatet som lagres og skrives til iCloud-filen. */
function currentProgram() {
  return {
    okter: Object.keys(PLAN).filter((k) => !FIXED.includes(k)).map((k) => ({ key: k, navn: PLAN[k].navn, type: PLAN[k].type, tag: PLAN[k].tag || "", hidden: !!PLAN[k].hidden,
      ovelser: PLAN[k].ovelser.map((o) => ({ navn: o.navn, sr: o.sr || "", kg: o.kg || "", merke: o.merke || "" })) })),
    order: ORDER.filter((k) => !FIXED.includes(k)),
    uke: WEEK.map((w) => ({ key: w.key, tittel: w.tittel || "" })),
    mal: Object.assign({}, MAL)   /* målene for næring følger med programmet */
  };
}
/* Tar i bruk et program-objekt: bygger PLAN, ORDER og WEEK på nytt */
function applyProgram(p) {
  if (!p || !Array.isArray(p.okter) || !Array.isArray(p.uke) || p.uke.length !== 7) return false;
  const np = {};
  p.okter.forEach((o) => {
    if (!o || !o.key || FIXED.includes(o.key)) return;
    np[o.key] = { navn: String(o.navn || "Økt"), type: TYPES.some((t) => t[0] === o.type) ? o.type : "other", tag: String(o.tag || ""), hidden: !!o.hidden,
      ovelser: (Array.isArray(o.ovelser) ? o.ovelser : []).filter((x) => x && String(x.navn || "").trim()).map((x) => ({ navn: String(x.navn).trim(), sr: String(x.sr || ""), kg: String(x.kg || ""), merke: String(x.merke || "") })) };
  });
  /* Målene for næring: bare gyldige tall over 0 tas i bruk */
  if (p.mal && typeof p.mal === "object") Object.keys(MAL).forEach((k) => { const v = Number(p.mal[k]); if (v > 0) MAL[k] = v; });
  PLAN = Object.assign(np, { loping: PLAN.loping, annet: PLAN.annet });
  ORDER = (Array.isArray(p.order) ? p.order : []).filter((k) => np[k] && !np[k].hidden).concat(["loping"]);
  WEEK = p.uke.map((u, i) => {
    const key = u && u.key && PLAN[u.key] && !PLAN[u.key].hidden ? u.key : null;
    const tittel = key === "annet" ? String((u && u.tittel) || "") : "";
    /* w er den korte teksten i ukestripa */
    return { d: DAYS[i], key, tittel, w: !key ? "Hvile" : key === "annet" ? (tittel ? tittel.split(/\s+/)[0].slice(0, 4) + "." : "Annet") : PLAN[key].navn };
  });
  return true;
}
/* Tar i bruk et program og lagrer det. Brukes både fra redigeringen og ved import fra fil. */
async function useProgram(p, endret, usendt) {
  if (!applyProgram(p)) return false;
  await kvSet("program", currentProgram());
  await setMeta({ programStandard: false, programEndret: endret, progUsendt: usendt });
  buildOktOptions(); return true;
}

/* Anbefaling for neste økt: klarte du toppen av rep-spennet på alle arbeidssett, øk vekten */
function anbefaling(sr, sist) {
  const m = String(sr || "").match(/×\s*(\d+)(?:\s*[–-]\s*(\d+))?/); if (!m) return "";
  const topp = +(m[2] || m[1]);
  /* Finner alle «vekt x reps» i teksten. Kommaet i 42,5 hører til tallet, så både «45x6, 45x6» og «45x6,45x6» virker. */
  const sett = Array.from(String(sist || "").matchAll(/(\d+(?:[.,]\d+)?)\s*x\s*(\d+)/gi), (x) => ({ kg: parseFloat(x[1].replace(",", ".")), reps: +x[2] }));
  if (!sett.length) return "";
  const maks = Math.max(...sett.map((x) => x.kg)), arbeid = sett.filter((x) => x.kg === maks);
  const kg = (v) => String(Math.round(v * 100) / 100).replace(".", ",") + " kg";
  if (arbeid.every((x) => x.reps >= topp)) return maks >= 20 ? "prøv " + kg(maks + 2.5) : "klarte " + topp + " reps – prøv neste vekt opp";
  return kg(maks) + ", mål " + topp + " reps på alle sett";
}

/* ----- Redigering ----- */
/* editProg er en kopi av programmet som redigeres. Den tas i bruk først når du trykker Lagre. */
let editProg = null, editKey = null;
function startProgEdit() { editProg = JSON.parse(JSON.stringify(currentProgram())); editKey = null; renderProgEdit(); }
$("prog-edit-btn").addEventListener("click", () => { startProgEdit(); goTab("progedit"); window.scrollTo(0, 0); });
function peOkt(k) { return editProg.okter.find((o) => o.key === k); }
function peInput(val, ph, label, onInput) {
  const i = el("input", null, null, { type: "text", value: val || "", placeholder: ph || "", autocomplete: "off" });
  i.setAttribute("aria-label", label);
  i.addEventListener("input", () => onInput(i.value)); return i;
}
function select(id, options, value, onChange) {
  const s = el("select", null, null, { id });
  options.forEach((o) => s.appendChild(el("option", null, o[1], { value: o[0] })));
  s.value = value; s.addEventListener("change", () => onChange(s.value)); return s;
}
function renderProgEdit() {
  const box = $("progedit"); box.textContent = "";
  if (!editProg) startProgEdit();
  if (editKey) { renderOktEdit(box); return; }
  const head = el("div", "pe-head");
  head.append(
    btn("pe-link", "Avbryt", () => { editProg = null; goTab("program"); }),
    el("h1", null, "Rediger program"),
    btn("pe-link strong", "Lagre", async () => {
      if (await useProgram(editProg, new Date().toISOString(), true)) {
        editProg = null; renderAll(); goTab("program");
        say($("prog-status"), "Programmet er lagret. Det skrives til iCloud-filen neste gang snarveien kjører.");
      } else say($("pe-status"), "Noe er galt med programmet. Prøv igjen.");
    }));
  box.appendChild(head);
  const st = el("p", "status", null, { id: "pe-status" }); st.setAttribute("role", "status"); box.appendChild(st);

  const uke = el("div", "card glass"); uke.appendChild(el("h3", null, "Ukeplan"));
  const opts = [["", "Hvile"]].concat(editProg.order.filter((k) => peOkt(k) && !peOkt(k).hidden).map((k) => [k, peOkt(k).navn]), [["annet", "Annet (fra biblioteket)"], ["loping", "Løping"]]);
  editProg.uke.forEach((u, i) => {
    const sel = select("pe-day-" + i, opts, u.key || "", (v) => { editProg.uke[i] = { key: v || null, tittel: v === "annet" ? (u.tittel || "") : "" }; renderProgEdit(); });
    uke.appendChild(labeled(DAYS_LONG[i], sel, "pe-day"));
    if (u.key === "annet") uke.appendChild(peInput(u.tittel, "Navn på timen, f.eks. HIIT eller gruppetime", "Navn på " + DAYS_LONG[i] + "-timen", (v) => { editProg.uke[i].tittel = v; }));
  });
  box.appendChild(uke);

  const ok = el("div", "card glass"); ok.appendChild(el("h3", null, "Økter"));
  editProg.order.forEach((k) => {
    const o = peOkt(k); if (!o || o.hidden) return;
    const b = btn("pe-row", null, () => { editKey = k; renderProgEdit(); window.scrollTo(0, 0); });
    b.append(el("span", "dot " + o.type), el("strong", null, o.navn), el("span", "small", plural(o.ovelser.length, "øvelse", "øvelser")), chevron());
    ok.appendChild(b);
  });
  ok.appendChild(btn("pe-link", "+ Ny økt", () => {
    const k = "okt-" + uid(); editProg.okter.push({ key: k, navn: "Ny økt", type: "other", tag: "", hidden: false, ovelser: [] }); editProg.order.push(k);
    editKey = k; renderProgEdit(); window.scrollTo(0, 0);
  }));
  box.appendChild(ok);
  box.appendChild(el("p", "small", "Løping og Annet er faste og kan ikke redigeres her. Endringer lagres først når du trykker Lagre."));
}
function renderOktEdit(box) {
  const o = peOkt(editKey); if (!o) { editKey = null; renderProgEdit(); return; }
  const head = el("div", "pe-head");
  head.append(
    btn("pe-link", "‹ Program", () => { o.ovelser = o.ovelser.filter((x) => String(x.navn || "").trim()); editKey = null; renderProgEdit(); window.scrollTo(0, 0); }),
    el("h1", null, o.navn || "Økt"), el("span"));
  box.appendChild(head);

  const info = el("div", "card glass"), r2 = el("div", "row2");
  r2.append(labeled("Navn", peInput(o.navn, "f.eks. Push A", "Navn på økta", (v) => { o.navn = v; })),
    labeled("Beskrivelse", peInput(o.tag, "f.eks. Tung bryst", "Beskrivelse", (v) => { o.tag = v; })));
  info.append(r2, labeled("Type (farge)", select("pe-type", TYPES, o.type, (v) => { o.type = v; })));
  box.appendChild(info);

  const list = el("div", "card glass"); list.appendChild(el("h3", null, "Øvelser"));
  const move = (from, to) => { if (to < 0 || to >= o.ovelser.length) return; o.ovelser.splice(to, 0, o.ovelser.splice(from, 1)[0]); renderProgEdit(); };
  o.ovelser.forEach((x, i) => {
    const n = i + 1, f = el("div", "flds"), r = el("div", "row2");
    const navn = peInput(x.navn, "Navn på øvelsen", "Øvelse " + n, (v) => { x.navn = v; }); navn.classList.add("pe-navn");
    r.append(peInput(x.sr, "Sett × reps, f.eks. 3 × 8–10", "Sett og reps for øvelse " + n, (v) => { x.sr = v; }),
      peInput(x.kg, "Startvekt (valgfri)", "Startvekt for øvelse " + n, (v) => { x.kg = v; }));
    f.append(navn, r, peInput(x.merke, "Merkelapper, skilt med komma, f.eks. Sittende, hantel", "Merkelapp for øvelse " + n, (v) => { x.merke = v; }));
    const a = el("div", "acts");
    const mk = (txt, lbl, fn, cls) => { const b = btn(cls, txt, fn); b.setAttribute("aria-label", lbl); a.appendChild(b); };
    mk("↑", "Flytt opp", () => move(i, i - 1));
    mk("↓", "Flytt ned", () => move(i, i + 1));
    mk("✕", "Fjern øvelse " + n, () => { o.ovelser.splice(i, 1); renderProgEdit(); }, "del");
    const row = el("div", "pe-ex"); row.append(f, a); list.appendChild(row);
  });
  list.appendChild(btn("pe-link", "+ Legg til øvelse", () => {
    o.ovelser.push({ navn: "", sr: "3 × 8–10", kg: "", merke: "" }); renderProgEdit();
    const ins = $("progedit").querySelectorAll(".pe-navn"); if (ins.length) ins[ins.length - 1].focus();
  }));
  box.appendChild(list);

  /* Økta skjules i stedet for å slettes, så gamle logger fortsatt får riktig navn */
  const del = confirmBtn("btn-ghost", "Slett økta", "Trykk igjen for å slette", () => {
    o.hidden = true; editProg.order = editProg.order.filter((k) => k !== o.key);
    editProg.uke = editProg.uke.map((u) => (u.key === o.key ? { key: null, tittel: "" } : u));
    editKey = null; renderProgEdit();
  });
  del.style.justifySelf = "start";
  box.append(del, el("p", "small", "Gamle logger av denne økta blir liggende i Historikk."));
}
