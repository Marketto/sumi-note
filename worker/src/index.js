// Sumi Note · ponte per Evernote (Cloudflare Worker). Unica eccezione alla regola «niente server» (decisa il 2026-12-03):
// custodisce la chiave segreta di Evernote, fa l'accesso OAuth 1.0a e inoltra le chiamate dell'app all'archivio note di Evernote.
// Non salva niente: nessun archivio, nessun log del contenuto. Il token dell'utente torna all'app nel frammento #, mai in query.
//   GET  /evernote/start?return=<indirizzo app>      → pagina di accesso di Evernote
//   GET  /evernote/callback                          → (da Evernote) scambia il codice e torna all'app con #evernote=…
//   POST /evernote/edam  (X-Edam-Url: https://…evernote.com/shard/…/notestore, corpo Thrift)  → risposta di Evernote
// Variabili: EVERNOTE_HOST (www.evernote.com, o sandbox.evernote.com per le prove), ALLOWED_ORIGIN (https://marketto.github.io)
// Segreti:   EVERNOTE_CONSUMER_KEY, EVERNOTE_CONSUMER_SECRET (da GitHub Actions, mai nel repo)
import { signedParams, seal, unseal } from "./oauth1.js";

const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json", ...h } });
const b64u = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export function allowedReturn(ret, origin) {
  try { const u = new URL(ret); return u.protocol === "https:" && u.origin === origin ? u : null; } catch { return null; }
}
export function allowedNoteStore(url, host) {
  try { const u = new URL(url); return u.protocol === "https:" && (u.host === host || u.host.endsWith(".evernote.com")) && /^\/shard\/[\w-]+\/notestore$/.test(u.pathname) ? u : null; } catch { return null; }
}

async function tokenCall(env, params) {
  const url = `https://${env.EVERNOTE_HOST}/oauth`;
  const p = await signedParams({ url, consumerKey: env.EVERNOTE_CONSUMER_KEY, consumerSecret: env.EVERNOTE_CONSUMER_SECRET, ...params });
  const r = await fetch(`${url}?${new URLSearchParams(p)}`);
  if (!r.ok) throw new Error(`evernote ${r.status}`);
  return new URLSearchParams(await r.text());
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), origin = env.ALLOWED_ORIGIN;
    const cors = { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, X-Edam-Url", "Access-Control-Max-Age": "86400", Vary: "Origin" };
    if (!env.EVERNOTE_CONSUMER_KEY || !env.EVERNOTE_CONSUMER_SECRET) return json({ error: "not-configured" }, 503, cors);
    try {
      if (url.pathname === "/evernote/start" && req.method === "GET") {
        const ret = allowedReturn(url.searchParams.get("return"), origin);
        if (!ret) return json({ error: "bad-return" }, 400);
        const cb = new URL("/evernote/callback", url.origin);
        cb.searchParams.set("return", ret.href);
        // Il segreto temporaneo resta al browser in un cookie cifrato (solo per questo indirizzo, 15 minuti): niente archivio sul server.
        const tmp = await tokenCall(env, { extra: { oauth_callback: cb.href } });
        const token = tmp.get("oauth_token"), secret = tmp.get("oauth_token_secret");
        if (!token || !secret) return json({ error: "evernote" }, 502);
        const sealed = await seal(`${token} ${secret}`, env.EVERNOTE_CONSUMER_SECRET);
        return new Response(null, { status: 302, headers: { Location: `https://${env.EVERNOTE_HOST}/OAuth.action?oauth_token=${encodeURIComponent(token)}`, "Set-Cookie": `en=${sealed}; Path=/evernote/callback; Max-Age=900; HttpOnly; Secure; SameSite=Lax`, "Cache-Control": "no-store" } });
      }
      if (url.pathname === "/evernote/callback" && req.method === "GET") {
        const ret = allowedReturn(url.searchParams.get("return"), origin);
        if (!ret) return json({ error: "bad-return" }, 400);
        const back = frag => new Response(null, { status: 302, headers: { Location: `${ret.origin}${ret.pathname}#${frag}`, "Set-Cookie": "en=; Path=/evernote/callback; Max-Age=0; HttpOnly; Secure; SameSite=Lax", "Cache-Control": "no-store" } });
        const verifier = url.searchParams.get("oauth_verifier"), token = url.searchParams.get("oauth_token");
        if (!verifier || !token) return back("evernote-error=denied");
        const cookie = (req.headers.get("Cookie") || "").match(/(?:^|;\s*)en=([^;]+)/)?.[1];
        const opened = cookie ? await unseal(cookie, env.EVERNOTE_CONSUMER_SECRET) : null;
        const [t, secret] = (opened || "").split(" ");
        if (t !== token || !secret) return back("evernote-error=expired");
        const acc = await tokenCall(env, { token, tokenSecret: secret, extra: { oauth_verifier: verifier } });
        const auth = acc.get("oauth_token"), store = acc.get("edam_noteStoreUrl");
        if (!auth || !store) return back("evernote-error=denied");
        return back("evernote=" + b64u(JSON.stringify({ token: auth, noteStoreUrl: store, expires: Number(acc.get("edam_expires")) || 0 })));
      }
      if (url.pathname === "/evernote/edam") {
        if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
        if (req.method !== "POST" || req.headers.get("Origin") !== origin) return json({ error: "forbidden" }, 403, cors);
        const target = allowedNoteStore(req.headers.get("X-Edam-Url"), env.EVERNOTE_HOST);
        if (!target) return json({ error: "bad-url" }, 400, cors);
        const r = await fetch(target, { method: "POST", headers: { "Content-Type": "application/x-thrift", Accept: "application/x-thrift" }, body: req.body });
        return new Response(r.body, { status: r.status, headers: { ...cors, "Content-Type": "application/x-thrift", "Cache-Control": "no-store" } });
      }
      if (url.pathname === "/") return new Response("Sumi Note · ponte per Evernote", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
      return json({ error: "not-found" }, 404);
    } catch {
      return json({ error: "evernote" }, 502, cors);
    }
  },
};
