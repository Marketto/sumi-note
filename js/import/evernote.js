// Evernote collegato (P3): accesso tramite il ponte worker/ (docs/EVERNOTE.md), poi «Importa le novità» prende solo
// le note cambiate dopo l'ultimo import. Token e data dell'ultimo import restano solo su questo dispositivo.
import { CONFIG } from "../config.js";
import * as api from "../logic/import/evernote-api.js";
import { appUrl } from "../sync/pkce.js";

const KEY = "sumi.evernote";
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };
const save = v => { try { v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY); } catch {} };

export const evernote = {
  available: () => !!CONFIG.evernoteProxy,
  connected: () => { const s = load(); return !!s?.token && (!s.expires || s.expires > Date.now()); },
  lastImport: () => load()?.last || 0,
  connect() { location.assign(`${CONFIG.evernoteProxy}/evernote/start?` + new URLSearchParams({ return: appUrl() })); },
  disconnect() { save(null); },
  /** Al ritorno dal ponte: #evernote=… (token) oppure #evernote-error=…; pulisce l'indirizzo. true / false / null (niente). */
  finish() {
    const h = location.hash.slice(1), p = new URLSearchParams(h);
    if (!p.has("evernote") && !p.has("evernote-error")) return null;
    history.replaceState(null, "", location.pathname + location.search);
    if (!p.has("evernote")) return false;
    try {
      const j = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(p.get("evernote").replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0))));
      if (!j.token || !/^https:\/\/[\w.-]+\.evernote\.com\/shard\/[\w-]+\/notestore$/.test(j.noteStoreUrl)) return false;
      save({ token: j.token, noteStoreUrl: j.noteStoreUrl, expires: j.expires || 0, last: load()?.last || 0 });
      return true;
    } catch { return false; }
  },
  /** Scarica le note nuove o cambiate. onProgress(fatte, totali). Restituisce { notes, upTo, pause } (pause: secondi se Evernote chiede una pausa). */
  async fetchNew(onProgress = () => {}) {
    const s = load(); if (!s?.token) throw new Error("evernote-auth");
    const call = async body => {
      const r = await fetch(`${CONFIG.evernoteProxy}/evernote/edam`, { method: "POST", headers: { "Content-Type": "application/x-thrift", "X-Edam-Url": s.noteStoreUrl }, body });
      if (!r.ok && r.status !== 200) throw new Error(r.status === 503 ? "evernote-off" : "network");
      return new Uint8Array(await r.arrayBuffer());
    };
    const names = { notebooks: api.readNotebooks(await call(api.listNotebooks(s.token))), tags: api.readTags(await call(api.listTags(s.token))) };
    const metas = [];
    for (let offset = 0; ; ) {
      const page = api.readMetadata(await call(api.findNotesMetadata(s.token, offset)));
      metas.push(...page.notes); offset += page.notes.length;
      if (!page.notes.length || offset >= page.total) break;
    }
    const todo = api.newerThan(metas, s.last), notes = [];
    let upTo = s.last, pause = 0;
    for (const m of todo) {
      onProgress(notes.length, todo.length);
      try { notes.push(api.readNote(await call(api.getNote(s.token, m.guid)), names)); upTo = m.updated; }
      catch (e) { if (e.message === "evernote-rate") { pause = e.rateLimit || 900; break; } if (e.message !== "evernote-notfound") throw e; }
    }
    onProgress(notes.length, todo.length);
    return { notes, upTo, pause, total: todo.length };
  },
  /** Dopo l'anteprima: segna fin dove si è arrivati (le note scartate nell'anteprima non tornano). */
  markDone(upTo) { const s = load(); if (s) save({ ...s, last: Math.max(s.last || 0, upTo || 0) }); },
};
