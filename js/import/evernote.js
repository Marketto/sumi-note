// Evernote collegato (P3) tramite l'accesso ufficiale: server MCP di Evernote + OAuth 2.0 con registrazione automatica dell'app
// (nessuna chiave). Evernote non accetta chiamate dirette dalle pagine web: passano dal ponte worker/ (docs/EVERNOTE.md), che inoltra e basta.
// «Importa le novità» prende solo le note cambiate dopo l'ultimo import. Token e data restano solo su questo dispositivo.
import { CONFIG } from "../config.js";
import { APP_VERSION } from "../version.js";
import { pkcePair, randomState, appUrl } from "../sync/pkce.js";
import * as m from "../logic/import/evernote-mcp.js";

const MCP = "https://mcp.evernote.com/mcp", RESOURCE = "https://mcp.evernote.com";
const AUTH = "https://accounts.evernote.com/auth/authorize", REG = "https://accounts.evernote.com/auth/register";
const TOKEN = "https://accounts.evernote.com/auth/token", REVOKE = "https://accounts.evernote.com/auth/revoke";
const KEY = "sumi.evernote";
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const save = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} };
const via = u => `${CONFIG.evernoteProxy}/proxy?url=${encodeURIComponent(u)}`;
const diag = { tools: null, samples: {}, errors: [] };

