// Sumi Note · ponte per Evernote (Cloudflare Worker). Unica eccezione alla regola «niente server» (2026-12-03, rivista il 2026-12-04):
// l'accesso ufficiale di Evernote (server MCP + OAuth 2.0) non accetta chiamate dirette dalle pagine web (niente CORS),
// quindi il ponte inoltra le richieste dell'app SOLO verso gli indirizzi qui sotto. Nessuna chiave, nessun segreto, nessun archivio,
// nessun log del contenuto. Il token dell'utente passa nell'intestazione Authorization e non viene letto né salvato.
//   /proxy?url=<indirizzo consentito>   (GET, POST, DELETE, OPTIONS)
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
