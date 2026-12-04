// Google Keep → «Copia in Documenti Google» (modo veloce, scelta A del 2026-12-04): il documento con più note,
// esportato da Drive in HTML, torna a essere una nota per ciascuna. Logica pura.
// Separatori riconosciuti: titoli (h1–h3 e stile «title»/«subtitle» di Documenti), linee orizzontali, interruzioni di pagina.
// Le caselle di Keep (☐ ☑ □ ✓ ✔ ☒) diventano liste di spunta. Etichette, colori e date non arrivano in Documenti.
import { htmlToMarkdown } from "./html-md.js";
import { makeNote, titleFrom } from "../note.js";

const CUT = "␞"; // segno di separazione interno

/** Classi CSS di Documenti con lo stile «title»/«subtitle»: Docs esporta i paragrafi titolo come <p class="title">. */
function markCuts(html) {
  return String(html)
    .replace(/<hr\b[^>]*>/gi, `<p>${CUT}</p>`)
    .replace(/<[^>]+page-break-before:\s*always[^>]*>/gi, m => `<p>${CUT}</p>${m}`)
    .replace(/<p\b([^>]*\bclass="[^"]*\b(?:title|subtitle)\b[^"]*"[^>]*)>([\s\S]*?)<\/p>/gi, (_, a, inner) => `<p>${CUT}</p><h1>${inner}</h1>`)
    .replace(/<h([1-3])\b/gi, `<p>${CUT}</p><h$1`);
}

const checks = md => md
  .replace(/^(\s*)(?:[-*]\s+)?[☐□]\s*/gm, "$1- [ ] ")
  .replace(/^(\s*)(?:[-*]\s+)?[☑✓✔☒]\s*/gm, "$1- [x] ")
  .replace(/^(\s*- \[[ x]\] .*)\n\n(?=\s*- \[[ x]\] )/gm, "$1\n") // un paragrafo per voce in Documenti: lista compatta
  .replace(/^(\s*- \[[ x]\] .*)\n\n(?=\s*- \[[ x]\] )/gm, "$1\n");

/** html: documento esportato da Drive (text/html); name: nome del documento (titolo di riserva). */
export function parseKeepDoc(html, name = "", now = Date.now()) {
  const md = checks(htmlToMarkdown(markCuts(html)));
  const parts = md.split(new RegExp(`^\\s*${CUT}\\s*$`, "m")).map(s => s.trim()).filter(Boolean);
  return parts.map((part, i) => {
    let title = "", body = part;
    const h = part.match(/^#{1,3}\s+(.+)\n?/);
    if (h) { title = h[1].replace(/[*_~`]/g, "").trim(); body = part.slice(h[0].length).trim(); }
    else if (parts.length === 1 && name) title = String(name).trim();
    return makeNote({ title: title || titleFrom(body, `${name || "Keep"} ${i + 1}`), body, notebook: "Google Keep", created: now, updated: now, source: "keep" }, now);
  }).filter(n => n.title || n.body);
}

/** Testo condiviso da un'altra app (es. Keep → Invia → Sumi Note): prima riga titolo se non arriva il titolo. */
export function noteFromShare({ title = "", text = "", url = "" }, now = Date.now()) {
  let t = String(title).trim(), body = checks(String(text).replace(/\r\n?/g, "\n")).trim();
  if (url && !body.includes(url)) body += (body ? "\n\n" : "") + url;
  if (!t) { const first = body.split("\n")[0]; if (first && first.length <= 80 && body.includes("\n")) { t = first.trim(); body = body.slice(first.length).trim(); } }
  return makeNote({ title: t || titleFrom(body, "Nota"), body, created: now, updated: now, source: "share" }, now);
}
