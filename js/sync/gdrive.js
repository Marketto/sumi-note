// Google Drive (permesso drive.file: solo i file creati da Sumi Note, nella cartella «Sumi Note»).
// Accesso con Google Identity Services (finestra di Google, nessun segreto); il token dura un'ora e si rinnova con un tocco.
import { CONFIG } from "../config.js";
import { saved } from "./pkce.js";

const KEY = "gdrive", API = "https://www.googleapis.com/drive/v3", UP = "https://www.googleapis.com/upload/drive/v3";
const SCOPE = "https://www.googleapis.com/auth/drive.file", FOLDER = "Sumi Note", DIR = "application/vnd.google-apps.folder";

let gis;
const loadGis = () => gis ??= new Promise((ok, ko) => {
  const s = Object.assign(document.createElement("script"), { src: "https://accounts.google.com/gsi/client", async: true });
  s.onload = () => ok(window.google.accounts.oauth2); s.onerror = () => { gis = null; ko(new Error("network")); };
  document.head.append(s);
});

/** Chiede il token a Google: va chiamata da un tocco dell'utente (apre la finestra di Google). */
async function askToken(prompt) {
  const oauth = await loadGis();
  return new Promise((ok, ko) => {
    oauth.initTokenClient({
      client_id: CONFIG.googleClientId, scope: SCOPE, prompt,
      callback: r => {
        if (r.error || !r.access_token) return ko(new Error("auth"));
        saved.set(KEY, { ...(saved.get(KEY) || {}), access: r.access_token, exp: Date.now() + (r.expires_in - 60) * 1000 });
        ok(r.access_token);
      },
      error_callback: () => ko(new Error("auth")),
    }).requestAccessToken();
  });
}

/** Token per il selettore di Drive (import). Si chiede una volta e si riusa finché vale (un'ora); se c'è già quello
 *  della sincronizzazione si usa quello. choose = true: Google mostra la scelta dell'account («Cambia account»).
 *  Non tocca la sincronizzazione. Va chiamata da un tocco (può aprire la finestra di Google). */
const IMPORT_KEY = "gdrive-import";
export async function driveToken({ choose = false } = {}) {
  if (!choose) for (const k of [IMPORT_KEY, KEY]) { const t = saved.get(k); if (t?.access && t.exp > Date.now()) return t.access; }
  const oauth = await loadGis();
  return new Promise((ok, ko) => oauth.initTokenClient({
    client_id: CONFIG.googleClientId, scope: SCOPE, prompt: choose ? "select_account" : "",
    callback: r => {
      if (!r.access_token) return ko(new Error("auth"));
      saved.set(IMPORT_KEY, { access: r.access_token, exp: Date.now() + ((r.expires_in || 3600) - 60) * 1000 });
      ok(r.access_token);
    },
    error_callback: () => ko(new Error("auth")),
  }).requestAccessToken());
}

function token() {
  const t = saved.get(KEY);
  if (!t) throw new Error("not-connected");
  if (!t.access || t.exp < Date.now()) throw new Error("expired"); // si rinnova con «Riprendi» (serve un tocco)
  return t.access;
}

async function call(url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { Authorization: `Bearer ${token()}`, ...(opts.headers || {}) } });
  if (r.status === 401) { const t = saved.get(KEY); if (t) saved.set(KEY, { ...t, exp: 0 }); throw new Error("expired"); }
  if (r.status === 404) throw new Error("not-found");
  if (r.status === 429 || r.status === 403) throw new Error("busy");
  if (!r.ok) throw new Error("network");
  return r;
}
const q = s => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");

async function folderId() {
  const t = saved.get(KEY);
  if (t?.folder) return t.folder;
  const j = await (await call(`${API}/files?` + new URLSearchParams({ q: `name='${FOLDER}' and mimeType='${DIR}' and trashed=false`, fields: "files(id)", spaces: "drive" }))).json();
  const id = j.files[0]?.id || (await (await call(`${API}/files?fields=id`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: FOLDER, mimeType: DIR }) })).json()).id;
  saved.set(KEY, { ...saved.get(KEY), folder: id });
  return id;
}

