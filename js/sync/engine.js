// Motore della sincronizzazione (R-DATI-02…04): per ogni cloud collegato legge l'elenco dei file, fa il piano a tre vie
// (js/logic/sync/plan.js) e lo esegue. I conflitti li decide l'utente (proposta P8, onConflict). Stato per la riga sotto la barra (P5).
import { planSync } from "../logic/sync/plan.js";
import { noteToMd, mdToNote, fileName, attFile, remoteId, noteHash, sameContent } from "../logic/sync/md.js";
import { makeNote } from "../logic/note.js";
import { saved } from "./pkce.js";

/**
 * providers: [dropbox, gdrive]; db: { all, put, del }; extra: { [id]: async ({ db, onConflict }) → changed } (es. note condivise con me); onStatus(s); onConflict({ local, remote, provider }) → "local"|"remote"|"both"; onChange()
 * Stati: { state: "off" } nessun cloud · "syncing" · "ok" (at) · "offline" · "tap" (provider: serve un tocco) · "error" (provider)
 */
export function createSync({ providers, db, onStatus, onConflict, onChange, extra = {} }) {
  let running = null, timer = 0, again = false;
  const active = () => providers.filter(p => p.ready() && p.connected());
  const status = s => { saved.set("status", s); onStatus(s); };

  async function syncOne(p) {
    const stateKey = `state.${p.id}`, base = saved.get(stateKey) || {};
    const save = () => saved.set(stateKey, base);
    const notes = new Map((await db.all()).filter(n => !n.shared).map(n => [n.id, n])); // le condivise con me hanno la loro sincronizzazione (shared.js)
    const remote = new Map();
    for (const f of await p.list()) { const id = remoteId(f.name); if (!remote.has(id)) remote.set(id, { ...f, id }); }
    const plan = planSync([...notes.values()].map(n => ({ id: n.id, hash: noteHash(n) })), [...remote.values()], base);
    let changed = false;

    const upload = async n => {
      const r = remote.get(n.id), name = fileName(n), prev = base[n.id];
      const res = await p.write(name, noteToMd(n), p.renamesInPlace ? r?.ref : undefined);
      if (r && !p.renamesInPlace && r.name.toLowerCase() !== name.toLowerCase()) await p.remove(r.ref);
      const atts = new Set(prev?.atts || []);
      for (const a of n.attachments || []) {
        const file = attFile(n.id, a.name);
        if (atts.has(file) || !a.bytes) continue;
        await p.writeBytes(file, a.bytes, p.renamesInPlace ? await p.findRef(file) : undefined);
        atts.add(file);
      }
      base[n.id] = { rev: res.rev, ref: res.ref, hash: noteHash(n), atts: [...atts] }; save();
    };
    const fetchNote = async r => {
      const n = mdToNote(await p.read(r.ref), r.name), local = notes.get(n.id);
      n.attachments = (await Promise.all(n.attachments.map(async a => {
        const mine = local?.attachments?.find(x => x.name === a.name);
        if (mine?.bytes) return { name: a.name, mime: a.mime, bytes: mine.bytes };
        try { const ref = await p.findRef(a.file); return ref ? { name: a.name, mime: a.mime, bytes: await p.readBytes(ref) } : null; } catch { return null; }
      }))).filter(Boolean);
      return n;
    };
    const keep = async (n, r) => {
      await db.put([n]); notes.set(n.id, n); changed = true;
      base[n.id] = { rev: r.rev, ref: r.ref, hash: noteHash(n), atts: n.attachments.map(a => attFile(n.id, a.name)) }; save();
    };

    for (const id of plan.upload) await upload(notes.get(id));
    for (const id of plan.download) { const r = remote.get(id); await keep(await fetchNote(r), r); }
    for (const id of plan.deleteRemote) { await p.remove(base[id].ref); delete base[id]; save(); }
    if (plan.deleteLocal.length) { await db.del(plan.deleteLocal); plan.deleteLocal.forEach(id => delete base[id]); save(); changed = true; }
    for (const id of plan.conflicts) {
      const r = remote.get(id), theirs = await fetchNote(r), mine = notes.get(id);
      // Uguali nella sostanza (stesso testo, stessi dati): nessuna domanda, si tiene quella del dispositivo.
      if (noteHash(theirs) === noteHash(mine) || sameContent(theirs, mine)) { base[id] = { rev: r.rev, ref: r.ref, hash: noteHash(mine), atts: theirs.attachments.map(a => attFile(id, a.name)) }; save(); continue; }
      const choice = await onConflict({ local: mine, remote: theirs, provider: p });
      if (choice === "remote") await keep(theirs, r);
      else if (choice === "local") await upload(mine);
      else if (choice === "both") {
        const copy = makeNote({ ...theirs, id: undefined, title: `${theirs.title} (${p.name})`, source: theirs.source });
        await db.put([copy]); notes.set(copy.id, copy); changed = true;
        await upload(mine); await upload(copy);
      } // nessuna scelta (finestra chiusa): resta in sospeso, si richiede alla prossima sincronizzazione
    }
    return changed;
  }

  async function run() {
    if (running) { again = true; return running; }
    const list = active();
    if (!list.length) { status({ state: "off" }); return; }
    if (!navigator.onLine) { status({ state: "offline" }); return; }
    running = (async () => {
      status({ state: "syncing" });
      let changed = false, problem = null;
      for (const p of list) {
        if (p.needsTap?.()) { problem ??= { state: "tap", provider: p.id }; continue; }
        try { changed = (await syncOne(p)) || changed; if (extra[p.id]) changed = (await extra[p.id]({ db, onConflict })) || changed; }
        catch (e) {
          if (e.message === "expired") problem ??= { state: "tap", provider: p.id };
          else if (!navigator.onLine || e.message === "network" || e instanceof TypeError) problem ??= { state: "offline" };
          else problem ??= { state: "error", provider: p.id };
        }
      }
      if (changed) onChange();
      status(problem || { state: "ok", at: Date.now() });
    })();
    try { await running; } finally { running = null; if (again) { again = false; schedule(500); } }
  }

  const schedule = (ms = 3000) => { clearTimeout(timer); timer = setTimeout(run, ms); };

  addEventListener("online", () => schedule(500));
  addEventListener("offline", () => active().length && status({ state: "offline" }));
  document.addEventListener("visibilitychange", () => {
    const s = saved.get("status");
    if (!document.hidden && (!s?.at || Date.now() - s.at > 120_000)) schedule(300);
  });
  setInterval(() => { if (!document.hidden) schedule(0); }, 5 * 60_000);

  return {
    run, schedule, active,
    status: () => (active().length ? saved.get("status") || { state: "ok" } : { state: "off" }),
    async disconnect(p) { await p.disconnect(); saved.set(`state.${p.id}`, null); if (!active().length) status({ state: "off" }); },
  };
}

/** Al ritorno dal sito del cloud (?code=…&state=…): completa il collegamento e pulisce l'indirizzo. Restituisce il provider o null. */
export async function finishOAuth(providers) {
  const params = new URLSearchParams(location.search);
  if (!params.has("state")) return null;
  let pending = null;
  try { pending = JSON.parse(sessionStorage.getItem("sumi.oauth")); } catch {}
  const p = providers.find(x => x.id === pending?.provider);
  if (!p) return null; // ritorno di un altro servizio (es. Evernote): non è nostro
  sessionStorage.removeItem("sumi.oauth");
  history.replaceState(null, "", location.pathname + location.hash);
  if (params.get("state") !== pending.state) return null;
  if (params.has("error") || !params.has("code")) throw Object.assign(new Error("denied"), { provider: p });
  await p.finish(params, pending);
  return p;
}
