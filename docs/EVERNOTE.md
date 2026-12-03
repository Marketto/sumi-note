# Ponte per Evernote (worker/)

Evernote non ha un accesso possibile da una pagina web senza server (OAuth 1.0a con chiave segreta, chiamate senza CORS).
Per l'import diretto c'è quindi un piccolo **Cloudflare Worker**, unica eccezione alla regola R20 (decisa il 2026-12-03):
custodisce la chiave segreta, fa l'accesso e inoltra le chiamate dell'app a Evernote. **Non salva niente**: nessun archivio,
nessun log del contenuto; il token dell'utente torna all'app nel frammento `#` dell'indirizzo e resta sul dispositivo.

## Pezzi
- `worker/src/index.js` — `/evernote/start`, `/evernote/callback`, `/evernote/edam` (inoltro solo verso `*.evernote.com/shard/…/notestore`, solo dall'origine dell'app).
- `worker/src/oauth1.js` — firma HMAC-SHA1 e segreto temporaneo cifrato in un cookie (15 minuti). Test: `tests/worker.test.mjs`.
- `worker/wrangler.toml` — nome `sumi-note-evernote`, `EVERNOTE_HOST` (`sandbox.evernote.com` per le prove), `ALLOWED_ORIGIN`.
- `.github/workflows/worker.yml` — test e pubblicazione a ogni push in `worker/` o a mano (*Actions › Ponte Evernote › Run workflow*). Senza segreti non pubblica e lo dice.

## Da fare una volta
1. **Chiave Evernote**: richiesta su https://dev.evernote.com (modulo, revisione manuale ~5 giorni lavorativi). Arrivano *consumer key* e *consumer secret*, attivi prima solo nel sandbox: per gli account veri va chiesta l'attivazione in produzione.
2. **Cloudflare**: account gratuito; *My Profile › API Tokens › Create Token* con il modello **Edit Cloudflare Workers**; annota anche l'*Account ID*.
3. **Segreti del repo** (*Settings › Secrets and variables › Actions › Secrets*): `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `EVERNOTE_CONSUMER_KEY`, `EVERNOTE_CONSUMER_SECRET`.
4. **Pubblica**: *Actions › Ponte Evernote › Run workflow*. L'indirizzo è `https://sumi-note-evernote.<sottodominio>.workers.dev`.
5. **Variabile del repo** `EVERNOTE_PROXY_URL` con quell'indirizzo (*Variables*): `pages.yml` lo scrive in `js/config.js`; senza, l'app non mostra «Collega Evernote».

## Privacy
Quando l'import diretto sarà attivo, privacy e condizioni (42 lingue) devono dire che le note di Evernote passano dal ponte senza essere salvate.
