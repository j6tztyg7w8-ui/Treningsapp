"use strict";
/* Sikkerhetskopi til iCloud via snarvei, eksport og import. */

/* ---------- Sikkerhetskopi: snarvei og fil ---------- */
function q(v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; }
function csvLine(arr) { return arr.map(q).join(";"); }
function flat(s) { return String(s || "").replace(/\r\n?/g, "\n"); }
/* Hele biblioteket skrives som én linje med Økt = BIBLIOTEK, og øvelsene skilt med « | » */
function libRow(names, ts) { ts = ts || new Date().toISOString(); return ["BIBLIOTEK", ts.slice(0, 10), "BIBLIOTEK", "", "", names.join(" | "), "", "", ts]; }
/* Programmet lagres som én linje med Økt = PROGRAM, når du har endret det i appen */
function progRow(ts) { ts = ts || new Date().toISOString(); return ["PROGRAM", ts.slice(0, 10), "PROGRAM", "", "", JSON.stringify(currentProgram()), "", "", ts]; }
function entryRows(e) {
  const ov = (e.ovelser || []).filter((o) => o && o.sett);
  const base = [e.id, e.date, planOf(e.okt).navn, e.tittel || "", e.sted || ""], note = flat(e.notat), ts = e.opprettet || "";
  if (!ov.length) return [base.concat(["", "", note, ts])];
  return ov.map((o, i) => base.concat([o.navn, o.sett, i === 0 ? note : "", ts]));
}
function unsentCount() { return entries.filter((e) => !e.iFil).length + meta.slettKo.length + (meta.bibUsendt ? 1 : 0) + (meta.progUsendt ? 1 : 0); }
function openShortcut(text) {
  location.href = "shortcuts://run-shortcut?name=" + encodeURIComponent(settings.snarvei.trim()) + "&input=text&text=" + encodeURIComponent(text);
}
async function sendToFile(all, statusEl, msg) {
  if (!settings.snarvei.trim()) { say(statusEl, "Skriv inn navnet på snarveien under Annet › Lagring."); return; }
  const toSend = (all ? entries.slice() : entries.filter((e) => !e.iFil)).sort(byDate);
  const dels = meta.slettKo;
  const withLib = meta.bibUsendt || all, withProg = !meta.programStandard && (meta.progUsendt || all);
  if (!toSend.length && !dels.length && !withLib && !withProg) { say(statusEl, "Alt er allerede sendt til filen."); return; }
  if (toSend.length > 150) { say(statusEl, "Det er for mange økter til å sende på én gang. Trykk «CSV» under Eksporter, og lagre filen som Treningslogg.csv i Snarveier-mappen i iCloud Drive."); return; }
  const lines = [];
  if (!meta.header) lines.push(csvLine(CSV_HEAD));
  toSend.forEach((e) => entryRows(e).forEach((r) => lines.push(csvLine(r))));
  const now = new Date().toISOString();
  dels.forEach((d) => lines.push(csvLine([d.id, d.date, "SLETTET", "", "", "", "", "", now])));
  if (withLib) lines.push(csvLine(libRow(lib, now)));
  if (withProg) lines.push(csvLine(progRow(now)));
  toSend.forEach((e) => { e.iFil = true; });
  await dbPut(toSend);
  await setMeta({ slettKo: [], header: true, sistSendt: now, bibUsendt: meta.bibUsendt && !withLib, progUsendt: meta.progUsendt && !withProg });
  renderBackup();
  say(statusEl, msg || "Åpner snarveien …");
  openShortcut(lines.join("\n"));
}
async function testShortcut() {
  const st = $("s-status");
  if (!settings.snarvei.trim()) { say(st, "Skriv inn navnet på snarveien først."); return; }
  const lines = [];
  if (!meta.header) { lines.push(csvLine(CSV_HEAD)); await setMeta({ header: true }); }
  lines.push(csvLine(["#test", todayISO(), "Test fra appen", "", "", "", "", "Denne linjen hoppes over ved import", new Date().toISOString()]));
  say(st, "Åpner snarveien. Sjekk at Treningslogg.csv dukker opp i Filer › iCloud Drive › Snarveier.");
  openShortcut(lines.join("\n"));
}

