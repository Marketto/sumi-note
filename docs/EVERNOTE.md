# Evernote in Sumi Note

## Due vie
1. **File `.enex`** (tutti i piani, anche gratis): Evernote sul computer → taccuino → Esporta → ENEX; in Sumi «scegli il file» o «Prendi da Google Drive». Logica: `js/logic/import/evernote.js`.
2. **Accesso diretto** (2026-12-04): l'API classica (EDAM, OAuth 1.0a, chiavi su richiesta) è **deprecata**. Evernote offre un accesso ufficiale nuovo, il **server MCP** `https://mcp.evernote.com/mcp` con **OAuth 2.0 + registrazione automatica dell'app** (RFC 7591, nessuna chiave da chiedere). Secondo fonti non ufficiali è in beta e **solo per i piani a pagamento**: per i piani gratuiti resta la via 1.

## Come funziona l'accesso diretto
- Metadati: `https://mcp.evernote.com/.well-known/oauth-protected-resource` → server `https://accounts.evernote.com` (`/auth/register`, `/auth/authorize`, `/auth/token`, `/auth/revoke`), PKCE S256, client pubblico (`token_endpoint_auth_method: none`), ambiti `read create write delete` (Sumi chiede solo `read`).
- Evernote **non accetta chiamate dirette dalle pagine web** (niente CORS su `/mcp` e `/auth/register`): passano dal **ponte** `worker/` (Cloudflare Worker), che inoltra solo verso quei 4 indirizzi, senza segreti, senza salvare né leggere niente.
- App: `js/import/evernote.js` (registrazione per dispositivo, accesso, sessione MCP, `search_notes` → `get_note` → `get_attachment`), logica testata in `js/logic/import/evernote-mcp.js`. Gli argomenti degli strumenti si adattano allo schema letto da `tools/list`.
- Se qualcosa non torna, nella guida c'è «Copia i dettagli tecnici»: nomi e tipi dei campi delle risposte, **senza** il testo delle note.

## Da fare una volta (ponte)
1. **Cloudflare**: account gratuito; *My Profile › API Tokens › Create Token* con il modello **Edit Cloudflare Workers**; annota l'*Account ID* (barra laterale di *Workers & Pages*).
2. **Segreti del repo** (*Settings › Secrets and variables › Actions › Secrets*): `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.
3. **Pubblica**: *Actions › Ponte Evernote › Run workflow* (parte anche da solo a ogni modifica di `worker/`). Indirizzo: `https://sumi-note-evernote.<sottodominio>.workers.dev`.
4. **Variabile del repo** `EVERNOTE_PROXY_URL` con quell'indirizzo: `pages.yml` lo scrive in `js/config.js`; senza, l'app propone solo il file `.enex`.
