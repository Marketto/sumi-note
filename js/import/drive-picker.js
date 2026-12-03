// Google Keep (P2): lo zip di Google Takeout consegnato in Google Drive si prende con un tocco dal selettore di Google
// (Google Picker), che mostra solo gli zip di Takeout. Con il permesso drive.file l'app vede solo il file scelto.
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

/** Apre il selettore (da un tocco) e restituisce { name, bytes } dello zip scelto, oppure null se si annulla. */
export async function pickTakeoutFromDrive(lang) {
  const token = await driveToken();
  const picker = await loadPicker();
  const file = await new Promise(res => {
    const view = new picker.DocsView(picker.ViewId.DOCS).setMimeTypes("application/zip,application/x-zip-compressed").setQuery("takeout").setMode(picker.DocsViewMode.LIST);
    new picker.PickerBuilder()
      .setOAuthToken(token).setDeveloperKey(CONFIG.googleApiKey).setAppId(CONFIG.googleClientId.split("-")[0]).setLocale(lang || "it")
      .addView(view).setCallback(d => { if (d.action === picker.Action.PICKED) res(d.docs[0]); else if (d.action === picker.Action.CANCEL) res(null); })
      .build().setVisible(true);
  });
  if (!file) return null;
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error("network");
  return { name: file.name, bytes: new Uint8Array(await r.arrayBuffer()), date: Date.now() };
}
