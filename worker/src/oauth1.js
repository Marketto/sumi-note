// OAuth 1.0a (RFC 5849) con firma HMAC-SHA1, come lo vuole Evernote. Funzioni pure su WebCrypto (Worker e Node).
export const enc = s => encodeURIComponent(s).replace(/[!'()*]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase());

const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));

/** Stringa base della firma (RFC 5849 §3.4.1). params: tutti i parametri oauth_* e della query, senza oauth_signature. */
export function baseString(method, url, params) {
  const u = new URL(url);
  const all = [...u.searchParams, ...Object.entries(params)].map(([k, v]) => [enc(k), enc(v)]);
  all.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
  return [method.toUpperCase(), enc(`${u.protocol}//${u.host}${u.pathname}`), enc(all.map(([k, v]) => `${k}=${v}`).join("&"))].join("&");
}

export async function sign(base, consumerSecret, tokenSecret = "") {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(`${enc(consumerSecret)}&${enc(tokenSecret)}`), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  return b64(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(base)));
}

/** Parametri oauth_* firmati, pronti per la query string. */
export async function signedParams({ method = "GET", url, consumerKey, consumerSecret, token = "", tokenSecret = "", extra = {}, nonce, timestamp }) {
  const p = {
    oauth_consumer_key: consumerKey,
    oauth_nonce: nonce ?? crypto.randomUUID().replace(/-/g, ""),
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: String(timestamp ?? Math.floor(Date.now() / 1000)),
    oauth_version: "1.0",
    ...(token ? { oauth_token: token } : {}),
    ...extra,
  };
  p.oauth_signature = await sign(baseString(method, url, p), consumerSecret, tokenSecret);
  return p;
}

// Il segreto temporaneo della richiesta viaggia cifrato nell'indirizzo di ritorno (niente archivio sul server).
async function aesKey(secret) {
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("sumi-note:" + secret));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
const b64u = u => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));

export async function seal(text, secret) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(secret), new TextEncoder().encode(JSON.stringify({ t: text, at: Date.now() }))));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
  return b64u(out);
}
/** Restituisce il testo, oppure null se manomesso o più vecchio di maxAge ms. */
export async function unseal(s, secret, maxAge = 15 * 60_000) {
  try {
    const u = unb64u(s);
    const j = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: u.slice(0, 12) }, await aesKey(secret), u.slice(12))));
    return Date.now() - j.at <= maxAge ? j.t : null;
  } catch { return null; }
}
