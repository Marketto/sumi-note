// Evernote tramite l'accesso ufficiale (server MCP, https://mcp.evernote.com/mcp). Logica pura e testata:
// messaggi JSON-RPC, lettura delle risposte (JSON o flusso SSE), argomenti adattati allo schema degli strumenti,
// conversione delle note in note di Sumi. Gli schemi esatti degli strumenti si leggono da tools/list a ogni collegamento.
import { noteFromEnml } from "./evernote.js";
import { makeNote, titleFrom } from "../note.js";

export const PROTOCOL = "2025-06-18";
export const rpc = (id, method, params) => JSON.stringify({ jsonrpc: "2.0", id, method, ...(params ? { params } : {}) });
export const notify = method => JSON.stringify({ jsonrpc: "2.0", method });

/** Messaggi JSON-RPC da una risposta: JSON semplice o flusso «text/event-stream». */
export function readMessages(text, contentType = "") {
  const t = String(text).trim();
  if (!t) return [];
  if (/event-stream/.test(contentType) || /^(event|data|id):/m.test(t) && !t.startsWith("{")) {
    const out = [];
    for (const block of t.split(/\r?\n\r?\n/)) {
      const data = block.split(/\r?\n/).filter(l => l.startsWith("data:")).map(l => l.slice(5).replace(/^ /, "")).join("\n");
      if (data) try { out.push(JSON.parse(data)); } catch {}
    }
    return out;
  }
  const j = JSON.parse(t);
  return Array.isArray(j) ? j : [j];
}

/** Risultato di uno strumento come oggetto: structuredContent, oppure JSON dentro il testo, oppure il testo. Errore se isError. */
export function toolValue(result) {
  if (!result) return null;
  if (result.isError) throw Object.assign(new Error("evernote-tool"), { detail: (result.content || []).map(c => c.text).join(" ").slice(0, 300) });
  if (result.structuredContent) return result.structuredContent;
  const texts = (result.content || []).filter(c => c.type === "text").map(c => c.text);
  for (const s of texts) { try { return JSON.parse(s); } catch {} }
  const blobs = (result.content || []).filter(c => c.type !== "text");
  return texts.length ? { text: texts.join("\n"), blobs } : { blobs };
}

/** Primo array di oggetti trovato (anche annidato) con una delle chiavi preferite. */
export function findArray(o, prefer = ["notes", "results", "items", "notebooks", "tags", "data"]) {
  if (Array.isArray(o)) return o;
  if (!o || typeof o !== "object") return [];
  for (const k of prefer) if (Array.isArray(o[k])) return o[k];
  for (const v of Object.values(o)) { const a = findArray(v, prefer); if (a.length) return a; }
  return [];
}
export const pick = (o, names) => { if (!o) return undefined; for (const n of names) if (o[n] != null && o[n] !== "") return o[n]; return undefined; };
const ID = ["guid", "id", "noteGuid", "note_id", "noteId", "uuid"];
const TIME = v => (typeof v === "number" ? (v < 1e12 ? v * 1000 : v) : Number.isFinite(Date.parse(v)) ? Date.parse(v) : NaN);

/** Argomenti per uno strumento a partire dal suo inputSchema: usa i nomi che lo schema accetta davvero. */
export function argsFor(schema, wanted) {
  const props = schema?.inputSchema?.properties || schema?.properties || {};
  const out = {};
  const alias = {
    query: ["query", "q", "search", "searchQuery", "words", "grammar"],
    limit: ["limit", "max_results", "maxResults", "max_notes", "maxNotes", "page_size", "pageSize", "count"],
    offset: ["offset", "start", "skip"],
    cursor: ["cursor", "page_token", "pageToken", "next_cursor"],
    id: ["note_id", "noteId", "guid", "id", "note_guid", "noteGuid"],
    attachment: ["attachment_id", "attachmentId", "resource_id", "resourceId", "guid", "id", "hash"],
    content: ["include_content", "includeContent", "with_content", "withContent"],
    format: ["format", "content_format", "contentFormat"],
  };
  for (const [k, v] of Object.entries(wanted)) {
    if (v == null) continue;
    const name = (alias[k] || [k]).find(n => n in props);
    if (name) out[name] = props[name]?.type === "string" && typeof v !== "string" ? String(v) : v;
  }
  return out;
}

