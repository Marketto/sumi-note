// Evernote: file .enex (Evernote → Esporta taccuino/note). Un .enex = un taccuino: il nome del file diventa il taccuino.
// Titolo, testo (ENML → Markdown), etichette, date, allegati (collegati al testo con l'MD5). Logica pura.
import { htmlToMarkdown, decodeEntities } from "./html-md.js";
import { md5 } from "./md5.js";
import { makeNote, uniqueName, attLink, titleFrom } from "../note.js";

const one = (x, tag) => { const m = x.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`)); return m ? m[1] : ""; };
const all = (x, tag) => [...x.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "g"))].map(m => m[1]);
const unCdata = s => s.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1");
// 20231005T101112Z → millisecondi
const enDate = s => { const m = String(s).match(/(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)/); return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : NaN; };
const b64 = s => { const bin = atob(s.replace(/\s+/g, "")); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };

export const isEnex = text => /<en-export[\s>]/.test(String(text).slice(0, 2000));

/** Nota di Sumi da una nota di Evernote già letta (da .enex o dall'API): ENML → Markdown, immagini e allegati al loro posto.
 *  resources: [{ bytes, mime, name }] (l'MD5 dei byte collega l'allegato al tag en-media nel testo). */
export function noteFromEnml({ title, enml, created, updated, tags = [], notebook = "", resources = [] }, now = Date.now()) {
  const taken = new Set(), byHash = new Map(), attachments = [];
  for (const r of resources) {
    if (!r?.bytes) continue;
    const mime = r.mime || "application/octet-stream";
    const ext = mime.split("/")[1]?.replace("jpeg", "jpg").replace(/[^a-z0-9]/g, "") || "bin";
    const a = { name: uniqueName(String(r.name || "").trim() || `allegato.${ext}`, taken), mime, bytes: r.bytes };
    attachments.push(a); byHash.set(md5(r.bytes), a);
  }
  const used = new Set();
  let body = htmlToMarkdown(enml || "")
    .replace(/!\[\]\(en-media:([0-9a-f]+)\)/g, (_, h) => { const a = byHash.get(h); if (!a) return ""; used.add(a); return attLink(a); });
  const rest = attachments.filter(a => !used.has(a));
  if (rest.length) body += "\n\n" + rest.map(attLink).join("\n");
  return makeNote({ title: String(title || "").trim() || titleFrom(body, "Nota"), body, notebook, tags, attachments, created, updated, source: "evernote" }, now);
}

export function parseEnex(xml, notebook = "", now = Date.now()) {
  return all(xml, "note").map(x => noteFromEnml({
    title: decodeEntities(one(x, "title")),
    enml: unCdata(one(x, "content")),
    created: enDate(one(x, "created")), updated: enDate(one(x, "updated")),
    tags: all(x, "tag").map(t => decodeEntities(t)), notebook,
    resources: all(x, "resource").map(r => { const data = one(r, "data"); return data ? { bytes: b64(data), mime: one(r, "mime").trim(), name: decodeEntities(one(r, "file-name")) } : null; }),
  }, now));
}
