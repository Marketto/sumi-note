// R18: esporta e importa tutte le note da file (copia di sicurezza, passaggio a un altro dispositivo). Logica pura.
// Gli allegati (byte) vanno nel JSON in base64.
const toB64 = u => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const fromB64 = s => { const b = atob(s); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };

export function makeBackup(appId, version, notes, now = new Date()) {
  const data = { notes: notes.map(n => ({ ...n, attachments: (n.attachments || []).map(a => ({ name: a.name, mime: a.mime, b64: toB64(a.bytes) })) })) };
  return JSON.stringify({ app: appId, version, at: now.toISOString(), data });
}

/** Legge un file di backup e restituisce le note. Lancia un errore se non è di quest'app o non è valido. */
export function readBackup(text, appId) {
  let b;
  try { b = JSON.parse(text); } catch { throw new Error("bad-json"); }
  if (!b || b.app !== appId || typeof b.data !== "object" || b.data === null) throw new Error("bad-app");
  const notes = b.data.notes;
  if (!Array.isArray(notes) || !notes.every(n => n && typeof n.id === "string" && typeof n.title === "string" && typeof n.body === "string")) throw new Error("bad-data");
  return notes.map(n => ({ ...n, attachments: (n.attachments || []).map(a => ({ name: String(a.name), mime: String(a.mime || ""), bytes: fromB64(a.b64 || "") })) }));
}
