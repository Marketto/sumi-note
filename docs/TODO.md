# Da fare prima della prima pubblicazione

`pages.yml` non pubblica finché i punti segnati con 🔒 non sono fatti.

- [x] 🔒 Ridisegnare la mascotte Sumi (seppia) in `js/mascot.js` (skill `mascotte-e-icone`), poi `npm run icons` (R01, R04).
- [ ] Scrivere i requisiti veri in `docs/REQUISITI.md` e sostituire la lista d'esempio con la prima funzione (R12, R19).
- [x] 🔒 Adattare privacy e condizioni a quello che fa l'app: `locales/legal/*.json`, togliere le parti tra [parentesi] (R14).
- [ ] 🔒 Portare testi e testi legali a tutte le 42 lingue (skill `traduzioni`, R08).
- [ ] Aggiornare i passi del wizard in `js/tour.js` per le schermate vere (R13).
- [ ] Statistiche anonime: creare il sito su goatcounter.com e mettere il codice in `js/config.js` (R15).
- [ ] `npm run check` verde: lingue, legali, interfaccia in tutti i temi e larghezze (R08–R11).
- [ ] Salvataggio cloud (dropbox, gdrive, onedrive — OneDrive con MSAL.js PKCE, nuovo rispetto a Kapibo): porta la sync da Kapibo (`js/sync/`) con la skill porta-funzione e citala nella privacy (R18, R14).
- [x] Logica di importazione da Evernote (.enex), Google Keep (Takeout) e Note di Apple (.md/.txt/.html, anche in .zip): `js/logic/import/`, test in `tests/import.test.mjs`.
- [x] Schermata «Importa» (P1 + P4), archivio note in IndexedDB, elenco note, nuova nota semplice, palette (P6-A).
- [x] Editor visuale con caselle e foto (P4 + P7, 0.3.0).
- [x] Editor: Markdown / HTML e diagrammi Mermaid (P4, seconda parte, 0.3.3).
- [x] Taccuini, etichette, fissate, archivio e ricerca (P2 + P8, 0.3.2).
- [x] Cestino (P2, 0.3.4).
- [x] Condivisione: copia, collaboratori Google Drive, link in sola lettura (0.4.0).
- [x] Link in sola lettura con Dropbox tramite il ponte (0.4.1).
- [x] Colore e foto di sfondo delle note (P1-A + P3, 0.3.1).
- [ ] Export in .md/.zip (R-DATI-05). Importazioni grandi in un Worker (R17).
- [ ] OneDrive: registrazione rimandata (serve un account Azure gratuito, vedi docs/CLOUD.md). Nell'app resta spento finché manca `ONEDRIVE_CLIENT_ID`.
- [x] Sincronizzazione con Dropbox e Google Drive (P1 + P5 + P8): `js/sync/`, logica in `js/logic/sync/`, test con cloud finto. Da provare sui servizi veri dopo la prima pubblicazione.
- [ ] Ripristino da backup con sync attiva: le note non presenti nel backup vengono tolte anche dal cloud (finiscono nel cestino del servizio). Valutare un avviso.
- [x] 42 lingue e testi legali tradotti (2026-12-03).
- [x] Ponte Evernote (`worker/`) rifatto come semplice inoltro per l'accesso MCP ufficiale (nessun segreto Evernote). Servono solo i segreti Cloudflare e la variabile EVERNOTE_PROXY_URL (docs/EVERNOTE.md).
- [x] Client Evernote MCP (provato con un Evernote simulato: registrazione, accesso, SSE, ricerca a pagine, note e allegati) e guide per servizio (P2 + P3). Da provare con un account vero: gli schemi reali degli strumenti si vedono solo lì.
- [ ] Privacy: ponte Evernote in 42 lingue prima di attivare l'import diretto.
- [x] Keep da Drive (Google Picker) e guida Apple. Serve la variabile GOOGLE_API_KEY (docs/CLOUD.md).
- [x] Guida Apple per dispositivo (iPhone/iPad, Mac con Exporter, Android/PC con iCloud) e «Ritrova le mie note» (0.4.2). Comando rapido tolto: la variabile APPLE_SHORTCUT_URL non serve più.
- [x] Tab / Maiusc+Tab negli elenchi (0.4.2).
- [ ] In attesa di scelta (docs/proposte/2026-12-06-nome-tabelle.html): nome SeppyNote + indirizzo nuovo, rientro dal telefono, tabelle.
- [x] Keep veloce con «Copia in Documenti Google» e condivisione da Android (0.2.1). Da verificare con un documento vero come Google separa le note (titoli? linee?): se si dividono male, sistemare `keep-doc.js`.
