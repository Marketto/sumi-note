---
name: mascotte-e-icone
description: Disegnare o cambiare la mascotte kawaii (stile giapponese anni '90/2000, animata e interattiva), le icone dell'interfaccia in font e l'icona dell'app. Regole R01–R04.
---
# Mascotte e icone

> Fa parte delle regole comuni di [app-forge](https://github.com/Marketto/app-forge): `catalog/`, `docs/APP.md` e `docs/CONVENZIONI.md` sono in quel repo; `docs/REQUISITI.md` e `docs/proposte/` sono di quest'app.

## Mascotte (R01–R02)
- **Chiedi prima**: 3 proposte + «nessuna mascotte» nella pagina di proposte (skill `proposte`), e fai scegliere. Animale mai già usato (`catalog/apps.json`).
- **Stile kawaii giapponese anni '90/2000**: testa grande e corpo piccolo, occhioni lucidi con due riflessi, guance rosa, contorno morbido scuro (non nero puro), pastello, un accessorio riconoscibile. Leggibile a 48 px.
- **Disegno curato, mai da clipart piatta** (riferimento: `js/mascot.js` di [Sumi Note](https://github.com/Marketto/sumi-note)):
  - **volume**: gradiente radiale sul corpo (luce in alto a sinistra → colore → ombra in basso a destra, tinte da `tint()`), parti secondarie con gradiente proprio;
  - **riflessi**: macchia speculare morbida in alto, un punto di luce netto, luce di contorno sottile sul lato in ombra;
  - **ombre**: ombra a terra sfumata (`m-ground`), ombre di contatto dove le parti si toccano (testa sul corpo, mano sull'oggetto);
  - **occhi**: iride con gradiente, riflesso grande + piccolo + arco di luce in basso, ciglia;
  - **dettagli** dell'animale (macchie, strisce, pelo, ventose, pinne…) e dell'accessorio (legno, metallo, gomma…); guance sfumate con i trattini kawaii;
  - id dei gradienti unici per ogni SVG (`uid`), perché nella pagina ci sono più mascotte.
- **Fonte unica** `js/mascot.js`: `mascotSVG({ mood, size, uid })`, funzione pura. Mantieni i gruppi `m-body` (respiro), `m-eyes` (ciglia), `m-pupils` (occhi che seguono), `m-ground` (ombra) e `data-mood` sull'SVG: `js/mascot-live.js` e il CSS li animano.
- **Animazioni fluide e realistiche** (CSS del modello + `js/mascot-live.js`):
  - easing morbidi (`--ease`, cubic-bezier), mai `linear`; durate diverse tra le parti così il movimento non sembra meccanico;
  - respiro + galleggiamento con l'ombra a terra che si stringe; ciglia naturali (anche doppio battito);
  - occhi che inseguono il dito con attenuazione e, se nessuno tocca, si guardano intorno da soli;
  - parti secondarie (`class="m-sway"`, `--d` sfalsato) che ondeggiano dopo il corpo; forme che si deformano (pinne, code) con `<animate>` SVG;
  - salto con anticipazione, schiacciamento, allungamento e assestamento; cambio di stato senza scatti (fase in `--t`, `setCurrentTime`);
  - tutto spento da «riduci movimento» (CSS e `pauseAnimations()`).
- **Controllo visivo**: prima di consegnare, render dei 4 stati a 240 px e a 48 px su sfondo chiaro e scuro, più alcuni fotogrammi in movimento.
- **Stati**: almeno `happy`, `think`, `wow`, `sleep`; reazioni ≤ 800 ms.
- **Frasi** in `locales/*.json` sotto `mascot.ev.*`: più varianti separate da `|`, brevi, gentili, motivazionali, mai giudicanti. Al tocco: `mascot.ev.cheer`.

## Icone dell'interfaccia (R03)
- Nuove icone o stile delle icone in alternativa: prima la pagina di proposte (R00).
- In font: disegna i simboli in `tools/icons/icons.mjs` (SVG 24×24, tratti tondi da 2, stile della mascotte) e lancia `npm run font` → `fonts/app-icons.woff2` + `css/icons.css`.
- Simboli standard: condividi (tre nodi), impostazioni (ingranaggio), chiudi (X), aiuto (?), installa (freccia giù nel vassoio), cestino, più… Non inventare metafore.
- In pagina: `<i class="ic ic-share" aria-hidden="true"></i>` dentro un pulsante con `aria-label` (o testo visibile).

## Icona dell'app (R04)
- Colori di sfondo o versioni alternative: prima la pagina di proposte (R00).
- `npm run icons` → `icons/icon.svg`, `icon-192.png`, `icon-512.png`, `maskable-512.png`.
- Sfondo pieno che esalta i colori della mascotte: calcolato da `tools/icons.mjs` (contrasto ≥ 3:1 col corpo) oppure scelto in `COLORS.iconBg`. Controlla il risultato a 48 px su sfondo chiaro e scuro.
- Mai ritoccare a mano SVG o PNG generati.