/* Statuskortet vises både i Historikk og under Annet › Lagring */
function buildBackupCard(box) {
  let st = box._status;
  if (!st) { st = el("p", "status"); st.setAttribute("role", "status"); box._status = st; }
  const n = unsentCount(), has = entries.length > 0;
  /* [prikk, tekst] for iCloud-linja, og tittel øverst */
  const [dot, txt] = !settings.auto ? ["", "Slått av"] : n > 0 ? ["warn", plural(n, "endring", "endringer") + " ikke sendt"]
    : ["ok", has ? "Alt sendt" + (meta.sistSendt ? " · " + fmtWhen(meta.sistSendt) : "") : "Klar"];
  const title = !has ? "Ingen økter i appen" : !settings.auto ? "Loggen ligger bare i appen" : n > 0 ? "Sikkerhetskopien er ikke oppdatert" : "Loggen er sikkerhetskopiert";
  const good = settings.auto && (n === 0 || !has);

  const ico = el("div", "backup-ico" + (good ? "" : " warn")); ico.appendChild(icon(good ? ICON_OK : ICON_WARN));
  const t = el("div", "backup-txt"); t.append(el("strong", null, title), el("span", "small", has ? plural(entries.length, "økt", "økter") + " i appen" : "Har du en logg i iCloud, kan du hente den her."));
  const head = el("div", "backup-head"); head.append(ico, t);
  const row = el("div", "brow"); row.append(el("span", "bdot " + dot), el("strong", null, "iCloud-fil"), el("span", null, txt));
  const rb = el("div", "brows"); rb.appendChild(row);

  const btns = el("div", "btns2");
  if (!has) btns.append(btn("btn-soft", "Hent fra iCloud", () => startFetch(st)), btn("btn-soft", "Lim inn", () => pasteImport(st)));
  if (settings.auto && n > 0) btns.appendChild(btn("btn-soft", "Send til fil", () => sendToFile(false, st).catch(() => say(st, "Noe gikk galt. Prøv igjen."))));
  if (has) btns.appendChild(btn("btn-soft", "Importer fil", () => { importStatusEl = st; $("imp-file").click(); }));
  box.replaceChildren(head, rb, btns, st);
}
function renderBackup() { buildBackupCard($("backup-hist")); buildBackupCard($("backup-lag")); renderHint(); }

/* Be iOS om varig lagring */
async function requestPersist() {
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) {}
  renderStoreInfo();
}
async function renderStoreInfo() {
  let p = null;
  try { if (navigator.storage && navigator.storage.persisted) p = await navigator.storage.persisted(); } catch (e) {}
  $("app-store-info").textContent = plural(entries.length, "økt", "økter") + " lagret på telefonen. Varig lagring: " + (p === true ? "på" : p === false ? "ikke bekreftet av iOS ennå" : "ukjent") + ". Kopien i iCloud er det som beskytter loggen.";
}

/* ---------- Eksport ---------- */
async function shareFile(blob, filename, type, statusEl) {
  const file = new File([blob], filename, { type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); say(statusEl, "Velg «Arkiver i Filer» for å lagre filen."); return; }
    catch (e) { if (e && e.name === "AbortError") { say(statusEl, ""); return; } }
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  say(statusEl, "Filen er lastet ned.");
}
function allRowsAsc(withLib) {
  const rows = [];
  entries.slice().sort(byDate).forEach((e) => rows.push(...entryRows(e)));
  if (withLib) rows.push(libRow(lib));
  if (withLib && !meta.programStandard) rows.push(progRow());
  return rows;
}
async function exportXlsx(statusEl) {
  if (!entries.length) { say(statusEl, "Ingen økter å eksportere."); return; }
  say(statusEl, "Lager Excel-fil …");
  try { await loadScript(XLSX_URL); }
  catch (e) { say(statusEl, "Excel trenger nett for å lastes. Prøv CSV, som virker uten nett."); return; }
  /* Ark 1: bare gjeldende økter. Ark 2: øvelsesbiblioteket, én øvelse per rad. Alt lagres som tekst. */
  const ws = XLSX.utils.aoa_to_sheet([CSV_HEAD].concat(allRowsAsc(false)));
  ws["!cols"] = [{ wch: 12 }, { wch: 11 }, { wch: 9 }, { wch: 22 }, { wch: 14 }, { wch: 28 }, { wch: 34 }, { wch: 50 }, { wch: 22 }];
  const wsLib = XLSX.utils.aoa_to_sheet([["Øvelse"]].concat(lib.map((n) => [n])));
  wsLib["!cols"] = [{ wch: 32 }];
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Treningslogg"); XLSX.utils.book_append_sheet(wb, wsLib, "Bibliotek");
  const out = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  await shareFile(new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "Treningslogg " + todayISO() + ".xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", statusEl);
}
async function exportCsv(statusEl) {
  if (!entries.length) { say(statusEl, "Ingen økter å eksportere."); return; }
  const text = "﻿" + [csvLine(CSV_HEAD)].concat(allRowsAsc(true).map(csvLine)).join("\r\n");
  await shareFile(new Blob([text], { type: "text/csv" }), "Treningslogg.csv", "text/csv", statusEl);
}
$("exp-xlsx").addEventListener("click", () => exportXlsx($("exp-status")));
$("exp-csv").addEventListener("click", () => exportCsv($("exp-status")));

