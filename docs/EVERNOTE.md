# Evernote in Sumi Note

## Due vie
1. **File `.enex`** (tutti i piani, anche gratis): Evernote sul computer → taccuino → Esporta → ENEX; in Sumi «scegli il file» o «Prendi da Google Drive». Logica: `js/logic/import/evernote.js`.
2. **Accesso diretto** (2026-12-04): l'API classica (EDAM, OAuth 1.0a, chiavi su richiesta) è **deprecata**. Evernote offre un accesso ufficiale nuovo, il **server MCP** `https://mcp.evernote.com/mcp` con **OAuth 2.0 + registrazione automatica dell'app** (RFC 7591, nessuna chiave da chiedere). Secondo fonti non ufficiali è in beta e **solo per i piani a pagamento**: per i piani gratuiti resta la via 1.

## Come funziona l'accesso diretto
- Metadati: `https://mcp.evernote.com/.well-known/oauth-protected-resource` → server `https://accounts.evernote.com` (`/auth/register`, `/auth/authorize`, `/auth/token`, `/auth/revoke`), PKCE S256, client pubblico (`token_endpoint_auth_method: none`), ambiti `read create write delete` (Sumi chiede solo `read`).
- Evernote **non accetta chiamate dirette dalle pagine web** (niente CORS su `/mcp` e `/auth/register`): passano dal **ponte** `worker/` (Cloudflare Worker), che inoltra solo verso quei 4 indirizzi, senza segreti, senza salvare né leggere niente.
- App: `js/import/evernote.js` (registrazione per dispositivo, accesso, sessione MCP, `search_notes` → `get_note` → `get_attachment`), logica testata in `js/logic/import/evernote-mcp.js`. Gli argomenti degli strumenti si adattano allo schema letto da `tools/list`.
- Se qualcosa non torna, nella guida c'è «Copia i dettagli tecnici»: nomi e tipi dei campi delle risposte, **senza** il testo delle note.

## Piano gratuito (verificato il 2026-12-04)
Evernote apre il server MCP solo ai **piani a pagamento**: con il piano gratuito la pagina di autorizzazione si ferma su «MCP è disponibile nei piani a pagamento» e non torna all'app. Per questo:
- la guida di Evernote parte dal **file .enex**; «Collega Evernote (piani a pagamento)» è il pulsante secondario;
- se si torna nell'app senza risposta (dopo più di 3 s), `evernote.finish()` restituisce `"blocked"`: avviso e guida del file .enex; il segnale resta (`planBlocked()`) finché un collegamento riesce. Test: `tests/evernote-return.test.mjs`.

## Da fare una volta (ponte)
1. **Token Cloudflare** già configurato: [crea il token](https://dash.cloudflare.com/profile/api-tokens?permissionGroupKeys=%5B%7B%22key%22%3A%22workers_scripts%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22account_settings%22%2C%22type%22%3A%22read%22%7D%5D&accountId=%2A&zoneId=all&name=sumi-note) (Workers Scripts Edit + Account Settings Read) → *Continua al riepilogo* → *Crea token*.
2. **Un solo secret del repo**: `CLOUDFLARE_API_TOKEN` (*Settings › Secrets and variables › Actions*). L'account lo trova `tools/cf-worker.mjs` (`CLOUDFLARE_ACCOUNT_ID` serve solo con più account).
3. **Pubblica**: *Actions › Ponte Evernote › Run workflow* (parte anche da solo a ogni modifica di `worker/`). Alla fine ripubblica il sito.
4. **Indirizzo del ponte**: `pages.yml` lo chiede a Cloudflare col token e lo scrive in `js/config.js` (la variabile `EVERNOTE_PROXY_URL`, se c'è, vince); senza ponte l'app propone solo il file `.enex`.
