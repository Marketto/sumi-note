# Note di Apple

Verificato il 6/12/2026: Apple non offre un accesso alle Note per altre app (nessuna API, niente login o chiave; da iOS 9 le Note di iCloud non passano più da IMAP). Quindi si esportano i file e Sumi li importa.

La guida nell'app sceglie da sola il dispositivo (`js/logic/device.js`), con i link per cambiarlo:

| Dispositivo | Come | Note |
|---|---|---|
| iPhone / iPad | Nota › Condividi › «Esporta come Markdown» › Salva in File; poi «Scegli il file» con tutti i file | Serve iOS 26; una nota alla volta |
| Mac | App gratuita [Exporter](https://apps.apple.com/app/exporter/id1099120373) (macOS 10.15+): esporta tutto in Markdown in una cartella; Finder › Comprimi; si sceglie lo .zip | Le cartelle diventano taccuini. Va bene anche sui Mac vecchi (es. MacBook Air 2015 → al massimo macOS Monterey) |
| Android / PC | Meglio da un dispositivo Apple; altrimenti icloud.com/notes: seleziona tutto, copia, incolla in una nota nuova | Una nota alla volta |

Il Comando rapido «Esporta in Sumi» e la variabile `APPLE_SHORTCUT_URL` sono stati tolti (0.4.2): andava costruito a mano.