/* ---------- Import ---------- */
let importStatusEl = $("imp-status");
$("imp-btn").addEventListener("click", () => { importStatusEl = $("imp-status"); $("imp-file").click(); });
let pendingPaste = false;
function startFetch(statusEl) {
  const name = (settings.hent || "").trim();
  if (!name) { say(statusEl, "Skriv inn navnet på hente-snarveien under Annet › Lagring."); return; }
  pendingPaste = Date.now();
  say(statusEl, "Åpner snarveien. Når den er ferdig, trykker du tilbake-pilen øverst til venstre og så «Lim inn».");
  location.href = "shortcuts://run-shortcut?name=" + encodeURIComponent(name);
}
async function pasteImport(statusEl) {
  let text = "";
  try { text = await navigator.clipboard.readText(); }
  catch (e) { say(statusEl, "Fikk ikke lese utklippstavlen. Trykk «Lim inn» igjen og velg «Lim inn» i boblen som dukker opp."); return; }
  if (!text || !/dato/i.test(text)) { say(statusEl, "Utklippstavlen inneholder ikke treningsloggen. Trykk «Hent fra iCloud» først."); return; }
  pendingPaste = false;
  say(statusEl, "Leser loggen …");
  try { say(statusEl, await importRows(rowsFromText(text))); }
  catch (e) { say(statusEl, e && e.userMsg ? e.userMsg : "Kunne ikke lese loggen fra utklippstavlen."); }
}
$("imp-fetch").addEventListener("click", () => startFetch($("imp-status")));
$("imp-paste").addEventListener("click", () => pasteImport($("imp-status")));
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && pendingPaste) {
    /* Bare én gang, og bare rett etter at hente-snarveien ble åpnet */
    const fresh = Date.now() - pendingPaste < 5 * 60 * 1000;
    pendingPaste = false;
    if (!fresh) return;
    goTab("annet"); $("seg-lag").click();
    setTimeout(() => { $("restore-card").scrollIntoView({ block: "center" }); $("imp-paste").focus(); }, 80);
    say($("imp-status"), "Trykk «Lim inn» for å hente loggen inn i appen.");
  }
});
$("imp-file").addEventListener("change", async (ev) => {
  const file = ev.target.files && ev.target.files[0]; ev.target.value = "";
  if (!file) return;
  const st = importStatusEl; say(st, "Leser filen …");
  try { say(st, await importFile(file)); }
  catch (e) { say(st, e && e.userMsg ? e.userMsg : "Kunne ikke lese filen. Er det en CSV- eller Excel-fil fra denne appen?"); }
});
function parseCSV(text, delim) {
  const rows = []; let row = [], cell = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else inQ = false; }
      else cell += c;
    } else if (c === '"') inQ = true;
    else if (c === delim) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
