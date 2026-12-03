// OAuth 2 con PKCE nel browser (nessun segreto): verificatore casuale e sfida SHA-256.
const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export async function pkcePair() {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  return { verifier, challenge };
}
export const randomState = () => b64url(crypto.getRandomValues(new Uint8Array(16)));

// Token e stato di sincronizzazione restano solo su questo dispositivo (privacy, punto 3).
export const saved = {
  get: k => { try { return JSON.parse(localStorage.getItem(`sumi.sync.${k}`)) ?? null; } catch { return null; } },
  set: (k, v) => { try { v == null ? localStorage.removeItem(`sumi.sync.${k}`) : localStorage.setItem(`sumi.sync.${k}`, JSON.stringify(v)); } catch {} },
};
export const appUrl = () => location.origin + location.pathname.replace(/index\.html$/, "");
