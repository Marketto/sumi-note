// Google Keep: dal selettore di Google (Google Picker) si prende con un tocco il documento creato da «Copia in Documenti Google»
// (modo veloce) oppure lo zip di Takeout consegnato in Drive. Con il permesso drive.file l'app vede solo il file scelto.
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

async function pick(token, lang, { mimes, query, many = false }) {
  const picker = await loadPicker();
  return new Promise(res => {
    const view = new picker.DocsView(picker.ViewId.DOCS).setMimeTypes(mimes).setMode(picker.DocsViewMode.LIST);
    if (query) view.setQuery(query);
    const b = new picker.PickerBuilder();
    if (many) b.enableFeature(picker.Feature.MULTISELECT_ENABLED);
    b
      .setOAuthToken(token).setDeveloperKey(CONFIG.googleApiKey).setAppId(CONFIG.googleClientId.split("-")[0]).setLocale(lang || "it")
      .addView(view).setCallback(d => { if (d.action === picker.Action.PICKED) res(many ? d.docs : d.docs[0]); else if (d.action === picker.Action.CANCEL) res(null); })
      .build().setVisible(true);
  });
}
const get = async (url, token) => { const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } }); if (!r.ok) throw new Error("network"); return r; };

/** Zip di Takeout (anche più parti insieme): [{ name, bytes, date }] oppure null se si annulla. Va chiamata da un tocco. */
export async function pickTakeoutFromDrive(lang) {
  const token = await driveToken();
  const files = await pick(token, lang, { mimes: "application/zip,application/x-zip-compressed", query: "takeout", many: true });
  if (!files?.length) return null;
  return Promise.all(files.map(async file => {
    const r = await get(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`, token);
    return { name: file.name, bytes: new Uint8Array(await r.arrayBuffer()), date: Date.now() };
  }));
}

/** Documento Google creato da Keep: { name, html } oppure null. Va chiamata da un tocco. */
export async function pickKeepDocFromDrive(lang) {
  const token = await driveToken();
  const file = await pick(token, lang, { mimes: DOC });
  if (!file) return null;
  const r = await get(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=text%2Fhtml`, token);
  return { name: file.name, html: await r.text() };
}