export const gdrive = {
  id: KEY, name: "Google Drive",
  ready: () => !!CONFIG.googleClientId,
  connected: () => !!saved.get(KEY),
  needsTap: () => { const t = saved.get(KEY); return !!t && (!t.access || t.exp < Date.now()); },
  async connect() { saved.set(KEY, {}); try { await askToken("consent"); } catch (e) { saved.set(KEY, null); throw e; } },
  /** Rinnova il token dopo un'ora (da un tocco su «Riprendi»). */
  resume: () => askToken(""),
  async disconnect() {
    const t = saved.get(KEY);
    if (t?.access) try { (await loadGis()).revoke(t.access, () => {}); } catch {}
    saved.set(KEY, null);
  },
  async list() {
    const fid = await folderId(), out = [];
    let page = "";
    do {
      const j = await (await call(`${API}/files?` + new URLSearchParams({ q: `'${fid}' in parents and trashed=false`, fields: "nextPageToken,files(id,name,version)", pageSize: "1000", ...(page ? { pageToken: page } : {}) }))).json();
      out.push(...j.files.filter(f => /\.md$/i.test(f.name)).map(f => ({ name: f.name, rev: f.version, ref: f.id })));
      page = j.nextPageToken;
    } while (page);
    return out;
  },
  async readBytes(ref) { return new Uint8Array(await (await call(`${API}/files/${ref}?alt=media`)).arrayBuffer()); },
  async read(ref) { return new TextDecoder().decode(await this.readBytes(ref)); },
  /** Crea o aggiorna (se ref c'è) il file; restituisce { rev, ref }. */
  async writeBytes(name, bytes, ref) {
    if (ref) {
      const j = await (await call(`${UP}/files/${ref}?uploadType=multipart&fields=id,version`, { method: "PATCH", ...multipart({ name }, bytes) })).json();
      return { rev: j.version, ref: j.id };
    }
    const j = await (await call(`${UP}/files?uploadType=multipart&fields=id,version`, { method: "POST", ...multipart({ name, parents: [await folderId()] }, bytes) })).json();
    return { rev: j.version, ref: j.id };
  },
  write(name, text, ref) { return this.writeBytes(name, new TextEncoder().encode(text), ref); },
  renamesInPlace: true,
  // Nel cestino di Drive, non cancellato: si recupera per 30 giorni.
  async remove(ref) { try { await call(`${API}/files/${ref}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ trashed: true }) }); } catch (e) { if (e.message !== "not-found") throw e; } },
  async findRef(name) {
    const j = await (await call(`${API}/files?` + new URLSearchParams({ q: `'${await folderId()}' in parents and name='${q(name)}' and trashed=false`, fields: "files(id)" }))).json();
    return j.files[0]?.id || null;
  },
};

// ---- Condivisione (proposte 2026-12-05: P2 collaboratori, P3 link in sola lettura) ----
// Con drive.file Sumi può condividere i file che ha creato (permissions.create). Chi riceve li apre col selettore.
const J = { "Content-Type": "application/json" };
export const share = {
  /** Persone con accesso al file: [{ id, email, name, role }]. */
  async people(ref) {
    const j = await (await call(`${API}/files/${ref}/permissions?fields=permissions(id,emailAddress,displayName,role,type)`)).json();
    return j.permissions.filter(x => x.type === "user").map(x => ({ id: x.id, email: x.emailAddress || "", name: x.displayName || "", role: x.role }));
  },
  /** Aggiunge una persona (può modificare). notify: email di Google con il messaggio. */
  async add(ref, email, message, notify = true) {
    await call(`${API}/files/${ref}/permissions?` + new URLSearchParams({ sendNotificationEmail: String(notify), ...(notify ? { emailMessage: message } : {}) }),
      { method: "POST", headers: J, body: JSON.stringify({ type: "user", role: "writer", emailAddress: email }) });
  },
  async removePerm(ref, permId) { try { await call(`${API}/files/${ref}/permissions/${permId}`, { method: "DELETE" }); } catch (e) { if (e.message !== "not-found") throw e; } },
  /** Toglie una persona per email (anche dagli allegati). */
  async removeEmail(ref, email) {
    for (const p of await this.people(ref)) if (p.email.toLowerCase() === email.toLowerCase() && p.role !== "owner") await this.removePerm(ref, p.id);
  },
  /** Chiunque abbia il link può leggere (true) o no (false). */
  async setPublic(ref, on) {
    if (on) { await call(`${API}/files/${ref}/permissions`, { method: "POST", headers: J, body: JSON.stringify({ type: "anyone", role: "reader" }) }); return; }
    const j = await (await call(`${API}/files/${ref}/permissions?fields=permissions(id,type)`)).json();
    for (const x of j.permissions.filter(x => x.type === "anyone")) await this.removePerm(ref, x.id);
  },
  /** Dati di un file condiviso con me: { version, trashed, owner }. */
  async meta(ref) {
    const j = await (await call(`${API}/files/${ref}?fields=version,trashed,owners(displayName,emailAddress)`)).json();
    return { version: j.version, trashed: !!j.trashed, owner: j.owners?.[0]?.displayName || j.owners?.[0]?.emailAddress || "" };
  },
  /** Sovrascrive il contenuto di un file (anche di un altro proprietario, se posso modificarlo). */
  async put(ref, bytes) { const j = await (await call(`${UP}/files/${ref}?uploadType=media&fields=version`, { method: "PATCH", body: new Blob([bytes]) })).json(); return j.version; },
  read: ref => gdrive.readBytes(ref),
  findRef: name => gdrive.findRef(name),
  write: (name, bytes, ref) => gdrive.writeBytes(name, bytes, ref),
};

function multipart(meta, bytes) {
  const b = "sumi" + Math.random().toString(36).slice(2);
  const body = new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: application/octet-stream\r\n\r\n`, bytes, `\r\n--${b}--`]);
  return { headers: { "Content-Type": `multipart/related; boundary=${b}` }, body };
}