async function form(url, fields) {
  const r = await fetch(via(url), { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" }, body: new URLSearchParams(fields) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(r.status === 400 || r.status === 401 ? "evernote-auth" : "network"), { detail: j.error || r.status });
  return j;
}
const keepTokens = (s, j) => save({ ...s, access: j.access_token, refresh: j.refresh_token || s.refresh, exp: Date.now() + ((j.expires_in || 3600) - 60) * 1000 });

async function accessToken() {
  const s = load();
  if (s.access && s.exp > Date.now()) return s.access;
  if (!s.refresh) throw new Error("evernote-auth");
  try { keepTokens(s, await form(TOKEN, { grant_type: "refresh_token", refresh_token: s.refresh, client_id: s.clientId, resource: RESOURCE })); }
  catch (e) { if (e.message === "evernote-auth") save({ clientId: s.clientId, last: s.last }); throw e; }
  return load().access;
}

/** Sessione MCP: initialize, poi chiamate agli strumenti. */
function session() {
  let id = 0, sid = null, tools = new Map();
  async function post(body, retry = true) {
    const headers = { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream", "Mcp-Protocol-Version": m.PROTOCOL };
    if (sid) headers["Mcp-Session-Id"] = sid;
    const r = await fetch(via(MCP), { method: "POST", headers, body });
    if (r.status === 401 && retry) { const s = load(); save({ ...s, exp: 0 }); return post(body, false); }
    if (r.status === 429) throw Object.assign(new Error("evernote-rate"), { rateLimit: Number(r.headers.get("Retry-After")) || 900 });
    if (r.status === 401) throw new Error("evernote-auth");
    if (r.status === 402 || r.status === 403) throw new Error("evernote-plan");
    if (!r.ok && r.status !== 202) throw Object.assign(new Error("network"), { detail: r.status });
    sid = r.headers.get("Mcp-Session-Id") || sid;
    return { text: await r.text(), type: r.headers.get("Content-Type") || "" };
  }
  async function call(method, params) {
    const my = ++id, { text, type } = await post(m.rpc(my, method, params));
    const msg = m.readMessages(text, type).find(x => x.id === my);
    if (!msg) throw new Error("evernote-proto");
    if (msg.error) throw Object.assign(new Error(msg.error.code === -32001 ? "evernote-plan" : "evernote-tool"), { detail: msg.error.message });
    return msg.result;
  }
  return {
    async open() {
      await call("initialize", { protocolVersion: m.PROTOCOL, capabilities: {}, clientInfo: { name: "Sumi Note", version: APP_VERSION } });
      await post(m.notify("notifications/initialized"));
      const list = await call("tools/list", {});
      tools = new Map((list.tools || []).map(t => [t.name, t]));
      diag.tools = (list.tools || []).map(t => ({ name: t.name, input: t.inputSchema?.properties ? Object.fromEntries(Object.entries(t.inputSchema.properties).map(([k, v]) => [k, v.type || "?"])) : null, required: t.inputSchema?.required || [] }));
    },
    has: name => tools.has(name),
    schema: name => tools.get(name),
    async tool(name, args) {
      const res = await call("tools/call", { name, arguments: args });
      if (!diag.samples[name]) try { diag.samples[name] = m.shape(m.toolValue(res)); } catch { diag.samples[name] = "errore"; }
      return res;
    },
  };
}

const ymd = ms => new Date(ms).toISOString().slice(0, 10).replace(/-/g, "");

export const evernote = {
  available: () => !!CONFIG.evernoteProxy,
  connected: () => { const s = load(); return !!(s.refresh || (s.access && s.exp > Date.now())); },
  lastImport: () => load().last || 0,
  /** Registra l'app presso Evernote (una volta per dispositivo) e apre la pagina di accesso di Evernote. */
  async connect() {
    let s = load();
    if (!s.clientId) {
      const r = await fetch(via(REG), { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({
        client_name: "Sumi Note", client_uri: "https://github.com/Marketto/sumi-note", redirect_uris: [appUrl()],
        grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none", scope: "read" }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.client_id) throw new Error("evernote-register");
      s = { ...s, clientId: j.client_id }; save(s);
    }
    const { verifier, challenge } = await pkcePair(), state = randomState();
    sessionStorage.setItem("sumi.oauth", JSON.stringify({ provider: "evernote", verifier, state }));
    save({ ...s, pending: Date.now() });
    location.assign(AUTH + "?" + new URLSearchParams({ response_type: "code", client_id: s.clientId, redirect_uri: appUrl(), code_challenge: challenge, code_challenge_method: "S256", scope: "read", state, resource: RESOURCE }));
  },
  /** Al ritorno da Evernote (?code&state): true se collegato, false se negato o non riuscito, null se il ritorno non è di Evernote.
   *  "blocked" se si torna nell'app senza risposta (Evernote ferma il collegamento dei piani gratuiti con «MCP è a pagamento»). */
  async finish() {
    let pending = null;
    try { pending = JSON.parse(sessionStorage.getItem("sumi.oauth")); } catch {}
    const p = new URLSearchParams(location.search), started = load().pending || 0;
    if (!p.has("state") || (pending && pending.provider !== "evernote")) {
      if (!started || Date.now() - started < 3000) return null;
      const s = load(); delete s.pending; save({ ...s, blocked: true });
      if (pending?.provider === "evernote") sessionStorage.removeItem("sumi.oauth");
      return Date.now() - started < 3_600_000 ? "blocked" : null;
    }
    if (pending?.provider !== "evernote") return null;
    sessionStorage.removeItem("sumi.oauth");
    history.replaceState(null, "", location.pathname + location.hash);
    const s = load(); delete s.pending; save(s);
    if (p.get("state") !== pending.state || !p.has("code")) return false;
    try { keepTokens({ ...s, blocked: false }, await form(TOKEN, { grant_type: "authorization_code", code: p.get("code"), redirect_uri: appUrl(), client_id: s.clientId, code_verifier: pending.verifier, resource: RESOURCE })); return true; }
    catch (e) { diag.errors.push(`token: ${e.detail || e.message}`); return false; }
  },
  /** true se un tentativo precedente si è fermato al piano di Evernote: allora la guida parte dal file .enex. */
  planBlocked: () => !!load().blocked,
  markBlocked() { const s = load(); save({ clientId: s.clientId, last: s.last, blocked: true }); },
  async disconnect() {
    const s = load();
    if (s.refresh) form(REVOKE, { token: s.refresh, token_type_hint: "refresh_token", client_id: s.clientId }).catch(() => {});
    save({ clientId: s.clientId, last: s.last, blocked: s.blocked });
  },
  /** Scarica le note nuove o cambiate. onProgress(fatte, totali). { notes, upTo, pause, total }. */
  async fetchNew(onProgress = () => {}) {
    const last = load().last || 0, ses = session();
    await ses.open();
    if (!ses.has("search_notes") || !ses.has("get_note")) throw new Error("evernote-proto");
    const names = { notebooks: new Map(), tags: new Map() };
    try { if (ses.has("search_notebooks")) names.notebooks = m.readNames(m.toolValue(await ses.tool("search_notebooks", {}))); } catch {}
    try { if (ses.has("search_tags")) names.tags = m.readNames(m.toolValue(await ses.tool("search_tags", {}))); } catch {}
    // Elenco delle note (a pagine), dalla più vecchia alla più nuova se si può; con l'ultimo import solo quelle cambiate dopo.
    const query = last ? `updated:${ymd(last - 86_400_000)}` : "";
    const found = new Map(); let offset = 0, cursor = null;
    for (let page = 0; page < 200; page++) {
      const args = m.argsFor(ses.schema("search_notes"), { query, limit: 100, offset: cursor ? null : offset, cursor });
      const res = m.readSearch(m.toolValue(await ses.tool("search_notes", args)));
      const before = found.size;
      for (const it of res.items) found.set(it.id, it);
      onProgress(0, found.size);
      if (!res.items.length || found.size === before) break;
      if (res.cursor) cursor = res.cursor; else if ("offset" in args || "start" in args || "skip" in args) offset += res.items.length; else break;
    }
    const todo = [...found.values()].filter(x => !last || !Number.isFinite(x.updated) || x.updated > last).sort((a, b) => (a.updated || 0) - (b.updated || 0));
    const notes = []; let upTo = last, pause = 0;
    const getArgs = id => { const s = ses.schema("get_note"); return { ...m.argsFor(s, { id }), ...m.argsFor(s, { content: true }) }; };
    for (const it of todo) {
      onProgress(notes.length, todo.length);
      try {
        const v = m.toolValue(await ses.tool("get_note", getArgs(it.id)));
        const files = [];
        if (ses.has("get_attachment")) for (const a of m.readAttachments(v?.note || v)) {
          try {
            const sch = ses.schema("get_attachment"), props = sch?.inputSchema?.properties || {};
            const args = m.argsFor(sch, { attachment: a.id || a.hash });
            for (const k of ["note_id", "noteId", "note_guid", "noteGuid"]) if (k in props) args[k] = it.id;
            const got = m.readAttachmentBytes(await ses.tool("get_attachment", args));
            if (got) files.push({ bytes: got.bytes, mime: a.mime || got.mime, name: a.name });
          } catch (e) { if (e.message === "evernote-rate") throw e; }
        }
        const n = m.noteFromMcp(v, names, files);
        notes.push(n); upTo = Math.max(upTo, Number.isFinite(it.updated) ? it.updated : n.updated);
      } catch (e) {
        if (e.message === "evernote-rate") { pause = e.rateLimit; break; }
        if (e.message === "evernote-auth" || e.message === "evernote-plan") throw e;
        diag.errors.push(`get_note: ${e.detail || e.message}`);
      }
    }
    onProgress(notes.length, todo.length);
    return { notes, upTo, pause, total: todo.length };
  },
  markDone(upTo) { const s = load(); save({ ...s, last: Math.max(s.last || 0, upTo || 0) }); },
  /** Dettagli tecnici senza contenuti delle note (nomi e tipi dei campi), da mandare allo sviluppatore se qualcosa non va. */
  diagnostics: () => JSON.stringify({ app: APP_VERSION, when: new Date().toISOString(), ...diag }, null, 1),
};
