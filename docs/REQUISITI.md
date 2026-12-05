# Requisiti di Sumi Note

Ogni richiesta diventa prima una voce qui (`R-AREA-nn`), poi codice.

Sumi Note: note in stile Evernote (taccuini, etichette, ricerca) che restano sul dispositivo
e si sincronizzano, se l'utente vuole, sul **suo** cloud. Mascotte: Sumi, seppia giallo limone (#ffe36e).

## NOTE — Note e organizzazione
- R-NOTE-01 Creare, modificare, eliminare note: titolo + testo in Markdown semplice, liste di controllo, immagini allegate. (R12)
- R-NOTE-02 Taccuini (cartelle) ed etichette; nota fissata in alto. (R12)
- R-NOTE-03 Ricerca veloce in titolo, testo ed etichette, anche offline. (R06)
- R-NOTE-04 Cestino con ripristino per 30 giorni. (R12)
- R-NOTE-05 Salvataggio automatico mentre si scrive, anche a `visibilitychange`. (R06)

## DATI — Archivio e sync (R18)
- R-DATI-01 Archivio locale in IndexedDB; ogni nota ha id, data di modifica e versione per la sync.
- R-DATI-02 Sync facoltativa su Dropbox, Google Drive, OneDrive (OAuth PKCE nel browser, nessun server nostro). Una nota = un file `.md` con intestazione YAML in una cartella `Sumi Note/` del cloud dell'utente, così le note restano leggibili anche senza l'app.
- R-DATI-03 Conflitti: finestra con le due versioni affiancate e «Tieni quella del cloud / Tieni questa / Tienile entrambe» (proposta P8, 2026-12-03); chiusa senza scelta, la nota resta com'è e si richiede alla volta dopo. Le cancellazioni nel cloud vanno nel cestino del servizio (recuperabili). Mai cancellare senza traccia.
- R-DATI-04 Più cloud insieme possibili, sincronizzati uno dopo l'altro. Sincronizzazione automatica all'apertura, dopo ogni modifica, al ritorno della rete, ogni 5 minuti con l'app aperta.
- R-DATI-07 Dove: Impostazioni → «Sincronizza» con Collega/Scollega per ogni cloud, ultima sincronizzazione e «Sincronizza ora» (P1). Stato: riga sotto la barra «Sincronizzato alle…», «Sincronizzazione…», «Offline…», «{cloud} chiede di nuovo l'accesso · Riprendi» (Google, dopo un'ora), «Problema con {cloud} · Riprova» (P5).
- R-DATI-05 Esporta tutto in `.zip` di `.md` e importa da `.zip`/`.md`/`.txt`.
- R-DATI-06 Permessi minimi, come promesso nella privacy (R14): Dropbox «App folder», Google Drive `drive.file`, OneDrive `Files.ReadWrite.AppFolder`. Token solo in locale.

