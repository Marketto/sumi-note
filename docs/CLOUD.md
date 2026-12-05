# Collegare Dropbox, Google Drive e OneDrive

Sumi Note non ha server: ogni utente collega il proprio cloud dal browser (OAuth con PKCE, nessun segreto).
Chi pubblica l'app registra una volta l'app presso ogni servizio e mette l'identificativo (non segreto) nelle
**variabili** del repository (Settings › Secrets and variables › Actions › Variables); `pages.yml` lo scrive nell'app pubblicata.
Indirizzo dell'app: `https://marketto.github.io/sumi-note/`. Permessi minimi come promesso nella privacy (R-DATI-06).

## Icona (skill `icona-dropbox` di app-forge)
`branding/cloud-icon.svg` e `cloud-icon-64.png`, `-256.png` (Dropbox), `-120.png` (Google).
Variante C scelta il 2026-12-02 (`docs/proposte/2026-12-02-icona-dropbox.json`): scatola azzurra `#a9cdf5`, sfondo blu inchiostro `#2f3b86`, matita (`branding/simbolo-matita.svg`).
Per rigenerarla (da app-forge):
```bash
node -e "import('./js/mascot.js').then(m => process.stdout.write(m.mascotSVG({ size: 120, uid: 'sb' }).replace(/<animate [^>]*\/>/g, '')))" > /tmp/m.svg
node ../app-forge/tools/icona-cloud.mjs --scatola "#a9cdf5" --sfondo "#2f3b86" --simbolo branding/simbolo-matita.svg --mascotte /tmp/m.svg --inchiostro "#4a3550" --zampe "#ffe36e" --dest branding
```

## Dropbox → variabile `DROPBOX_APP_KEY`
1. https://www.dropbox.com/developers/apps → *Create app* → *Scoped access* → **App folder**, nome «Sumi Note» (cartella `Applicazioni/Sumi Note`). ✅
2. *Permissions*: `files.metadata.read`, `files.content.read`, `files.content.write` → *Submit*. ✅
3. *Settings* → *Redirect URIs*: `https://marketto.github.io/sumi-note/`; *Allow public clients (PKCE)*: Allow. ✅
4. *Settings* → *Branding*: icone `branding/cloud-icon-64.png` e `cloud-icon-256.png`. ✅
5. Copia l'*App key* nella variabile `DROPBOX_APP_KEY`. ✅ In *Development* fino a 500 utenti; oltre: *Apply for production*.

### Link in sola lettura con Dropbox (condivisione P3, 2026-12-05, da fare)
1. https://www.dropbox.com/developers/apps → app «Sumi Note» → *Permissions* → spunta **sharing.write** e **sharing.read** → *Submit*.
2. In Sumi: *Impostazioni › Sincronizza* → scollega e ricollega Dropbox (il nuovo permesso vale solo per i collegamenti nuovi).
3. Chi apre il link legge il file tramite il ponte su Cloudflare (`worker/`, rotta `/dropbox`): Dropbox non permette alle pagine web di leggere i link condivisi.

## Google Drive → variabile `GOOGLE_CLIENT_ID` ✅
1. https://console.cloud.google.com → progetto «Sumi Note» → abilita **Google Drive API**. ✅
2. *Google Auth Platform* → *Inizia*: nome «Sumi Note», pubblico **Esterno**. ✅
3. *Accesso ai dati*: solo `.../auth/drive.file`. ✅ Logo non caricato: con il logo serve la verifica del marchio (privacy online + dominio verificato); `branding/cloud-icon-120.png` è pronto per quando la si vorrà fare.
4. *Client* → **Applicazione web**, origine `https://marketto.github.io`, nessun URI di reindirizzamento → ID client nella variabile `GOOGLE_CLIENT_ID`. ✅
5. *Pubblico* → **Pubblica app** (in produzione; `drive.file` non è sensibile, nessuna verifica). ✅

### Selettore di Drive per il Takeout di Keep → variabile `GOOGLE_API_KEY` ✅ (2026-12-03)
Serve a «Prendi da Google Drive» (guida di Google Keep): Sumi apre il selettore di Google che mostra solo gli zip di Takeout.
1. Stesso progetto «Sumi Note»: *API e servizi › Libreria* → abilita **Google Picker API**.
2. *Credenziali › Crea credenziali › Chiave API*. Limitazioni: *Siti web* `https://marketto.github.io/*`; *Limita chiave* → solo **Google Picker API**.
3. Copia la chiave nella variabile `GOOGLE_API_KEY` (è pubblica per natura: la proteggono le limitazioni). Senza, la guida di Keep usa lo zip dal telefono.

### Link in sola lettura (condivisione P3) → la stessa `GOOGLE_API_KEY` (2026-12-05, da fare)
Chi apre un link «?nota=…» legge il file pubblico con la chiave API: alla chiave va aggiunta la Drive API.
1. https://console.cloud.google.com/apis/credentials (progetto «Sumi Note») → la chiave API → *Limitazioni API* → aggiungi **Google Drive API** accanto a Google Picker API → *Salva*.
2. Nient'altro: la Drive API è già abilitata nel progetto. Senza questo passo il link si crea ma chi lo apre vede «Non riesco ad aprire la nota».

## OneDrive → variabile `ONEDRIVE_CLIENT_ID` (rimandato, 2026-12-03)
Con un account Microsoft personale il portale Entra dà l'errore AADSTS16000: serve una directory propria, che si ottiene attivando un account Azure gratuito (telefono e carta solo come verifica; la registrazione dell'app è gratis). Finché `ONEDRIVE_CLIENT_ID` è vuoto, OneDrive non compare nell'app.

1. https://portal.azure.com → *Microsoft Entra ID* → *App registrations* → *New registration* «Sumi Note».
2. Account: **qualsiasi organizzazione e account Microsoft personali**.
3. Redirect URI, piattaforma **Single-page application (SPA)**: `https://marketto.github.io/sumi-note/`.
4. *API permissions*: Microsoft Graph, delegate, `Files.ReadWrite.AppFolder`, `offline_access`.
5. Copia l'*Application (client) ID*.
