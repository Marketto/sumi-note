// Note condivise con me (P2 «collaboratori come Keep», solo Google Drive). Il file della nota è nel Drive di chi l'ha condivisa:
// lo leggo e lo aggiorno direttamente (posso modificarlo); gli allegati li leggo se li ho scelti nel selettore.
// Le note condivise hanno il campo locale `shared` = { file, atts: { nome: id }, version, hash, owner } e non passano dalla
// sincronizzazione normale (non finiscono nel mio cloud). Le foto nuove in una nota condivisa non si possono aggiungere.
import { share } from "./gdrive.js";
import { noteToMd, mdToNote, noteHash, sameContent } from "../logic/sync/md.js";
import { attName } from "../logic/share.js";

const td = new TextDecoder(), te = new TextEncoder();

async function download(file, atts, name = "") {
  const n = mdToNote(td.decode(await share.read(file)), name);
  const attachments = [];
  for (const a of n.attachments) {
    const id = atts[a.name];
    if (!id) continue; // allegato non scelto nel selettore: non lo posso leggere
    try { attachments.push({ name: a.name, mime: a.mime, bytes: await share.read(id) }); } catch {}
  }
  return { ...n, attachments };
}

/** Dopo il selettore: file scelti [{ id, name, mimeType }] → nota condivisa salvata. Restituisce la nota (o null). */
export async function acceptShared(picked, db) {
  const md = picked.find(f => /\.md$/i.test(f.name));
  if (!md) return null;
  const atts = Object.fromEntries(picked.filter(f => f !== md).map(f => [attName(f.name), f.id]));
  const meta = await share.meta(md.id);
  const n = await download(md.id, atts, md.name);
  const note = { ...n, shared: { file: md.id, atts, version: meta.version, owner: meta.owner, hash: "" } };
  note.shared.hash = noteHash(note);
  await db.put([note]);
  return note;
}

/** Sincronizza le note condivise con me. onConflict come la sincronizzazione normale; onGone(nota) se l'autore l'ha tolta. */
export async function syncShared({ db, onConflict, onGone = () => {} }) {
  let changed = false;
  for (const mine of (await db.all()).filter(n => n.shared?.file)) {
    const s = mine.shared;
    let meta;
    try { meta = await share.meta(s.file); } catch (e) { if (e.message === "not-found") { await db.del([mine.id]); onGone(mine); changed = true; continue; } throw e; }
    if (meta.trashed) { await db.del([mine.id]); onGone(mine); changed = true; continue; }
    const remoteChanged = meta.version !== s.version, localChanged = noteHash(mine) !== s.hash;
    const keepRemote = async theirs => { const n = { ...theirs, id: mine.id, shared: { ...s, version: meta.version, owner: meta.owner } }; n.shared.hash = noteHash(n); await db.put([n]); changed = true; };
    const upload = async () => { const version = await share.put(s.file, te.encode(noteToMd(mine))); const n = { ...mine, shared: { ...s, version, owner: meta.owner } }; n.shared.hash = noteHash(n); await db.put([n]); };
    if (remoteChanged && !localChanged) await keepRemote(await download(s.file, s.atts));
    else if (localChanged && !remoteChanged) await upload();
    else if (localChanged && remoteChanged) {
      const theirs = await download(s.file, s.atts);
      if (sameContent(theirs, mine)) { await db.put([{ ...mine, shared: { ...s, version: meta.version, hash: noteHash(mine) } }]); continue; }
      const choice = await onConflict({ local: mine, remote: theirs, provider: { name: meta.owner || "Google Drive" } });
      if (choice === "remote") await keepRemote(theirs);
      else if (choice === "local" || choice === "both") await upload(); // «entrambe»: tengo la mia (la loro resta nel loro Drive)
    }
  }
  return changed;
}
