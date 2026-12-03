// API di Evernote (NoteStore) sopra Thrift: costruisce le chiamate e legge le risposte. Logica pura, testata.
// Numeri dei campi dalla definizione ufficiale dell'API (Types.thrift, NoteStore.thrift).
import { T, encodeCall, decodeReply, str } from "./thrift.js";
import { noteFromEnml } from "./evernote.js";

export const SORT_UPDATED = 2;
const RATE_LIMIT = 19; // EDAMErrorCode.RATE_LIMIT_REACHED

export const listNotebooks = token => encodeCall("listNotebooks", { 1: [T.STRING, token] });
export const listTags = token => encodeCall("listTags", { 1: [T.STRING, token] });
/** Metadati delle note in ordine di modifica crescente (per riprendere da dove ci si è fermati). */
export const findNotesMetadata = (token, offset, max = 250) => encodeCall("findNotesMetadata", {
  1: [T.STRING, token],
  2: [T.STRUCT, { 1: [T.I32, SORT_UPDATED], 2: [T.BOOL, true] }],
  3: [T.I32, offset], 4: [T.I32, max],
  5: [T.STRUCT, { 2: [T.BOOL, true], 6: [T.BOOL, true], 7: [T.BOOL, true], 11: [T.BOOL, true], 12: [T.BOOL, true] }],
});
export const getNote = (token, guid) => encodeCall("getNote", { 1: [T.STRING, token], 2: [T.STRING, guid], 3: [T.BOOL, true], 4: [T.BOOL, true], 5: [T.BOOL, false], 6: [T.BOOL, false] });

/** Errore di Evernote dalla struct del risultato: { code, rateLimit (secondi) } oppure null. */
function edamError(res) {
  for (const id of [1, 2, 3]) {
    const e = res[id];
    if (e && typeof e === "object") {
      const code = typeof e[1] === "number" ? e[1] : 0;
      return Object.assign(new Error(code === RATE_LIMIT ? "evernote-rate" : id === 3 ? "evernote-notfound" : code === 9 || code === 8 ? "evernote-auth" : "evernote"), { code, rateLimit: e[3] || 0 });
    }
  }
  return null;
}
function value(bytes) {
  const { result } = decodeReply(bytes);
  const err = edamError(result);
  if (err) throw err;
  return result[0];
}

export const readNotebooks = bytes => new Map((value(bytes) || []).map(n => [str(n[1]), str(n[2])]));
export const readTags = bytes => new Map((value(bytes) || []).map(t => [str(t[1]), str(t[2])]));
/** { total, notes: [{ guid, title, created, updated, notebookGuid, tagGuids }] } */
export function readMetadata(bytes) {
  const v = value(bytes) || {};
  return { total: v[2] || 0, notes: (v[3] || []).map(m => ({ guid: str(m[1]), title: str(m[2]), created: m[6], updated: m[7], notebookGuid: str(m[11]), tagGuids: (m[12] || []).map(str) })) };
}
/** Nota completa → nota di Sumi. names: { notebooks: Map, tags: Map }. */
export function readNote(bytes, names, now = Date.now()) {
  const n = value(bytes);
  const tags = (n[15] || []).map(str).concat((n[12] || []).map(g => names.tags.get(str(g))).filter(Boolean));
  return noteFromEnml({
    title: str(n[2]), enml: str(n[3]), created: n[6], updated: n[7], tags: [...new Set(tags)],
    notebook: names.notebooks.get(str(n[11])) || "",
    resources: (n[13] || []).map(r => ({ bytes: r[3]?.[3], mime: str(r[4]), name: str(r[11]?.[10]) })),
  }, now);
}

/** Quali note scaricare: modificate dopo l'ultimo import (P3), in ordine di modifica. */
export const newerThan = (metas, since = 0) => metas.filter(m => m.updated > since).sort((a, b) => a.updated - b.updated);