function normDate(s) {
  s = String(s || "").trim(); let m;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  if ((m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/))) return m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
  if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/))) { const y = m[3].length === 2 ? "20" + m[3] : m[3]; return y + "-" + m[1].padStart(2, "0") + "-" + m[2].padStart(2, "0"); }
  return "";
}
function oktKey(name) {
  const n = String(name || "").trim().toLowerCase();
  return Object.keys(PLAN).find((k) => PLAN[k].navn.toLowerCase() === n) || "annet";
}
function signature(e) { return [e.date, e.okt, e.tittel || "", JSON.stringify((e.ovelser || []).map((o) => [o.navn, o.sett]))].join("|"); }
function rowsFromText(text) {
  text = String(text).replace(/^\ufeff/, "");
  const lines = text.split(/\r?\n/);
  const first = lines.find((l) => /dato/i.test(l)) || lines[0] || "";
  return parseCSV(text, first.split(";").length >= first.split(",").length ? ";" : ",");
}
async function importFile(file) {
  let rows;
  if (/\.xlsx?$/i.test(file.name)) {
    try { await loadScript(XLSX_URL); } catch (e) { throw { userMsg: "Excel-filer trenger nett for å leses. Prøv igjen med nett, eller bruk CSV." }; }
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
    rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: "" });
    const libName = wb.SheetNames.find((n) => n.toLowerCase() === "bibliotek");
    if (libName) {
      const names = XLSX.utils.sheet_to_json(wb.Sheets[libName], { header: 1, raw: false, defval: "" }).slice(1).map((r) => String(r[0] || "").trim()).filter(Boolean);
      if (names.length) rows.push(libRow(names));
    }
  } else rows = rowsFromText(await file.text());
  return importRows(rows);
}
async function importRows(rows) {
  const hi = rows.findIndex((r) => r.some((c) => String(c).trim().toLowerCase() === "dato"));
  if (hi === -1) throw { userMsg: "Fant ingen kolonne som heter «Dato» i filen." };
  const col = {}; rows[hi].forEach((c, i) => { const k = String(c).trim().toLowerCase(); if (!(k in col)) col[k] = i; });
  const get = (r, k) => (k in col && r[col[k]] != null) ? String(r[col[k]]).trim() : "";
  const hasId = "id" in col;
  if (hasId && !meta.header) await setMeta({ header: true });
  const groups = new Map(), deleted = new Set(), libSnaps = {}, progSnaps = []; let prevKey = null, n = 0;
  rows.slice(hi + 1).forEach((r) => {
    if (!r || !r.length) return;
    const id = get(r, "id"), oktName = get(r, "økt");
    if (id.startsWith("#")) return;
    if (get(r, "dato").toLowerCase() === "dato") return;
    if (oktName === "PROGRAM") { progSnaps.push({ ts: get(r, "lagret"), json: get(r, "øvelse") }); return; }
    if (oktName === "BIBLIOTEK") { const ts = get(r, "lagret"); if (!libSnaps[ts]) libSnaps[ts] = []; get(r, "øvelse").split("|").map((x) => x.trim()).filter(Boolean).forEach((n) => libSnaps[ts].push(n)); return; }
    if (oktName === "SLETTET") { if (id) deleted.add(id); return; }
    const date = normDate(get(r, "dato")); if (!date) return;
    let key;
    if (hasId && id) key = id;
    else { const k = [date, oktName, get(r, "navn på økt"), get(r, "sted")].join("|"); if (k !== prevKey) n++; prevKey = k; key = "g" + n; }
    let g = groups.get(key);
    if (!g) { g = { fileId: hasId && id ? id : "", date, oktName, tittel: get(r, "navn på økt"), sted: get(r, "sted"), ovelser: [], notat: "", opprettet: get(r, "lagret") }; groups.set(key, g); }
    const navn = get(r, "øvelse"), sett = get(r, "sett");
    if (navn && sett && !g.ovelser.some((o) => o.navn === navn && o.sett === sett)) g.ovelser.push({ navn, sett });
    const note = get(r, "notat"); if (note && !g.notat) g.notat = note;
  });
  /* Programmet tas i bruk FØR øktene leses, så øktnavn som «Pull A» kjennes igjen.
     Nyeste versjon i filen brukes hvis den er nyere enn det appen har. */
  let progMsg = "";
  const ps = progSnaps.sort((a, b) => cmp(a.ts, b.ts)).pop();
  if (ps && (meta.programStandard || ps.ts > meta.programEndret)) {
    let pj = null; try { pj = JSON.parse(ps.json); } catch (e) {}
    if (await useProgram(pj, ps.ts, false)) progMsg = " Programmet ditt er hentet.";
  }
  const haveIds = new Set(entries.map((e) => e.id)), haveSig = new Set(entries.map(signature));
  const fresh = []; let skipped = 0;
  groups.forEach((g) => {
    if (g.fileId && deleted.has(g.fileId)) return;
    const okt = oktKey(g.oktName);
    const e = { date: g.date, okt, ovelser: g.ovelser, notat: g.notat.slice(0, 2000), opprettet: g.opprettet || new Date().toISOString() };
    let tittel = g.tittel; if (okt === "annet" && !tittel && g.oktName && g.oktName.toLowerCase() !== "annet") tittel = g.oktName;
    if (tittel) e.tittel = tittel.slice(0, 60);
    if (g.sted) e.sted = g.sted.slice(0, 60);
    e.id = g.fileId || "imp-" + hash(signature(e));
    e.iFil = !!g.fileId;
    const sig = signature(e);
    if (haveIds.has(e.id) || haveSig.has(sig) || (!e.ovelser.length && !e.notat)) { skipped++; return; }
    haveIds.add(e.id); haveSig.add(sig); fresh.push(e);
  });
  /* Øvelsesbiblioteket: nyeste versjon i filen, lagt sammen med det som allerede er i appen */
  let libAdded = 0;
  const snapKeys = Object.keys(libSnaps).sort();
  if (snapKeys.length) {
    const latest = libSnaps[snapKeys[snapKeys.length - 1]], lower = lib.map((x) => x.toLowerCase());
    const add = latest.filter((x, i) => latest.indexOf(x) === i && !lower.includes(x.toLowerCase()));
    if (add.length) {
      lib = lib.concat(add).sort((a, b) => a.localeCompare(b, "nb")); libAdded = add.length;
      await kvSet("bibliotek", lib);
      renderLib(); if (fOkt.value === "annet") renderAnnet();
    }
  }
  let libMsg = progMsg + (libAdded ? " " + plural(libAdded, "øvelse", "øvelser") + " lagt til i biblioteket." : "");
  if (fresh.length) {
    await dbPut(fresh); entries = entries.concat(fresh); sortEntries(); requestPersist();
  }
  /* Kjøres også når bare programmet er nytt, så gamle «Annet · Pull A» flyttes og skjermen oppdateres */
  if (fresh.length || progMsg) { await repairAnnet(); renderAll(); }
  if (!fresh.length) return (groups.size ? "Ingen nye økter. Alle " + plural(skipped, "økt", "økter") + " i filen finnes allerede i appen." : "Fant ingen økter i filen.") + libMsg;
  return "La inn " + plural(fresh.length, "økt", "økter") + "." + (skipped ? " " + plural(skipped, "økt", "økter") + " fantes fra før." : "") + libMsg;
}

