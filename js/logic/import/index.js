// Importazione (R-IMP-01…03): riconosce il formato di ogni file e restituisce le note, senza doppioni.
//   .enex → Evernote · .zip di Google Takeout o .json → Google Keep · .md/.txt/.html (anche in .zip) → Note di Apple e file semplici
// Logica pura: riceve [{ name, bytes, date? }], restituisce { notes, duplicates, counts, skipped }.
import { isEnex, parseEnex } from "./evernote.js";
import { isKeepJson, parseKeepNote } from "./keep.js";
import { PLAIN, parsePlain } from "./plain.js";
import { isZip, readZip } from "./zip.js";
import { dedupe } from "../note.js";

const td = new TextDecoder();
const base = p => p.split("/").pop();
const json = t => { try { return JSON.parse(t); } catch { return null; } };

/** Analizza i file e restituisce le note trovate, divise per provenienza. */
export async function importFiles(files, existing = [], now = Date.now()) {
  const notes = [], skipped = [];
  const one = async (f, inZip = null) => {
    const name = f.name;
    if (/\.zip$/i.test(name) || isZip(f.bytes)) {
      let entries;
      try { entries = await readZip(f.bytes); } catch (e) { skipped.push({ name, why: e.message === "zip-encrypted" ? "zip-encrypted" : "bad-zip" }); return; }
      const byPath = new Map(entries.map(e => [e.name, e.bytes]));
      // Allegati di Keep: stessi nomi nella cartella del JSON.
      const byDir = new Map();
      for (const e of entries) { const d = e.name.split("/").slice(0, -1).join("/"); if (!byDir.has(d)) byDir.set(d, new Map()); byDir.get(d).set(base(e.name), e.bytes); }
      let used = 0;
      for (const e of entries) {
        if (/\.(enex|json|md|markdown|txt|html?)$/i.test(e.name)) {
          const before = notes.length;
          await one({ ...e }, { byPath, byDir });
          if (notes.length > before) used++;
        }
      }
      if (!used) skipped.push({ name, why: "no-notes" });
      return;
    }
    const text = () => td.decode(f.bytes);
    if (/\.enex$/i.test(name) || (/\.xml$/i.test(name) && isEnex(text()))) {
      const t = text();
      if (!isEnex(t)) { skipped.push({ name, why: "unknown" }); return; }
      notes.push(...parseEnex(t, base(name).replace(/\.(enex|xml)$/i, ""), now)); return;
    }
    if (/\.json$/i.test(name)) {
      const j = json(text());
      if (isKeepJson(j)) { const dir = name.split("/").slice(0, -1).join("/"); const n = parseKeepNote(j, inZip?.byDir.get(dir) || new Map(), now); if (n) notes.push(n); }
      else if (!inZip) skipped.push({ name, why: "unknown" });
      return;
    }
    if (PLAIN.test(name)) {
      // Dentro Takeout, Keep mette anche un .html per nota: si usa solo il .json.
      if (inZip && /(^|\/)Keep\/Labels\.txt$/i.test(name)) return;
      if (inZip && /\.html?$/i.test(name) && inZip.byPath.has(name.replace(/\.html?$/i, ".json"))) return;
      const t = text(); if (!t.trim()) return;
      notes.push(parsePlain({ name, text: t, date: f.date }, inZip?.byPath || new Map(), now)); return;
    }
    if (!inZip) skipped.push({ name, why: "unknown" });
  };
  for (const f of files) await one(f);
  const { added, duplicates } = dedupe(existing, notes);
  const counts = {};
  for (const n of added) counts[n.source] = (counts[n.source] || 0) + 1;
  return { notes: added, duplicates, counts, skipped };
}
