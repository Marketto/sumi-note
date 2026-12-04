// Importazione (R-IMP-01…03): riconosce il formato di ogni file e restituisce le note, senza doppioni.
//   .enex → Evernote · .zip di Google Takeout (anche in più parti, solo la cartella Keep) o .json → Google Keep · .md/.txt/.html (anche in .zip) → Note di Apple e file semplici
// Logica pura: riceve [{ name, bytes, date? }], restituisce { notes, duplicates, counts, skipped }.
import { isEnex, parseEnex } from "./evernote.js";
import { isKeepJson, parseKeepNote } from "./keep.js";
import { PLAIN, parsePlain } from "./plain.js";
import { isZip, readZip } from "./zip.js";
import { dedupe } from "../note.js";

const td = new TextDecoder();
const base = p => p.split("/").pop();
const TAKEOUT = /^Takeout\//, TAKEOUT_KEEP = /^Takeout\/[^/]*Keep\//i;
const json = t => { try { return JSON.parse(t); } catch { return null; } };

/** Analizza i file e restituisce le note trovate, divise per provenienza.
 *  Gli zip si leggono tutti prima: un export di Takeout diviso in più parti (-001.zip, -002.zip…) ha gli allegati sparsi.
 *  In uno zip di Google Takeout si prende solo la cartella di Keep: Drive, Gmail e il resto non sono note. */
export async function importFiles(files, existing = [], now = Date.now()) {
  const notes = [], skipped = [];
  const byPath = new Map(), byDir = new Map(), zipped = [];
  for (const f of files) {
    if (!(/\.zip$/i.test(f.name) || isZip(f.bytes))) continue;
    let entries;
    try { entries = await readZip(f.bytes); } catch (e) { skipped.push({ name: f.name, why: e.message === "zip-encrypted" ? "zip-encrypted" : "bad-zip" }); continue; }
    const takeout = entries.some(e => TAKEOUT.test(e.name));
    if (takeout) entries = entries.filter(e => TAKEOUT_KEEP.test(e.name));
    for (const e of entries) {
      byPath.set(e.name, e.bytes);
      const d = e.name.split("/").slice(0, -1).join("/");
      if (!byDir.has(d)) byDir.set(d, new Map());
      byDir.get(d).set(base(e.name), e.bytes);
    }
    zipped.push({ name: f.name, entries, keepPart: takeout && entries.length > 0 });
  }
  const inZip = { byPath, byDir };
  const one = async (f, zip = null) => {
    const name = f.name;
    const text = () => td.decode(f.bytes);
    if (/\.enex$/i.test(name) || (/\.xml$/i.test(name) && isEnex(text()))) {
      const t = text();
      if (!isEnex(t)) { skipped.push({ name, why: "unknown" }); return; }
      notes.push(...parseEnex(t, base(name).replace(/\.(enex|xml)$/i, ""), now)); return;
    }
    if (/\.json$/i.test(name)) {
      const j = json(text());
      if (isKeepJson(j)) { const dir = name.split("/").slice(0, -1).join("/"); const n = parseKeepNote(j, zip?.byDir.get(dir) || new Map(), now); if (n) notes.push(n); }
      else if (!zip) skipped.push({ name, why: "unknown" });
      return;
    }
    if (PLAIN.test(name)) {
      // Dentro Takeout, Keep mette anche un .html per nota: si usa solo il .json.
      if (zip && /(^|\/)Keep\/Labels\.txt$/i.test(name)) return;
      if (zip && /\.html?$/i.test(name) && zip.byPath.has(name.replace(/\.html?$/i, ".json"))) return;
      const t = text(); if (!t.trim()) return;
      notes.push(parsePlain({ name, text: t, date: f.date }, zip?.byPath || new Map(), now)); return;
    }
    if (!zip) skipped.push({ name, why: "unknown" });
  };
  for (const z of zipped) {
    const before = notes.length;
    for (const e of z.entries) if (/\.(enex|json|md|markdown|txt|html?)$/i.test(e.name)) await one(e, inZip);
    if (notes.length === before && !z.keepPart) skipped.push({ name: z.name, why: "no-notes" });
  }
  for (const f of files) if (!(/\.zip$/i.test(f.name) || isZip(f.bytes))) await one(f);
  const { added, duplicates } = dedupe(existing, notes);
  const counts = {};
  for (const n of added) counts[n.source] = (counts[n.source] || 0) + 1;
  return { notes: added, duplicates, counts, skipped };
}
