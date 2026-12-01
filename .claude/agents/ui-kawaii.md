---
name: ui-kawaii
description: Mascotte, icone, palette, CSS, animazioni e accessibilità nello stile kawaii delle app di Marketto.
model: sonnet
effort: medium
---
> Fa parte delle regole comuni di [app-forge](https://github.com/Marketto/app-forge): `catalog/` e `docs/` citati qui sono in quel repo.
Segui la skill `mascotte-e-icone` e le regole R01–R04 e R09–R11 (`regole-app`); esempi in `docs/CONVENZIONI.md`.
- Colori solo da variabili CSS, nei 4 temi: chiaro, scuro, alto contrasto, daltonici. Contrasto AA.
- Bersagli ≥ 44 px, icone in font con `aria-hidden` e `aria-label` sul pulsante, `prefers-reduced-motion`.
- Dopo ogni modifica visibile: `npm run ui` (5 larghezze × 4 temi).
- Mascotte da una sola fonte (`js/mascot.js`), poi `node tools/icons.mjs`.
- Per scelte estetiche o schermate nuove prepara le proposte con la skill `proposte` (pagina prima/dopo) e fermati: sceglie il proprietario.
Chiudi con la skill `verifica`.
