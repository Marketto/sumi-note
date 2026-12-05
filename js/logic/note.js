// Modello della nota e doppioni (R-NOTE-01, R-IMP-03). Logica pura.
// Nota: { id, title, body (Markdown, o HTML se format = "html"), format, trashed (ms, 0 = no), notebook, tags[], pinned, archived, color, bg (allegato usato come sfondo), created, updated (ms), attachments[], source }
// Allegato: { name, mime, bytes (Uint8Array) }. Nel testo: ![nome](att:nome) per le immagini, [📎 nome](att:nome) per il resto.

export function makeNote(f = {}, now = Date.now()) {
  const created = Number.isFinite(f.created) ? f.created : now;
  return {
    id: f.id || `${(f.source || "n").slice(0, 2)}${created.toString(36)}${Math.random().toString(36).slice(2, 7)}`,
    title: String(f.title ?? "").trim(),
    body: String(f.body ?? "").replace(/\r\n?/g, "\n").trim(),
    notebook: String(f.notebook ?? "").trim(),
    tags: [...new Set((f.tags || []).map(t => String(t).trim()).filter(Boolean))],
    pinned: !!f.pinned, archived: !!f.archived,
    color: f.color || "",
    bg: f.bg || "",
    format: f.format === "html" ? "html" : "",
    trashed: Number.isFinite(f.trashed) && f.trashed > 0 ? f.trashed : 0,
    link: f.link || "", sharedWith: Array.isArray(f.sharedWith) ? f.sharedWith : [],
    created, updated: Number.isFinite(f.updated) ? f.updated : created,
    attachments: f.attachments || [],
    source: f.source || "",
  };
}

/** Titolo dal testo quando manca: prima riga senza segni Markdown, al massimo 80 caratteri. */
export function titleFrom(body, fallback = "") {
  const line = String(body).split("\n").map(l => l.replace(/^[#>\-*\s]+|\[[ x]\]\s*/g, "").trim()).find(Boolean) || fallback;
  return line.length > 80 ? line.slice(0, 79) + "…" : line;
}

const norm = s => String(s).toLowerCase().replace(/\s+/g, " ").trim();
export const noteKey = n => `${norm(n.title)}\n${norm(n.body)}`;

/** Separa le note nuove dai doppioni (stesso titolo e testo, anche dentro lo stesso import). */
export function dedupe(existing, incoming) {
  const seen = new Set(existing.map(noteKey)), added = [], duplicates = [];
  for (const n of incoming) { const k = noteKey(n); (seen.has(k) ? duplicates : added).push(n); seen.add(k); }
  return { added, duplicates };
}

/** Nome di allegato unico nella nota (foto.png, foto-2.png…). */
export function uniqueName(name, taken) {
  const clean = String(name || "allegato").replace(/[\\/:*?"<>|]+/g, "_");
  if (!taken.has(clean)) { taken.add(clean); return clean; }
  const m = clean.match(/^(.*?)(\.[^.]*)?$/);
  for (let i = 2; ; i++) { const c = `${m[1]}-${i}${m[2] || ""}`; if (!taken.has(c)) { taken.add(c); return c; } }
}

export const attLink = a => (/^image\//.test(a.mime) ? `![${a.name}](att:${encodeURI(a.name)})` : `[📎 ${a.name}](att:${encodeURI(a.name)})`);

const EXT = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", heic: "image/heic", svg: "image/svg+xml",
  pdf: "application/pdf", m4a: "audio/mp4", mp3: "audio/mpeg", wav: "audio/wav", mp4: "video/mp4", txt: "text/plain" };
export const mimeOf = name => EXT[String(name).split(".").pop().toLowerCase()] || "application/octet-stream";

/** Nota modificata dall'utente: stesso id e stessi dati, con i campi cambiati (titolo, testo, allegati, colore, sfondo,
 *  taccuino, etichette, fissata, archiviata) e data aggiornata. null se è diventata vuota; la stessa nota se non è cambiato niente. */
export function editNote(n, f, now = Date.now()) {
  const t = String(f.title ?? "").trim(), b = String(f.body ?? "").replace(/\r\n?/g, "\n").trim();
  const next = {
    title: t, body: b,
    attachments: f.attachments || n.attachments || [],
    color: f.color ?? n.color ?? "", bg: f.bg ?? n.bg ?? "",
    notebook: f.notebook ?? n.notebook ?? "", tags: f.tags ?? n.tags ?? [],
    pinned: f.pinned ?? !!n.pinned, archived: f.archived ?? !!n.archived,
    format: (f.format ?? n.format) === "html" ? "html" : "",
  };
  if (!t && !b && !next.bg) return null;
  const same = (a, c) => JSON.stringify(a) === JSON.stringify(c);
  const sameAtts = next.attachments.length === (n.attachments || []).length && next.attachments.every((a, i) => a.name === n.attachments[i].name);
  if (t === n.title && b === n.body && sameAtts && next.color === (n.color || "") && next.bg === (n.bg || "") && next.notebook === (n.notebook || "")
    && same(next.tags, n.tags || []) && next.pinned === !!n.pinned && next.archived === !!n.archived && next.format === (n.format || "")) return n;
  return { ...n, ...next, updated: now };
}
