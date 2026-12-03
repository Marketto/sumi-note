# Comando rapido «Esporta in Sumi» (Note di Apple)

Note di Apple non ha un accesso per le app: si esportano le note con un Comando rapido e Sumi prende il file.
Si crea una volta sull'iPhone (o Mac), si condivide come link iCloud e il link va nella variabile del repo
`APPLE_SHORTCUT_URL` (`https://www.icloud.com/shortcuts/…`): la guida di Sumi mostra «Aggiungi il Comando rapido».
Senza link, la guida spiega l'esportazione a mano.

## Azioni (app Comandi rapidi)
1. **Trova note** — nessun filtro (tutte le note).
2. **Ripeti con ogni elemento** — su «Note».
   1. **Crea HTML da RTF** (*Make HTML from Rich Text*) — input: «Elemento ripetuto».
   2. **Imposta nome** — input: «HTML», nome: «Elemento ripetuto › Nome» + `.html`.
3. **Fine ripetizione**.
4. **Crea archivio** — formato `.zip`, nome `Note Sumi`, input: «Risultati della ripetizione».
5. **Salva file** — chiedi dove salvare: disattivato, cartella *File › iCloud Drive* (o *Sul mio iPhone*).

Nome del comando: **Esporta in Sumi**. Poi *Condividi › Copia link iCloud* e incolla il link in `APPLE_SHORTCUT_URL`.
Sumi riconosce lo zip (file `.html`, uno per nota; il titolo dal nome del file) con la logica già esistente (`js/logic/import/plain.js`).