/* ---------- Annet: segmenter og innstillinger ---------- */
const SEGS = [["seg-lag", "sub-lag"], ["seg-forkl", "sub-forkl"]];
SEGS.forEach((s) => $(s[0]).addEventListener("click", () => {
  SEGS.forEach((t) => { const on = t[0] === s[0]; $(t[0]).setAttribute("aria-selected", String(on)); $(t[1]).hidden = !on; });
  try { localStorage.setItem("tl-seg", s[0]); } catch (e) {}
}));
try { const sg = localStorage.getItem("tl-seg"); if (sg && $(sg) && sg !== "seg-lag") $(sg).click(); } catch (e) {}
const sName = $("s-name"), sAuto = $("s-auto");
sName.value = settings.snarvei; sAuto.checked = settings.auto;
sName.addEventListener("input", () => { settings.snarvei = sName.value; saveSettings(); });
$("s-hent").value = settings.hent;
$("s-hent").addEventListener("input", () => { settings.hent = $("s-hent").value; saveSettings(); });
sAuto.addEventListener("change", () => { settings.auto = sAuto.checked; saveSettings(); renderBackup(); });
$("s-test").addEventListener("click", () => testShortcut().catch(() => say($("s-status"), "Noe gikk galt. Prøv igjen.")));
$("s-all").addEventListener("click", () => sendToFile(true, $("s-status"), "Åpner snarveien med alle øktene. Dobbeltlinjer i filen er ufarlige.").catch(() => say($("s-status"), "Noe gikk galt. Prøv igjen.")));
