// Scelte fatte alla creazione dell'app (tools/nuova-app.mjs). Cambiale qui, non sparse nel codice.
export const CONFIG = {
  "id": "sumi-note",
  "mascot": true,
  "music": true,
  "background": false,
  "goatcounter": "",
  "sync": [
    "dropbox",
    "gdrive",
    "onedrive"
  ],
  "repo": "Marketto/sumi-note",
  // Identificativi pubblici delle app registrate (docs/CLOUD.md): vuoti nel sorgente,
  // li scrive pages.yml dalle variabili del repo DROPBOX_APP_KEY, GOOGLE_CLIENT_ID, ONEDRIVE_CLIENT_ID.
  "dropboxKey": "",
  "googleClientId": "",
  "onedriveClientId": "",
  // Indirizzo del ponte per Evernote (worker/, docs/EVERNOTE.md): variabile del repo EVERNOTE_PROXY_URL.
  "evernoteProxy": "",
  // Chiave API di Google per il selettore di Drive (Takeout di Keep): variabile GOOGLE_API_KEY. Comando rapido per Note di Apple: APPLE_SHORTCUT_URL.
  "googleApiKey": "",
  "appleShortcutUrl": ""
};
