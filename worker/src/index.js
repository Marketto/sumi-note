// Sumi Note · ponte per Evernote e per i link di Dropbox (Cloudflare Worker). Unica eccezione alla regola «niente server» (2026-12-03, rivista il 2026-12-04):
// l'accesso ufficiale di Evernote (server MCP + OAuth 2.0) non accetta chiamate dirette dalle pagine web (niente CORS),
// quindi il ponte inoltra le richieste dell'app SOLO verso gli indirizzi qui sotto. Nessuna chiave, nessun segreto, nessun archivio,
// nessun log del contenuto. Il token dell'utente passa nell'intestazione Authorization e non viene letto né salvato.
//   /proxy?url=<indirizzo consentito>   (GET, POST, DELETE, OPTIONS)
//   /dropbox?url=<link condiviso di Dropbox>   (GET) — link in sola lettura delle note (2026-12-05): Dropbox non permette
//   alle pagine web di leggere i file dei link condivisi (niente CORS); il ponte scarica il file pubblico (dl=1, il modo
//   documentato per scaricare da un link) e lo restituisce all'app. Solo link www.dropbox.com/scl/fi/…, al massimo 20 MB.
// Variabile: ALLOWED_ORIGIN (https://marketto.github.io)
export const TARGETS = [
  "https://mcp.evernote.com/mcp",
  "https://accounts.evernote.com/auth/register",
  "https://accounts.evernote.com/auth/token",
  "https://accounts.evernote.com/auth/revoke",
];
const PASS_REQ = ["authorization", "content-type", "accept", "mcp-session-id", "mcp-protocol-version", "last-event-id"];
const PASS_RES = ["content-type", "mcp-session-id", "www-authenticate", "retry-after"];

export const allowedTarget = u => (TARGETS.includes(String(u)) ? String(u) : null);

/** Link condiviso di Dropbox accettato → indirizzo di download (dl=1), altrimenti null. */
export function dropboxLink(u) {
  let x;
  try { x = new URL(String(u)); } catch { return null; }
  if (x.protocol !== "https:" || x.hostname !== "www.dropbox.com" || !/^\/scl\/fi\/[\w-]+\/[^/]+$/.test(x.pathname) || x.username || x.password || x.port) return null;
  const rlkey = x.searchParams.get("rlkey");
  if (!rlkey || !/^[\w-]+$/.test(rlkey)) return null;
  return `https://www.dropbox.com${x.pathname}?rlkey=${rlkey}&dl=1`;
}
const MAX = 20 * 1024 * 1024;

export default {
  async fetch(req, env) {
    const url = new URL(req.url), origin = env.ALLOWED_ORIGIN;
    const cors = {
      "Access-Control-Allow-Origin": origin, Vary: "Origin",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID",
      "Access-Control-Expose-Headers": "Mcp-Session-Id, WWW-Authenticate, Retry-After",
      "Access-Control-Max-Age": "86400",
    };
    if (url.pathname === "/") return new Response("Sumi Note · ponte per Evernote", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
    if (url.pathname === "/dropbox") {
      const c = { "Access-Control-Allow-Origin": origin, Vary: "Origin" };
      if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...c, "Access-Control-Allow-Methods": "GET, OPTIONS" } });
      if (req.headers.get("Origin") !== origin) return new Response("forbidden", { status: 403, headers: c });
      const link = req.method === "GET" && dropboxLink(url.searchParams.get("url"));
      if (!link) return new Response("bad request", { status: 400, headers: c });
      try {
        const r = await fetch(link, { redirect: "follow" });
        if (!r.ok) return new Response("not found", { status: r.status === 404 ? 404 : 502, headers: c });
        if (Number(r.headers.get("content-length") || 0) > MAX) return new Response("too large", { status: 413, headers: c });
        return new Response(r.body, { status: 200, headers: { ...c, "Content-Type": "application/octet-stream", "Cache-Control": "no-store" } });
      } catch { return new Response("upstream", { status: 502, headers: c }); }
    }
    if (url.pathname !== "/proxy") return new Response("not found", { status: 404 });
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (req.headers.get("Origin") !== origin) return new Response("forbidden", { status: 403, headers: cors });
    const target = allowedTarget(url.searchParams.get("url"));
    if (!target || !["GET", "POST", "DELETE"].includes(req.method)) return new Response("bad request", { status: 400, headers: cors });
    const headers = new Headers();
    for (const h of PASS_REQ) { const v = req.headers.get(h); if (v) headers.set(h, v); }
    try {
      const r = await fetch(target, { method: req.method, headers, body: req.method === "POST" ? await req.arrayBuffer() : undefined, redirect: "manual" });
      const out = new Headers(cors);
      for (const h of PASS_RES) { const v = r.headers.get(h); if (v) out.set(h, v); }
      out.set("Cache-Control", "no-store");
      return new Response(r.body, { status: r.status, headers: out });
    } catch {
      return new Response("upstream", { status: 502, headers: cors });
    }
  },
};
