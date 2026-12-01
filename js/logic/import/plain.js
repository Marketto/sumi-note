// Note di Apple e file semplici: .md, .txt, .html (esportati con app come Exporter o con un Comando rapido di iOS).
// La cartella del file diventa il taccuino; le immagini citate con percorso relativo diventano allegati. Logica pura.
import { htmlToMarkdown, decodeEntities } from "./html-md.js";
import { makeNote, uniqueName, attLink, mimeOf, titleFrom } from "../note.js";

export const PLAIN = /\.(md|markdown|txt|html?)$/i;
const dirOf = p => p.split("/").slice(0, -1).join("/");
const baseName = p => p.split("/").pop().replace(/\.[^.]+$/, "");
const join = (dir, rel) => {
  const parts = (dir ? dir.split("/") : []);
  for (const s of rel.split("/")) { if (s === "..") parts.pop(); else if (s && s !== ".") parts.push(s); }
  return parts.join("/");
};

/** file: { name (percorso), text, date }; files: Map percorso → bytes (per le immagini nello stesso archivio). */
export function parsePlain(file, files = new Map(), now = Date.now()) {
  const path = file.name, dir = dirOf(path), html = /\.html?$/i.test(path);
  const src = String(file.text).replace(/^﻿/, "");
  let body = html ? htmlToMarkdown(src) : src.replace(/\r\n?/g, "\n");
  let title = html ? decodeEntities((src.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "").trim() : "";
  // Prima riga «# Titolo» come titolo (non ripetuta nel testo).
  const h = body.match(/^\s*#\s+(.+)\n?/);
  if (!title && h) { title = h[1].trim(); body = body.slice(h[0].length); }
  if (title && body.trimStart().startsWith(title)) body = body.trimStart().slice(title.length);
  const taken = new Set(), attachments = [];
  body = body.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, ref) => {
    if (/^(https?|data|att):/i.test(ref)) return m;
    const p = join(dir, decodeURI(ref)), bytes = files.get(p);
    if (!bytes) return m;
    const a = { name: uniqueName(p.split("/").pop(), taken), mime: mimeOf(p), bytes };
    attachments.push(a); return attLink(a);
  });
  const folder = dir.split("/").filter(s => !/^(notes?|note|export|exported|apple notes|icloud)$/i.test(s)).pop() || "";
  return makeNote({
    title: title || titleFrom(body, baseName(path)) || baseName(path), body,
    notebook: folder || "Note di Apple", attachments,
    created: file.date, updated: file.date, source: "apple",
  }, now);
}
