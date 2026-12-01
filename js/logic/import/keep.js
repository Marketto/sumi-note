// Google Keep: archivio di Google Takeout (Takeout/Keep/*.json + allegati) o singoli .json.
// Titolo, testo o lista con spunte, etichette, colore, fissata, archiviata, date, allegati. Le note nel cestino si saltano. Logica pura.
import { makeNote, uniqueName, attLink, mimeOf, titleFrom } from "../note.js";

const base = p => String(p).split("/").pop();
const usec = v => (v ? Math.round(Number(v) / 1000) : NaN);

export const isKeepJson = o => !!o && typeof o === "object" && ("textContent" in o || "listContent" in o) && ("userEditedTimestampUsec" in o || "createdTimestampUsec" in o || "isTrashed" in o);

/** j: oggetto JSON di una nota; files: Map nome-file → bytes (stessa cartella del JSON). Restituisce null per le note nel cestino. */
export function parseKeepNote(j, files = new Map(), now = Date.now()) {
  if (!isKeepJson(j) || j.isTrashed) return null;
  let body = Array.isArray(j.listContent)
    ? j.listContent.map(i => `- [${i.isChecked ? "x" : " "}] ${String(i.text ?? "").trim()}`).join("\n")
    : String(j.textContent ?? "");
  const taken = new Set(), attachments = [];
  for (const a of j.attachments || []) {
    const name = base(a.filePath), bytes = files.get(name) ?? files.get(name.replace(/\.jpeg$/i, ".jpg"));
    if (bytes) attachments.push({ name: uniqueName(name, taken), mime: a.mimetype || mimeOf(name), bytes });
  }
  if (attachments.length) body += (body ? "\n\n" : "") + attachments.map(attLink).join("\n");
  for (const a of j.annotations || []) if (a.url) body += `\n\n[${a.title || a.url}](${a.url})`;
  const color = j.color && j.color !== "DEFAULT" ? j.color.toLowerCase() : "";
  return makeNote({
    title: String(j.title ?? "").trim() || titleFrom(body, "Nota"), body, notebook: "Google Keep",
    tags: (j.labels || []).map(l => l.name), color, pinned: j.isPinned, archived: j.isArchived,
    created: usec(j.createdTimestampUsec ?? j.userEditedTimestampUsec), updated: usec(j.userEditedTimestampUsec),
    attachments, source: "keep",
  }, now);
}