/** Dalla lista dei risultati di ricerca: [{ id, title, updated }] e il cursore della pagina successiva. */
export function readSearch(v) {
  const items = findArray(v, ["notes", "results", "items", "matches"]).map(m => ({
    id: String(pick(m, ID) ?? ""), title: String(pick(m, ["title", "name"]) ?? ""),
    updated: TIME(pick(m, ["updated", "updatedAt", "updated_at", "modified", "lastModified", "updateTime"])),
  })).filter(m => m.id);
  return { items, cursor: pick(v, ["nextCursor", "next_cursor", "cursor", "nextPageToken", "next_page_token"]) || null, total: pick(v, ["total", "totalNotes", "total_count", "count"]) };
}

/** Taccuini o etichette: Map id → nome. */
export const readNames = v => new Map(findArray(v, ["notebooks", "tags", "results", "items"]).map(x => [String(pick(x, ["guid", "id"]) ?? ""), String(pick(x, ["name", "title"]) ?? "")]).filter(([k]) => k));

/** Allegati citati da una nota: [{ id, name, mime, hash }]. */
export const readAttachments = n => findArray(pick(n, ["attachments", "resources", "files"]) || []).map(a => ({
  id: String(pick(a, ["id", "guid", "attachment_id", "attachmentId", "resource_id"]) ?? ""),
  name: String(pick(a, ["filename", "fileName", "file_name", "name", "title"]) ?? ""),
  mime: String(pick(a, ["mime", "mimeType", "mime_type", "contentType", "type"]) ?? ""),
  hash: String(pick(a, ["hash", "bodyHash", "md5"]) ?? ""),
})).filter(a => a.id || a.hash);

/** Byte di un allegato dalla risposta di get_attachment: risorsa MCP (blob base64), dati base64 o testo. */
export function readAttachmentBytes(result) {
  const b64 = s => Uint8Array.from(atob(String(s).replace(/\s+/g, "")), c => c.charCodeAt(0));
  for (const c of result?.content || []) {
    if (c.type === "resource" && c.resource?.blob) return { bytes: b64(c.resource.blob), mime: c.resource.mimeType || "" };
    if ((c.type === "image" || c.type === "audio") && c.data) return { bytes: b64(c.data), mime: c.mimeType || "" };
  }
  const v = (() => { try { return toolValue(result); } catch { return null; } })();
  const data = pick(v, ["data", "base64", "content", "body", "blob"]);
  if (typeof data === "string" && /^[A-Za-z0-9+/=\s]+$/.test(data.slice(0, 200))) return { bytes: b64(data), mime: String(pick(v, ["mime", "mimeType", "contentType"]) ?? "") };
  return null;
}

/** Nota di Sumi dalla risposta di get_note. names: { notebooks: Map, tags: Map }; files: [{ bytes, mime, name }]. */
export function noteFromMcp(v, names = { notebooks: new Map(), tags: new Map() }, files = [], now = Date.now()) {
  const n = v?.note && typeof v.note === "object" ? v.note : v;
  const title = String(pick(n, ["title", "name"]) ?? "");
  const content = String(pick(n, ["content", "enml", "body", "markdown", "text"]) ?? "");
  const nb = pick(n, ["notebook", "notebookName", "notebook_name"]);
  const nbId = pick(n, ["notebookGuid", "notebook_id", "notebookId"]);
  const notebook = typeof nb === "string" ? nb : nb && typeof nb === "object" ? String(pick(nb, ["name", "title"]) ?? "") : names.notebooks.get(String(nbId)) || "";
  const tags = [].concat(pick(n, ["tags", "tagNames", "tag_names"]) || []).map(t => (typeof t === "string" ? names.tags.get(t) || t : String(pick(t, ["name", "title"]) ?? ""))).filter(Boolean);
  const created = TIME(pick(n, ["created", "createdAt", "created_at", "createTime"])), updated = TIME(pick(n, ["updated", "updatedAt", "updated_at", "updateTime", "modified"]));
  if (/<en-note|<\/?(div|p|br|ul|ol|li|en-media)\b/i.test(content)) return noteFromEnml({ title, enml: content, created, updated, tags, notebook, resources: files }, now);
  const body = content.replace(/\r\n?/g, "\n").trim();
  return makeNote({ title: title || titleFrom(body, "Nota"), body, notebook, tags, created, updated, source: "evernote",
    attachments: files.map(f => ({ name: f.name || "allegato", mime: f.mime, bytes: f.bytes })) }, now);
}

/** Forma di un valore senza i contenuti (per la diagnostica da mandare allo sviluppatore: niente testo delle note). */
export function shape(v, depth = 0) {
  if (depth > 4) return "…";
  if (Array.isArray(v)) return v.length ? [shape(v[0], depth + 1), `×${v.length}`] : [];
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).slice(0, 30).map(([k, x]) => [k, shape(x, depth + 1)]));
  return typeof v;
}