## IMP — Import da Evernote, Google Keep e Note di Apple (R18)
- R-IMP-07 Import diretto dai servizi come modo principale (richiesta 2026-12-03), file come alternativa. Evernote: l'API classica è deprecata (2026-12-04); accesso all'account con il server MCP ufficiale di Evernote (OAuth 2.0, registrazione automatica, nessuna chiave; beta, probabilmente solo piani a pagamento) tramite il ponte `worker/` che inoltra soltanto (Cloudflare, GitHub Actions, eccezione a R20, nessun segreto né dato salvato; docs/EVERNOTE.md). Per i piani gratuiti: file .enex. Google Keep: nessuna API per account personali → Takeout consegnato in Google Drive e preso da lì. Note di Apple: nessuna API → Comando rapido «Esporta in Sumi». Schermata (P2): scegli il servizio → guida in 3 passi con il pulsante giusto; sempre «oppure scegli un file dal telefono». Evernote resta collegato e «Importa le novità» prende solo le note cambiate dopo l'ultimo import (P3). Keep: link a Takeout già impostato su Keep, consegna in Drive, «Prendi da Google Drive» mostra solo gli zip di Takeout (Google Picker, variabile GOOGLE_API_KEY). Apple: Comando rapido (docs/APPLE.md, variabile APPLE_SHORTCUT_URL).
- R-IMP-08 Google Keep senza Takeout (scelta A, 2026-12-04): non esiste un accesso ufficiale per account personali (API di Keep solo Workspace); le librerie non ufficiali chiedono un «master token» con accesso a tutto l'account → escluse. Modo principale: «Copia in Documenti Google» (anche più note) → «Prendi da Google Drive» → una nota per ciascuna (`js/logic/import/keep-doc.js`; si perdono etichette, colori, date). Seconda scelta: Takeout. Da Android: share_target del manifest («Invia» → Sumi Note), la nota entra subito.
- R-IMP-09 Evernote gratuito (2026-12-04, verificato: «MCP è disponibile nei piani a pagamento»): la guida parte dal file .enex; «Collega Evernote (piani a pagamento)» è secondario. Se il collegamento si ferma e si torna nell'app senza risposta, Sumi lo riconosce da sola, avvisa e mostra il file .enex (gestione automatica richiesta dal proprietario).
- R-IMP-10 Takeout (2026-12-04, segnalazione: un Takeout completo importava i file di Drive come Note di Apple): da uno zip di Takeout si prende solo `Takeout/*Keep*/`; più parti insieme (selettore di Drive a scelta multipla), allegati cercati in tutte le parti.
- R-IMP-11 «Togli note importate» in Importa note: gruppi per provenienza e taccuino (come l'anteprima), nessuno scelto, secondo tocco per confermare; la cancellazione va anche nel cloud collegato.
- R-SHARE-01 Condividere (proposte 2026-12-05, tutte e tre): pulsante Condividi nella nota (salva e apre la finestra).
  - P1 «Invia una copia»: menu di condivisione del dispositivo con testo semplice (☐/☑, •) e foto; senza menu, copia negli appunti.
  - P2 Collaboratori (solo Google Drive, drive.file): «Persone con accesso» aggiunge un'email come «può modificare» sul file della nota e sugli allegati; Google manda l'invito con il link ?condivisa=<id…>; chi riceve apre Sumi → selettore di Google con solo quei file (setFileIds) → la nota entra in «Condivise con me» e si sincronizza sul file dell'autore (js/sync/shared.js, fuori dalla sincronizzazione normale). Chi riceve non può aggiungere foto. Elenco persone salvato nella nota (sharedWith).
  - P3 Link in sola lettura (Google Drive): pacchetto JSON pubblico «condivisa-<id>.json» con testo e foto, aggiornato a ogni salvataggio; link ?nota=<id> aperto con la chiave API (serve la Drive API abilitata sulla chiave). Dropbox (scelto il 2026-12-05): il pacchetto «condivisa-<id>.json» va nella cartella dell'app con un link condiviso pubblico (sharing.write/read); il link ?nota=d.<link> si legge tramite il ponte su Cloudflare, rotta /dropbox (solo www.dropbox.com/scl/fi/…, dl=1, al massimo 20 MB, solo dall'origine dell'app). Con Google Drive collegato si usa Google.
- R-UI-12 Cestino (proposte 2026-12-04-cestino: P2 «finché non lo svuoti»): eliminare (scorrimento, pulsante nella nota, «Togli note importate») manda nel cestino (campo trashed, sincronizzato); voce Cestino nel menu con il numero; schede con Ripristina ed Elimina per sempre; Svuota il cestino. Le azioni definitive chiedono conferma; le note nel cestino escono da tutte le altre viste, dai conteggi e dalla ricerca normale.
- R-UI-11 Editor, seconda parte (P4): menu ⋯ «Come vuoi scrivere?» → Editor visuale, Modifica come Markdown, Modifica come HTML (codice). Una nota può essere in formato HTML (campo format): si mostra ripulita (sanitize.js: solo tag/attributi noti, niente script/eventi, stili limitati) e si salva come HTML; passando a Markdown si avvisa che gli stili si perdono. Diagrammi Mermaid: blocchi ```mermaid disegnati nell'editor, pulsante Diagramma, finestra con codice e anteprima; libreria in vendor/mermaid (MIT) caricata solo quando serve, securityLevel strict.
- R-UI-10 Taccuini ed etichette (proposte 2026-12-04-taccuini: P2 «menu laterale» + P8 miniatura): pulsante ☰ nella barra (solo se ci sono note) → Tutte le note, Taccuini con sottocartelle « / » e conteggi, Etichette, Fissate, Archivio. Ricerca nel testo sopra l'elenco (senza accenti né maiuscole, tutte le parole). Nell'editor: campi Taccuino (con suggerimenti) ed Etichette sotto il titolo, pulsanti Fissa e Archivia; una nota nuova prende taccuino/etichetta della vista attuale. Le archiviate escono da «Tutte». Scheda: miniatura della prima foto nel testo ed etichette. Logica in logic/organize.js.
- R-UI-09 Colore e foto di sfondo (proposte 2026-12-04-colori: P1 variante A «Pastello Sumi», P3; P2 scartata): pulsante 🎨 nella barra dell'editor → tavolozza di 8 colori + nessuno (gruppo di scelte con nome) e «Foto di sfondo» (ridotta a 1600 px, schiarita con un velo all'82–84%, viaggia come allegato, campo bg). L'elenco diventa una griglia di schede colorate. Tema scuro: tinte profonde; contrasto alto: niente fondo, striscia a sinistra. Colori di Keep mappati sul più vicino (logic/colors.js).
- R-UI-08 Editor (P4 + P7, 2026-12-04): nota a tutto schermo, scrittura visuale (grassetto, corsivo, titolo, elenco, caselle, foto); sotto resta Markdown (md-render.js ↔ html-md.js, andata e ritorno testata); si salva da solo alla chiusura; caselle spuntabili con un tocco, le fatte scendono in fondo; Invio su voce vuota esce dall'elenco; incolla solo testo; foto ridotte a 1600 px. Da fare: menu «Modifica come Markdown / HTML» e diagrammi mermaid.
- R-IMP-12 Keep da Drive (2026-12-04): un solo selettore per documenti e zip insieme; il token di Google si riusa finché vale (un'ora), «Usa un altro account Google» per cambiare.
- R-UI-07 Elenco delle note (2026-12-04, richiesta: «non posso aprire né eliminare le note»): tocco = apri e modifica (stessa finestra di Nuova nota, titolo e testo); scorrimento verso sinistra oltre il 35% = elimina; «Elimina» anche nella nota e tasto Canc; niente conferma ma «Annulla» nell'avviso. Il vero editor (formattazione, allegati) resta da proporre (TODO).
- R-UI-06 Il selettore di Google Drive si apre davanti: prima si chiude la finestra di Sumi, poi si riapre se si annulla.
- R-IMP-00 Evernote: file `.enex` (un file = un taccuino), con testo formattato, liste e caselle, etichette, date e allegati collegati al punto giusto del testo.
- R-IMP-01 Google Keep: import dello zip di Google Takeout (JSON + allegati), con etichette, colori e liste. Keep non ha API pubbliche per account personali: niente scrittura su Keep.
- R-IMP-02 Note di Apple: import di file `.txt`/`.md`/`.html` (esportati o salvati con un Comando rapido di iOS); export in `.md` reimportabile. Nessuna API web per iCloud Note.
- R-IMP-03 Import con anteprima e conteggio; nessun doppione (stesso titolo + testo).
- R-IMP-05 Dove: al primo avvio (nessuna nota) la schermata principale propone Evernote, Keep e Note di Apple, con «Come esporto le note?»; poi «Importa note» nelle Impostazioni (proposta P1, 2026-12-01).
- R-IMP-06 Prima di salvare: anteprima con il numero di note per provenienza e taccuino, gruppi da togliere, doppioni e file scartati; poi «Importa N note» (proposta P4).
- R-IMP-04 Si possono scegliere più file insieme, anche `.zip`; i file non riconosciuti si elencano senza bloccare il resto. Tutto avviene sul dispositivo (logica in `js/logic/import/`).

## PRI — Privacy
- R-PRI-01 I dati restano sul dispositivo e sul cloud scelto dall'utente; nessun server nostro. (R20)
- R-PRI-02 Token di accesso solo in locale, revocabili da Impostazioni → «Scollega». (R14)

## APP — Installazione
- R-APP-01 Installabile come PWA, funziona offline dopo il primo caricamento. (R05, R06)
- R-APP-02 Si aggiorna da sola quando esce una nuova versione. (R06)

## UI
- R-UI-01 Temi chiaro, scuro, alto contrasto, daltonici; contrasto AA, bersagli ≥ 44 px. (R09, R10)
- R-UI-05 Palette «Inchiostro e limone» con azzurro pastello: fondo limone chiarissimo, pulsanti blu inchiostro, riquadri azzurri; di notte blu inchiostro con pulsanti limone (proposta P6-A).
- R-UI-02 Sumi commenta le azioni con frasi brevi e gentili (nota salvata, sync fatta, cestino vuoto…), cambia colore con l'umore come le seppie vere. (R01, R02)
- R-UI-03 Schermate: Note (elenco + ricerca), Nota (editor), Taccuini, Sync, Impostazioni. (R12)
- R-UI-04 Musica a tema mare, spenta finché non si accende. (R16)

## I18N
- R-I18N-01 Ogni testo visibile è tradotto in tutte le 42 lingue. (R08)
