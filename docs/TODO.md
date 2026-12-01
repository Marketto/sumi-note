# Da fare prima della prima pubblicazione

`pages.yml` non pubblica finché i punti segnati con 🔒 non sono fatti.

- [ ] 🔒 Ridisegnare la mascotte Sumi (seppia) in `js/mascot.js` (skill `mascotte-e-icone`), poi `npm run icons` (R01, R04).
- [ ] Scrivere i requisiti veri in `docs/REQUISITI.md` e sostituire la lista d'esempio con la prima funzione (R12, R19).
- [ ] 🔒 Adattare privacy e condizioni a quello che fa l'app: `locales/legal/*.json`, togliere le parti tra [parentesi] (R14).
- [ ] 🔒 Portare testi e testi legali a tutte le 42 lingue (skill `traduzioni`, R08).
- [ ] Aggiornare i passi del wizard in `js/tour.js` per le schermate vere (R13).
- [ ] Statistiche anonime: creare il sito su goatcounter.com e mettere il codice in `js/config.js` (R15).
- [ ] `npm run check` verde: lingue, legali, interfaccia in tutti i temi e larghezze (R08–R11).
- [ ] Salvataggio cloud (dropbox, gdrive, onedrive — OneDrive con MSAL.js PKCE, nuovo rispetto a Kapibo): porta la sync da Kapibo (`js/sync/`) con la skill porta-funzione e citala nella privacy (R18, R14).
- [ ] Import da Google Keep (zip Takeout) e da Note di Apple (.txt/.md/.html, anche via Comandi rapidi iOS); export in .md/.zip (R18).
