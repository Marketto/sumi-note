// Una nota = un file .md con intestazione (R-DATI-02), leggibile anche senza l'app. Logica pura.
import { markdownToHtml } from "../md-render.js";
import { htmlToMarkdown } from "../import/html-md.js";
// Nome del file: «Titolo [id].md»; allegati accanto: «id~nome». Intestazione YAML con valori JSON (YAML valido).
const FIELDS = ["id", "title", "notebook", "tags", "pinned", "archived", "color", "bg", "format", "trashed", "link", "sharedWith", "created", "updated", "source", "attachments"];

export const safeName = s => String(s || "").replace(/[\\/:*?"<>|#%\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
export const fileName = n => `${safeName(n.title) || "Nota"} [${n.id}].md`;
export const attFile = (id, name) => `${id}~${safeName(name) || "allegato"}`;
export const idFromName = name => (String(name).match(/\[([\w-]+)\]\.md$/i) || [])[1] || null;
/** Id della nota di un file del cloud: quello tra parentesi quadre, oppure uno fisso ricavato dal nome. */
export const remoteId = name => idFromName(name) || `f${hash(String(name)).toString(36)}`;

/** Testo del file: intestazione + corpo, con i link agli allegati che puntano ai file accanto. */
export function noteToMd(n) {
  // Campi nuovi con il loro valore di partenza: una nota salvata prima che esistessero dà lo stesso file (e la stessa impronta).
  const meta = { ...n, bg: n.bg || "", format: n.format === "html" ? "html" : "", trashed: n.trashed > 0 ? n.trashed : 0, link: n.link || "", sharedWith: Array.isArray(n.sharedWith) ? n.sharedWith : [], created: new Date(n.created).toISOString(), updated: new Date(n.updated).toISOString(), attachments: (n.attachments || []).map(a => ({ name: a.name, mime: a.mime, file: attFile(n.id, a.name) })) };
  const head = FIELDS.map(k => `${k}: ${JSON.stringify(meta[k] ?? "")}`).join("\n");
  const body = n.body.replace(/\]\(att:([^)]+)\)/g, (_, name) => `](${encodeURI(attFile(n.id, decodeURI(name)))})`)
    .replace(/src="att:([^"]+)"/g, (_, name) => `src="${encodeURI(attFile(n.id, decodeURI(name)))}"`); // note in HTML
  return `---\n${head}\n---\n\n${body}\n`;
}

/** Dal file alla nota (allegati senza byte: { name, mime, file }). Senza intestazione: nota nuova dal nome del file. */
export function mdToNote(text, name = "", now = Date.now()) {
  const src = String(text).replace(/\r\n?/g, "\n").replace(/^﻿/, "");
  const m = src.match(/^---\n([\s\S]*?)\n---\n?/);
  const meta = {};
  if (m) for (const line of m[1].split("\n")) {
    const i = line.indexOf(":"); if (i < 1) continue;
    const k = line.slice(0, i).trim(), v = line.slice(i + 1).trim();
    try { meta[k] = JSON.parse(v); } catch { meta[k] = v.replace(/^["']|["']$/g, ""); }
  }
  const atts = Array.isArray(meta.attachments) ? meta.attachments.filter(a => a && a.name) : [];
  let body = (m ? src.slice(m[0].length) : src).replace(/^\n+/, "").replace(/\n+$/, "");
  for (const a of atts) body = body.split(`](${encodeURI(a.file)})`).join(`](att:${encodeURI(a.name)})`).split(`src="${encodeURI(a.file)}"`).join(`src="att:${encodeURI(a.name)}"`);
  const title = typeof meta.title === "string" ? meta.title : String(name).replace(/\s*\[[\w-]+\]\.md$|\.md$/i, "");
  const ms = v => { const t = Date.parse(v); return Number.isFinite(t) ? t : now; };
  return {
    id: typeof meta.id === "string" && /^[\w-]+$/.test(meta.id) ? meta.id : remoteId(name),
    title, body,
    notebook: typeof meta.notebook === "string" ? meta.notebook : "",
    tags: Array.isArray(meta.tags) ? meta.tags.map(String) : [],
    pinned: meta.pinned === true, archived: meta.archived === true,
    color: typeof meta.color === "string" ? meta.color : "",
    bg: typeof meta.bg === "string" ? meta.bg : "",
    format: meta.format === "html" ? "html" : "",
    trashed: Number.isFinite(meta.trashed) && meta.trashed > 0 ? meta.trashed : 0,
    link: typeof meta.link === "string" ? meta.link : "",
    sharedWith: Array.isArray(meta.sharedWith) ? meta.sharedWith.map(String) : [],
    created: ms(meta.created), updated: ms(meta.updated),
    source: typeof meta.source === "string" ? meta.source : "",
    attachments: atts.map(a => ({ name: String(a.name), mime: String(a.mime || ""), file: String(a.file || "") })),
  };
}

/** Impronta del contenuto (FNV-1a): serve a capire se una nota è cambiata dall'ultima sincronizzazione. */
export function hash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
export const noteHash = n => hash(noteToMd({ ...n, attachments: (n.attachments || []).map(a => ({ name: a.name, mime: a.mime })) }));

/** Stesso contenuto anche se le date di modifica sono diverse e il Markdown è scritto in modo un po' diverso
 *  (es. riga vuota prima di un elenco, «*» invece di «-»): serve a non chiedere «quale tieni?» per due note uguali. */
export function sameContent(a, b) {
  const canon = n => {
    const body = n.format === "html" ? n.body : htmlToMarkdown(markdownToHtml(n.body || ""));
    return noteToMd({ ...n, body, created: 0, updated: 0, attachments: (n.attachments || []).map(x => ({ name: x.name, mime: x.mime })) });
  };
  return canon(a) === canon(b);
}
