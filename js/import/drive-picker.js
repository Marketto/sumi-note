// Google Keep: dal selettore di Google (Google Picker) si prendono con un tocco i documenti creati da «Copia in Documenti Google»
// (modo veloce) e/o gli zip di Takeout consegnati in Drive, nella stessa finestra. Con il permesso drive.file l'app vede solo il file scelto.
import { CONFIG } from "../config.js";
import { driveToken } from "../sync/gdrive.js";

let gapiP;
const loadPicker = () => gapiP ??= new Promise((ok, ko) => {
  const s = Object.assign(document.createElement("script"), { src: "https://apis.google.com/js/api.js", async: true });
  s.onload = () => window.gapi.load("picker", { callback: () => ok(window.google.picker), onerror: () => ko(new Error("network")) });
  s.onerror = () => { gapiP = null; ko(new Error("network")); };
  document.head.append(s);
});

export const drivePickerReady = () => !!(CONFIG.googleClientId && CONFIG.googleApiKey);

const DOC = "application/vnd.google-apps.document";

// mimes: filtro sul tipo; folders: aggiunge la scheda «Il mio Drive» con le cartelle (gli zip di Takeout non hanno sempre lo stesso tipo).
async function pick(token, lang, { mimes, query, many = false, folders = false, ids = null, sharedWithMe = false }) {
  const picker = await loadPicker();
  return new Promise(res => {
    const view = new picker.DocsView(picker.ViewId.DOCS).setMode(picker.DocsViewMode.LIST);
    if (mimes) view.setMimeTypes(mimes);
    if (query) view.setQuery(query);
    if (ids) view.setFileIds(ids.join(","));       // invito: solo i file della nota condivisa
    if (sharedWithMe) view.setOwnedByMe(false);    // «Condivise con me»
    const b = new picker.PickerBuilder();
    if (many) b.enableFeature(picker.Feature.MULTISELECT_ENABLED);
    b.addView(view);
    if (folders) b.addView(new picker.DocsView(picker.ViewId.DOCS).setIncludeFolders(true).setParent("root").setMode(picker.DocsViewMode.LIST));
    b
      .setOAuthToken(token).setDeveloperKey(CONFIG.googleApiKey).setAppId(CONFIG.googleClientId.split("-")[0]).setLocale(lang || "it")
      .setCallback(d => { if (d.action === picker.Action.PICKED) res(many ? d.docs : d.docs[0]); else if (d.action === picker.Action.CANCEL) res(null); })
      .build().setVisible(true);
  });
}
const get = async (url, token) => { const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } }); if (!r.ok) throw new Error("network"); return r; };

/** Un solo selettore per Keep: documenti creati da «Copia in Documenti Google» e zip di Takeout, anche più insieme.
 *  Restituisce { files: [{ name, bytes, date }], docs: [{ name, html }] } oppure null se si annulla. Va chiamata da un tocco.
 *  Nessun filtro sul tipo: in Drive gli zip di Takeout possono essere «application/x-zip», «octet-stream»…; quello che non
 *  è una nota lo scarta l'import. choose = true: si sceglie di nuovo l'account Google. */
export async function pickKeepFromDrive(lang, { choose = false } = {}) {
  const token = await driveToken({ choose });
  const picked = await pick(token, lang, { many: true, folders: true });
  if (!picked?.length) return null;
  const out = { files: [], docs: [] };
  await Promise.all(picked.map(async f => {
    if (f.mimeType === DOC) {
      const r = await get(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(f.id)}/export?mimeType=text%2Fhtml`, token);
      out.docs.push({ name: f.name, html: await r.text() });
    } else if (!/^application\/vnd\.google-apps\./.test(f.mimeType || "")) {
      const r = await get(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(f.id)}?alt=media`, token);
      out.files.push({ name: f.name, bytes: new Uint8Array(await r.arrayBuffer()), date: Date.now() });
    }
  }));
  return out;
}

/** Note condivise con me (P2): con ids (dal link d'invito) il selettore mostra solo quei file, da selezionare tutti;
 *  senza, mostra i file condivisi con me. Restituisce [{ id, name, mimeType }] o null. Va chiamata da un tocco. */
export async function pickSharedFromDrive(lang, ids = null) {
  const token = await driveToken();
  const picked = await pick(token, lang, { many: true, ...(ids ? { ids } : { sharedWithMe: true }) });
  return picked?.length ? picked.map(f => ({ id: f.id, name: f.name, mimeType: f.mimeType })) : null;
}
