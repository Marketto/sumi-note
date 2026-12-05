// Condividere le note (proposte 2026-12-05): P1 «Invia una copia» (menu del telefono), P2 collaboratori con Google Drive
// (chi condivide aggiunge persone per email; chi riceve apre il link d'invito), P3 link in sola lettura (file pubblico su Drive).
import { t, lang } from "./i18n.js";
import { toast } from "./ui.js";
import { CONFIG } from "./config.js";
import { share } from "./sync/gdrive.js";
import { dbxShare } from "./sync/dropbox.js";
import { saved } from "./sync/pkce.js";
import { attFile } from "./logic/sync/md.js";
import { shareText, inviteLink, viewLink, shareParams, makeBundle, readBundle, bundleName, isEmail } from "./logic/share.js";
import { markdownToHtml } from "./logic/md-render.js";
import { sanitizeHtml } from "./sanitize.js";
import { makeNote } from "./logic/note.js";
import { pickSharedFromDrive, drivePickerReady } from "./import/drive-picker.js";
import { acceptShared } from "./sync/shared.js";

const $ = s => document.querySelector(s);
const b64 = u => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

/** notes(): note attuali; save(note): salva; sync: { run, gdriveOn, gdriveTap, resumeGdrive }; db: { put, del }; reload(); setView(v). */
export function setupShare({ notes, save, sync, db, reload, setView, track = () => {} }) {
  const dlg = $("#shareDlg");
  let cur = null;
  const find = id => notes().find(n => n.id === id);

  // Token di Google valido (dopo un'ora serve un tocco: siamo dentro un clic).
  async function google() {
    if (!sync.gdriveOn()) throw new Error("no-google");
    if (sync.gdriveTap()) await sync.resumeGdrive();
  }
  /** Riferimenti nel mio Drive: { ref, atts: [ref…] } dopo una sincronizzazione (la nota deve essere già nel cloud). */
  async function refs(n) {
    await sync.run();
    const ref = (saved.get("state.gdrive") || {})[n.id]?.ref;
    if (!ref) throw new Error("not-synced");
    const atts = [];
    for (const a of n.attachments || []) { const r = await share.findRef(attFile(n.id, a.name)); if (r) atts.push(r); }
    return { ref, atts };
  }
  const fail = e => toast(t({ "no-google": "share.noGoogle", "not-synced": "share.notSynced", expired: "share.expired", "dropbox-scope": "share.dbxScope" }[e?.message] || "share.fail"));

  // ---- P1: Invia una copia ----
  async function sendCopy(n) {
    const text = shareText(n);
    const files = (n.attachments || []).filter(a => a.bytes && /^image\//.test(a.mime)).map(a => new File([a.bytes], a.name, { type: a.mime }));
    try {
      if (navigator.share) {
        const data = { title: n.title || t("note.untitled"), text };
        if (files.length && navigator.canShare?.({ files })) data.files = files;
        await navigator.share(data);
      } else { await navigator.clipboard.writeText(text); toast(t("share.copied")); }
      track("share-copy");
    } catch (e) { if (e?.name !== "AbortError") { try { await navigator.clipboard.writeText(text); toast(t("share.copied")); } catch { toast(t("share.fail")); } } }
  }

  // ---- P2: persone con accesso ----
  async function paintPeople() {
    const n = find(cur), ul = $("#sharePeople");
    ul.replaceChildren();
    const mine = !n.shared;
    $("#shareAddForm").hidden = !mine; $("#sharePeopleNote").hidden = !mine;
    $("#shareFrom").hidden = mine; $("#shareLeave").hidden = mine;
    if (!mine) { $("#shareFrom").textContent = t("share.from", { owner: n.shared.owner || "Google Drive" }); return; }
    const people = n.sharedWith || [];
    ul.replaceChildren(...people.map(email => {
      const li = document.createElement("li");
      const del = Object.assign(document.createElement("button"), { type: "button", className: "icon-btn", onclick: () => removePerson(email) });
      del.setAttribute("aria-label", t("share.remove", { email }));
      del.append(Object.assign(document.createElement("i"), { className: "ic ic-close", ariaHidden: "true" }));
      li.append(Object.assign(document.createElement("span"), { className: "av", textContent: email[0].toUpperCase(), ariaHidden: "true" }),
        Object.assign(document.createElement("span"), { className: "who", textContent: email }), del);
      return li;
    }));
  }
  async function addPerson(email) {
    const n = find(cur);
    try {
      await google();
      const { ref, atts } = await refs(n);
      await share.add(ref, email, t("share.mail", { title: n.title || t("note.untitled"), link: inviteLink([ref, ...atts]) }), true);
      for (const a of atts) await share.add(a, email, "", false);
      await save({ ...find(cur), sharedWith: [...new Set([...(find(cur).sharedWith || []), email])], updated: Date.now() });
      toast(t("share.added", { email })); track("share-person");
      $("#shareEmail").value = ""; paintPeople();
    } catch (e) { fail(e); }
  }
  async function removePerson(email) {
    const n = find(cur);
    try {
      await google();
      const { ref, atts } = await refs(n);
      for (const r of [ref, ...atts]) await share.removeEmail(r, email);
      await save({ ...find(cur), sharedWith: (find(cur).sharedWith || []).filter(x => x !== email), updated: Date.now() });
      paintPeople();
    } catch (e) { fail(e); }
  }
  $("#shareAddForm").addEventListener("submit", e => {
    e.preventDefault();
    const email = $("#shareEmail").value.trim();
    if (!isEmail(email)) { toast(t("share.badEmail")); return; }
    addPerson(email);
  });
  $("#shareLeave").onclick = async () => { const n = find(cur); dlg.close(); await db.del([n.id]); await reload(); toast(t("share.left")); };

  // ---- P3: link in sola lettura ----
  // Google Drive se collegato (file pubblico letto con la chiave API), altrimenti Dropbox (link condiviso letto tramite il ponte).
  const linkWith = () => (sync.gdriveOn() && CONFIG.googleApiKey ? "gdrive" : sync.dropboxOn?.() && CONFIG.evernoteProxy ? "dropbox" : null);
  const isDbx = link => String(link).startsWith("d:");
  function paintLink() {
    const n = find(cur), on = !!n.link;
    $("#shareLinkUrl").hidden = !on; $("#shareLinkUrl").textContent = on ? viewLink(n.link) : "";
    $("#shareLinkMake").hidden = on; $("#shareLinkCopy").hidden = !on; $("#shareLinkDel").hidden = !on;
  }
  /** Scrive (o riscrive) il pacchetto pubblico della nota; restituisce il valore di note.link. */
  async function writeBundle(n, via = n.link ? (isDbx(n.link) ? "dropbox" : "gdrive") : linkWith()) {
    const bytes = new TextEncoder().encode(makeBundle(n, b64));
    if (via === "dropbox") { await dbxShare.write(bundleName(n.id), bytes); return n.link || "d:" + await dbxShare.link(bundleName(n.id)); }
    const ref = n.link || await share.findRef(bundleName(n.id));
    return (await share.write(bundleName(n.id), bytes, ref || undefined)).ref;
  }
  $("#shareLinkMake").onclick = async () => {
    try {
      const via = linkWith();
      if (via === "gdrive") await google();
      const link = await writeBundle(find(cur), via);
      if (via === "gdrive") await share.setPublic(link, true);
      await save({ ...find(cur), link, updated: Date.now() });
      paintLink(); track("share-link");
      try { await navigator.clipboard.writeText(viewLink(link)); toast(t("share.linkCopied")); } catch {}
    } catch (e) { fail(e); }
  };
  $("#shareLinkCopy").onclick = async () => { try { await navigator.clipboard.writeText(viewLink(find(cur).link)); toast(t("share.linkCopied")); } catch { toast(t("share.fail")); } };
  $("#shareLinkDel").onclick = async () => {
    try {
      const n = find(cur);
      if (isDbx(n.link)) { await dbxShare.unlink(n.link.slice(2)); await dbxShare.remove(bundleName(n.id)); }
      else { await google(); await share.setPublic(n.link, false); }
      await save({ ...n, link: "", updated: Date.now() });
      paintLink();
    } catch (e) { fail(e); }
  };

  $("#shareCopy").onclick = () => sendCopy(find(cur));
  $("#shareClose").onclick = () => dlg.close();

  /** Apre la finestra Condividi per una nota salvata. */
  function open(id) {
    cur = id;
    const n = find(id); if (!n) return;
    $("#shareT").textContent = t("share.titleOf", { title: n.title || t("note.untitled") });
    const g = sync.gdriveOn(), l = !n.shared && (!!n.link || !!linkWith());
    $("#sharePeopleBox").hidden = !g; $("#shareLinkBox").hidden = !l;
    $("#shareNoGoogle").hidden = g;
    if (g) paintPeople();
    if (l) paintLink();
    dlg.showModal();
  }

  /** Dopo un salvataggio: se la nota ha un link, il pacchetto pubblico si aggiorna (senza disturbare). */
  async function refreshLink(n) {
    if (!n?.link || (isDbx(n.link) ? !sync.dropboxOn?.() : !sync.gdriveOn() || sync.gdriveTap())) return;
    try { await writeBundle(n); } catch { /* riprova al prossimo salvataggio */ }
  }

  // ---- Chi riceve: link d'invito e note condivise con me ----
  async function acceptFrom(ids) {
    try {
      await google();
      const picked = await pickSharedFromDrive(lang(), ids);
      if (!picked) return;
      const n = await acceptShared(picked, db);
      if (!n) { toast(t("share.noNote")); return; }
      await reload(); setView("shared"); toast(t("share.accepted", { title: n.title || t("note.untitled") })); track("share-accept");
    } catch (e) { fail(e); }
  }
  function inviteDialog(ids) {
    const d = $("#inviteDlg"), g = sync.gdriveOn() && drivePickerReady();
    $("#inviteTxt").textContent = t(g ? "share.inviteTxt" : "share.inviteNoGoogle");
    $("#inviteGo").textContent = t(g ? "share.inviteGo" : "share.inviteConnect");
    $("#inviteGo").onclick = () => {
      d.close();
      if (g) acceptFrom(ids);
      else { sessionStorage.setItem("sumi.invite", ids.join(",")); $("#settingsBtn")?.click(); document.querySelector("#syncSet")?.scrollIntoView(); }
    };
    $("#inviteNo").onclick = () => d.close();
    d.showModal();
  }

  // ---- Link in sola lettura: vista per chi lo apre ----
  async function viewShared(v) {
    const d = $("#viewDlg"), urls = [];
    try {
      const r = await fetch(v.provider === "dropbox"
        ? `${CONFIG.evernoteProxy}/dropbox?url=${encodeURIComponent(v.url)}`
        : `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(v.id)}?alt=media&key=${encodeURIComponent(CONFIG.googleApiKey)}`);
      if (!r.ok) throw new Error(String(r.status));
      const b = readBundle(await r.text(), unb64);
      const img = name => { const a = b.attachments.find(x => x.name === name); if (!a) return ""; const u = URL.createObjectURL(new Blob([a.bytes], { type: a.mime })); urls.push(u); return u; };
      $("#viewT").textContent = b.title || t("note.untitled");
      $("#viewBody").innerHTML = b.format === "html" ? sanitizeHtml(b.body, { img }) : markdownToHtml(b.body, { img });
      d.querySelector(".ed").dataset.color = b.color;
      $("#viewSave").onclick = async () => { await save(makeNote({ ...b, source: "sumi" })); d.close(); toast(t("share.viewSaved")); };
      $("#viewClose").onclick = () => d.close();
      d.addEventListener("close", () => urls.forEach(u => URL.revokeObjectURL(u)), { once: true });
      d.showModal();
    } catch { toast(t("share.viewFail")); }
  }

  /** All'avvio: ?condivisa=… (invito) o ?nota=… (link). */
  function start() {
    const p = shareParams(location.search);
    const pending = sessionStorage.getItem("sumi.invite");
    if (p) history.replaceState(null, "", location.pathname + location.hash);
    if (p?.view) viewShared(p.view);
    else if (p?.invite) inviteDialog(p.invite);
    else if (pending && sync.gdriveOn()) { sessionStorage.removeItem("sumi.invite"); inviteDialog(pending.split(",")); }
  }

  return { open, refreshLink, start, addShared: () => acceptFrom(null) };
}
