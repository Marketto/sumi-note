// Condivisione delle note (proposte 2026-12-05: P1 copia, P2 collaboratori, P3 link in sola lettura). Logica pura, testata.
import { htmlToMarkdown } from "./import/html-md.js";

const APP = "https://marketto.github.io/sumi-note/";

/** Testo semplice da mandare con «Invia una copia»: caselle ☐/☑, elenchi •, niente segni Markdown né link agli allegati. */
export function shareText(n) {
  const md = n.format === "html" ? htmlToMarkdown(n.body || "") : String(n.body || "");
  const body = md
    .replace(/^```\w*\n([\s\S]*?)```/gm, "$1")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, t, u) => (/^att:/.test(u) ? t : `${t} (${u})`))
    .replace(/^(\s*)[-*+]\s+\[[xX]\]\s+/gm, "$1☑ ").replace(/^(\s*)[-*+]\s+\[ \]\s+/gm, "$1☐ ")
    .replace(/^(\s*)[-*+]\s+/gm, "$1• ")
    .replace(/^#{1,6}\s+/gm, "").replace(/^>\s?/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1").replace(/(^|\W)[_*]([^_*]+)[_*](?=\W|$)/g, "$1$2").replace(/~~([^~]+)~~/g, "$1").replace(/`([^`]+)`/g, "$1")
    .replace(/\n{3,}/g, "\n\n").trim();
  return [n.title, body].filter(Boolean).join("\n\n");
}

/** Link d'invito (P2): apre Sumi e il selettore di Google sui file della nota (testo + allegati). */
export const inviteLink = ids => `${APP}?condivisa=${ids.map(encodeURIComponent).join(",")}`;
// Link in sola lettura (P3): il file pubblico con la nota impacchettata.
// note.link: id del file su Google Drive, oppure «d:» + link condiviso di Dropbox (letto tramite il ponte su Cloudflare).
const b64url = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = s => decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))));
export const viewLink = link => `${APP}?nota=${String(link).startsWith("d:") ? "d." + b64url(link.slice(2)) : encodeURIComponent(link)}`;
/** Valore di ?nota= → { provider: "gdrive", id } | { provider: "dropbox", url } | null. */
export function viewTarget(v) {
  if (/^[\w-]{10,200}$/.test(v) && !v.startsWith("d.")) return { provider: "gdrive", id: v };
  const m = /^d\.([\w-]{20,2000})$/.exec(v);
  if (!m) return null;
  try { const url = unb64url(m[1]); return /^https:\/\/www\.dropbox\.com\/scl\/fi\//.test(url) ? { provider: "dropbox", url } : null; } catch { return null; }
}

/** Parametri d'avvio: { invite: [id…] } oppure { view: id } oppure null. */
export function shareParams(search) {
  const p = new URLSearchParams(search);
  const safe = s => /^[\w-]{10,200}$/.test(s);
  const inv = (p.get("condivisa") || "").split(",").filter(safe);
  if (inv.length) return { invite: inv.slice(0, 50) };
  const v = viewTarget(p.get("nota") || "");
  return v ? { view: v } : null;
}

/** Nome dell'allegato dal nome del suo file nel cloud («id~nome»). */
export const attName = file => String(file).split("~").slice(1).join("~") || String(file);

/** Nota impacchettata per il link in sola lettura: un solo file JSON con testo e foto (base64). */
export function makeBundle(n, b64) {
  return JSON.stringify({ sumi: 1, title: n.title || "", body: n.body || "", format: n.format === "html" ? "html" : "", color: n.color || "",
    attachments: (n.attachments || []).filter(a => a.bytes && /^image\//.test(a.mime)).map(a => ({ name: a.name, mime: a.mime, data: b64(a.bytes) })) });
}
export function readBundle(text, unb64) {
  const j = JSON.parse(text);
  if (j?.sumi !== 1 || typeof j.body !== "string") throw new Error("bundle");
  return { title: String(j.title || ""), body: j.body, format: j.format === "html" ? "html" : "", color: String(j.color || ""),
    attachments: (Array.isArray(j.attachments) ? j.attachments : []).filter(a => typeof a?.data === "string" && /^image\/(png|jpe?g|gif|webp)$/.test(a.mime)).map(a => ({ name: String(a.name), mime: a.mime, bytes: unb64(a.data) })) };
}
export const bundleName = id => `condivisa-${id}.json`;

/** Indirizzo email plausibile (il controllo vero lo fa Google). */
export const isEmail = s => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s).trim());
