// Dropbox (cartella dell'app «Applicazioni/Sumi Note»): collegamento OAuth PKCE con token di rinnovo, elenco, lettura,
// scrittura e cancellazione dei file. Stessa interfaccia di gdrive.js: { id, name, ready, connected, connect, finish, disconnect, list, read, write, remove, readBytes, writeBytes }.
import { CONFIG } from "../config.js";
import { pkcePair, randomState, saved, appUrl } from "./pkce.js";

const KEY = "dropbox", API = "https://api.dropboxapi.com/2", CONTENT = "https://content.dropboxapi.com/2";
// L'intestazione Dropbox-API-Arg accetta solo ASCII: i caratteri accentati vanno come \uXXXX.
const arg = o => JSON.stringify(o).replace(/[\u007f-￿]/g, c => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));

async function token() {
  const t = saved.get(KEY);
  if (!t) throw new Error("not-connected");
  if (t.exp > Date.now() + 60_000) return t.access;
  const r = await fetch("https://api.dropboxapi.com/oauth2/token", { method: "POST", body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: t.refresh, client_id: CONFIG.dropboxKey }) });
  if (!r.ok) { if (r.status === 400 || r.status === 401) saved.set(KEY, null); throw new Error(r.status === 400 || r.status === 401 ? "not-connected" : "network"); }
  const j = await r.json();
  saved.set(KEY, { ...t, access: j.access_token, exp: Date.now() + j.expires_in * 1000 });
  return j.access_token;
}

async function call(url, { headers = {}, body, json = true } = {}) {
  const r = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${await token()}`, ...headers }, body });
  if (r.status === 401) { saved.set(KEY, null); throw new Error("not-connected"); }
  if (r.status === 409) { const e = await r.json().catch(() => ({})); const err = new Error(e.error_summary?.startsWith("path/not_found") ? "not-found" : "conflict"); throw err; }
  if (r.status === 429) throw new Error("busy");
  if (!r.ok) throw new Error("network");
  return json ? r.json() : r;
}
const rpc = (path, o) => call(`${API}/${path}`, { headers: { "Content-Type": "application/json" }, body: JSON.stringify(o) });

export const dropbox = {
  id: KEY, name: "Dropbox",
  ready: () => !!CONFIG.dropboxKey,
  connected: () => !!saved.get(KEY),
  async connect() {
    const { verifier, challenge } = await pkcePair(), state = randomState();
    sessionStorage.setItem("sumi.oauth", JSON.stringify({ provider: KEY, verifier, state }));
    location.assign("https://www.dropbox.com/oauth2/authorize?" + new URLSearchParams({ client_id: CONFIG.dropboxKey, response_type: "code", code_challenge: challenge, code_challenge_method: "S256", redirect_uri: appUrl(), token_access_type: "offline", state }));
  },
  /** Al ritorno da Dropbox (?code=…&state=…): scambia il codice con i token. */
  async finish(params, pending) {
    const r = await fetch("https://api.dropboxapi.com/oauth2/token", { method: "POST", body: new URLSearchParams({ grant_type: "authorization_code", code: params.get("code"), client_id: CONFIG.dropboxKey, code_verifier: pending.verifier, redirect_uri: appUrl() }) });
    if (!r.ok) throw new Error("auth");
    const j = await r.json();
    saved.set(KEY, { access: j.access_token, refresh: j.refresh_token, exp: Date.now() + j.expires_in * 1000 });
  },
  async disconnect() {
    try { await rpc("auth/token/revoke", null); } catch {}
    saved.set(KEY, null);
  },
  /** File .md nella cartella dell'app: [{ name, rev, ref }]. */
  async list() {
    let j = await rpc("files/list_folder", { path: "", recursive: false }), out = [];
    for (;;) {
      out.push(...j.entries.filter(e => e[".tag"] === "file" && /\.md$/i.test(e.name)).map(e => ({ name: e.name, rev: e.rev, ref: e.path_lower })));
      if (!j.has_more) return out;
      j = await rpc("files/list_folder/continue", { cursor: j.cursor });
    }
  },
  async readBytes(ref) {
    const r = await call(`${CONTENT}/files/download`, { headers: { "Dropbox-API-Arg": arg({ path: ref.startsWith("/") ? ref : "/" + ref }) }, json: false });
    return new Uint8Array(await r.arrayBuffer());
  },
  async read(ref) { return new TextDecoder().decode(await this.readBytes(ref)); },
  /** Scrive il file e restituisce { rev, ref }. */
  async writeBytes(name, bytes, ref) {
    const j = await call(`${CONTENT}/files/upload`, { headers: { "Content-Type": "application/octet-stream", "Dropbox-API-Arg": arg({ path: "/" + name, mode: "overwrite", mute: true }) }, body: bytes });
    return { rev: j.rev, ref: j.path_lower };
  },
  write(name, text) { return this.writeBytes(name, new TextEncoder().encode(text)); },
  renamesInPlace: false,
  async remove(ref) { try { await rpc("files/delete_v2", { path: ref.startsWith("/") ? ref : "/" + ref }); } catch (e) { if (e.message !== "not-found") throw e; } },
  /** Riferimento di un file accanto (allegato) dal nome. */
  findRef: async name => "/" + name,
};

// ---- Link in sola lettura (condivisione P3, 2026-12-05) ----
// Servono i permessi sharing.write e sharing.read dell'app Dropbox: chi si è collegato prima deve ricollegarsi.
// Errore «dropbox-scope» se mancano (senza scollegare Dropbox).
async function shareRpc(path, o) {
  const r = await fetch(`${API}/${path}`, { method: "POST", headers: { Authorization: `Bearer ${await token()}`, "Content-Type": "application/json" }, body: JSON.stringify(o) });
  const j = await r.json().catch(() => ({}));
  if (r.ok) return j;
  if (JSON.stringify(j).includes("missing_scope")) throw new Error("dropbox-scope");
  if (r.status === 409) return { error: j.error || {} };
  if (r.status === 401) throw new Error("not-connected");
  throw new Error("network");
}
export const dbxShare = {
  /** Link pubblico in sola lettura per un file della cartella dell'app (lo stesso se c'era già). */
  async link(name) {
    const path = "/" + name;
    const j = await shareRpc("sharing/create_shared_link_with_settings", { path, settings: { audience: { ".tag": "public" }, access: { ".tag": "viewer" }, allow_download: true } });
    if (j.url) return j.url;
    const old = j.error?.shared_link_already_exists?.metadata?.url;
    if (old) return old;
    const l = await shareRpc("sharing/list_shared_links", { path, direct_only: true });
    if (l.links?.[0]?.url) return l.links[0].url;
    throw new Error("network");
  },
  async unlink(url) { const j = await shareRpc("sharing/revoke_shared_link", { url }); return !j.error || j.error[".tag"] === "shared_link_not_found"; },
  write: (name, bytes) => dropbox.writeBytes(name, bytes),
  remove: name => dropbox.remove("/" + name),
};
