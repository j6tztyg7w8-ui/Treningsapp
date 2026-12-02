"use strict";
/* Øvelsesbiblioteket. */

/* ---------- Bibliotek ---------- */
const libInput = $("lib-input"), libStatus = $("lib-status");
function renderLib() {
  const box = $("lib-list"); box.textContent = "";
  $("lib-count").textContent = "I biblioteket · " + lib.length;
  if (!lib.length) box.appendChild(el("span", "small", "Ingen øvelser ennå."));
  lib.forEach((n) => {
    const b = btn(null, "×", () => writeLib(lib.filter((x) => x !== n), n + " er fjernet.")); b.setAttribute("aria-label", "Fjern " + n);
    const c = el("span", "chip"); c.append(n, b); box.appendChild(c);
  });
  /* Øvelser fra «Annet»-økter i loggen som ikke er i biblioteket */
  const fl = $("lib-fromlog"); fl.textContent = "";
  const missing = logNamesMissing();
  $("lib-fromlog-card").hidden = !missing.length;
  missing.forEach((n) => fl.appendChild(btn("chip suggest", "+ " + n, () => addToLib(n))));
  const sug = $("lib-suggest"); sug.textContent = "";
  const lower = lib.map((x) => x.toLowerCase());
  SUGGEST.filter((n) => !lower.includes(n.toLowerCase())).forEach((n) => sug.appendChild(btn("chip suggest", "+ " + n, () => addToLib(n))));
}
async function writeLib(next, msg) {
  try {
    await kvSet("bibliotek", next); lib = next;
    await setMeta({ bibUsendt: true }); renderBackup();
    renderLib(); if (fOkt.value === "annet") renderAnnet(); say(libStatus, msg);
  }
  catch (e) { say(libStatus, "Kunne ikke lagre biblioteket. Prøv igjen."); }
}
function logNamesMissing() {
  const lower = new Set(lib.map((x) => x.toLowerCase())), seen = new Set(), out = [];
  entries.forEach((e) => {
    if (e.okt !== "annet") return;
    (e.ovelser || []).forEach((o) => {
      const n = o && String(o.navn || "").trim(); if (!n) return;
      const k = n.toLowerCase(); if (lower.has(k) || seen.has(k)) return;
      seen.add(k); out.push(n);
    });
  });
  return out.sort((a, b) => a.localeCompare(b, "nb"));
}
$("lib-fromlog-all").addEventListener("click", () => {
  const add = logNamesMissing(); if (!add.length) return;
  writeLib(lib.concat(add).sort((a, b) => a.localeCompare(b, "nb")), plural(add.length, "øvelse", "øvelser") + " lagt til fra loggen.");
});
function addToLib(name) {
  const n = String(name || "").trim().replace(/\s+/g, " ").slice(0, 60);
  if (!n) { say(libStatus, "Skriv inn et navn."); return; }
  if (lib.some((x) => x.toLowerCase() === n.toLowerCase())) { say(libStatus, n + " finnes allerede."); return; }
  writeLib(lib.concat([n]).sort((a, b) => a.localeCompare(b, "nb")), n + " er lagt til.");
  libInput.value = "";
}
$("lib-form").addEventListener("submit", (ev) => { ev.preventDefault(); addToLib(libInput.value); });
