"use strict";
/* Historikk-siden: tall, filter og liste over økter. */

/* ---------- Historikk ---------- */
const histStatus = $("hist-status"), list = $("entries");
function exerciseNames() {
  const count = {};
  entries.forEach((e) => { if (e.okt !== "loping") (e.ovelser || []).forEach((o) => { if (o && o.navn && o.sett) count[o.navn] = (count[o.navn] || 0) + 1; }); });
  return Object.keys(count).sort((a, b) => count[b] - count[a] || a.localeCompare(b, "nb"));
}
function filtered() {
  if (!filter) return entries;
  if (filter === "Løping") return entries.filter((e) => e.okt === "loping");
  return entries.filter((e) => (e.ovelser || []).some((o) => o && o.navn === filter && o.sett));
}
function renderTiles() {
  const tiles = $("tiles"); tiles.textContent = "";
  const month = todayISO().slice(0, 7), start = new Date(); start.setDate(start.getDate() - weekIdx(start));
  const s = iso(start);
  [[entries.filter((e) => String(e.date) >= s).length, "denne uka"], [entries.filter((e) => String(e.date).slice(0, 7) === month).length, "denne måneden"], [entries.length, "totalt"]]
    .forEach((d) => { const t = el("div", "tile glass"); t.append(el("span", "v", String(d[0])), el("span", "l", d[1])); tiles.appendChild(t); });
}
function renderFilter() {
  const box = $("filter-chips"); box.textContent = "";
  const names = exerciseNames(); if (entries.some((e) => e.okt === "loping")) names.unshift("Løping");
  if (filter && !names.includes(filter)) filter = "";
  [""].concat(names).forEach((n) => {
    const b = btn("fchip", n || "Alle", () => { filter = n; renderFilter(); renderEntries(); });
    b.setAttribute("aria-pressed", String(n === filter)); box.appendChild(b);
  });
}
function renderEntries() {
  list.textContent = "";
  const rows = filtered();
  $("filter-title").textContent = filter ? filter + " · " + plural(rows.length, "økt", "økter") : "Alle økter";
  if (!rows.length) { list.appendChild(el("p", "small", entries.length ? "Ingen økter med denne øvelsen." : "Ingen økter logget ennå. Den første du lagrer, dukker opp her.")); return; }
  rows.forEach((e) => {
    const card = el("article", "entry glass " + planOf(e.okt).type), head = el("div", "entry-head");
    const navn = entryTitle(e) + " " + fmtDate(e.date);
    const ed = btn("btn-ghost", "Rediger", () => startEdit(e));
    const del = confirmBtn("btn-ghost", "Slett", "Bekreft", () => removeEntry(e).then(renderAll).catch(() => say(histStatus, "Kunne ikke slette økta. Prøv igjen.")));
    ed.setAttribute("aria-label", "Rediger " + navn); del.setAttribute("aria-label", "Slett " + navn);
    head.append(el("span", "dot"), el("strong", null, entryTitle(e)), el("span", "small", fmtDate(e.date) + (e.sted ? " · " + e.sted : "")), ed, del);
    card.appendChild(head);
    const ov = (e.ovelser || []).filter((o) => o && o.sett && (!filter || filter === "Løping" || o.navn === filter));
    if (e.okt === "loping") {
      const d = lopData(e), g = el("div", "lopgrid");
      [[d.tid, "tid"], [d.km, "distanse"], [d.tempo.replace(" min/km", ""), "min/km"]].forEach((x) => { const c = el("div"); c.append(el("b", null, x[0] || "–"), el("span", null, x[1])); g.appendChild(c); });
      card.appendChild(g);
    } else if (ov.length) {
      const ul = el("ul");
      ov.forEach((o) => { const li = el("li"); li.append(el("span", null, o.navn + ": "), o.sett); ul.appendChild(li); });
      card.appendChild(ul);
    }
    if (e.notat) card.appendChild(el("p", "n2", e.notat));
    list.appendChild(card);
  });
}
