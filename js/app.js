// Avvio dell'app: lingue, tema, mascotte, consenso, wizard, strumenti. La logica vive in js/logic/.
import { APP_VERSION } from "./version.js";
import { CONFIG } from "./config.js";
import { t, setLang, chooseLang, preferred, LINGUE, lang } from "./i18n.js";
import { getTheme, setTheme } from "./theme.js";
import { mascotSVG } from "./mascot.js";
import { mountMascot } from "./mascot-live.js";
import { toast } from "./ui.js";
import { share } from "./share.js";
import { setupInstall } from "./install.js";
import { setupUpdates } from "./update.js";
import { STEPS, pick, seen, markSeen, runTour } from "./tour.js";
import { gate, showLegal } from "./legal.js";
import * as usage from "./usage.js";
import * as bg from "./background.js";
import { setMusic, wanted, playing } from "./music.js";
import { allNotes, putNotes, deleteNotes, replaceAll } from "./notes-db.js";
import { makeNote, editNote } from "./logic/note.js";
import { attachNoteList } from "./notes-list.js";
import { setupEditor } from "./editor.js";
import { setupShare } from "./share-ui.js";
import { colorKey } from "./logic/colors.js";
import { notebookTree, tagCounts, filterNotes, splitPath, thumbOf } from "./logic/organize.js";
let view = "all", query = ""; // vista scelta nel menu laterale (P2) e testo cercato
const listUrls = []; // foto di sfondo mostrate nell'elenco (liberate a ogni ridisegno)
import { makeBackup, readBackup } from "./logic/backup.js";
import { setupImport } from "./import-ui.js";
import { setupSync } from "./sync-ui.js";

const $ = s => document.querySelector(s);
let notes = [];
let sync = { changed() {} }; // pronto dopo setupSync
let shareUi = null; // condivisione (share-ui.js), pronta dopo setupSync
let mascot = { say: (ev) => toast(t(`mascot.ev.${ev}`)) }; // senza mascotte i messaggi diventano avvisi

// Prima riga utile del testo, senza segni Markdown, per l'anteprima nell'elenco.
const preview = (body, format) => (format === "html" ? body.replace(/<(br|\/p|\/li|\/h\d|\/div)[^>]*>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&") : body).split("\n").map(l => l.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/^[#>\-*\s]+|\[[ x]\]\s*|[*_~`]/g, "").trim()).filter(Boolean).slice(0, 2).join(" · ");

function render() {
  const has = notes.length > 0;
  $("#welcome").hidden = has;
  $("#notesCard").hidden = !has;
  $("#menuBtn").hidden = !has;
  const shown = filterNotes(notes, view, query);
  const sorted = shown.sort((a, b) => (b.pinned - a.pinned) || (b.updated - a.updated));
  $("#notesT").textContent = viewName(view);
  $("#noMatch").hidden = sorted.length > 0;
  const inTrash = view === "trash";
  $("#newNote").hidden = inTrash || view === "shared"; $("#emptyTrash").hidden = !inTrash || !sorted.length; $("#trashNote").hidden = !inTrash;
  $("#addShared").hidden = view !== "shared";
  listUrls.splice(0).forEach(u => URL.revokeObjectURL(u));
  if (inTrash) { renderTrash(sorted); $("#count").textContent = t("notes.count", { n: sorted.length }); paintNav(); return; }
  $("#notes").replaceChildren(...sorted.slice(0, 200).map(n => {
    const li = document.createElement("li");
    li.dataset.del = t("note.delete");
    const open = Object.assign(document.createElement("button"), { type: "button", className: "note-open" });
    open.dataset.id = n.id;
    open.dataset.color = colorKey(n.color);
    const bgAtt = n.bg && n.attachments?.find(a => a.name === n.bg && a.bytes);
    if (bgAtt) { const u = URL.createObjectURL(new Blob([bgAtt.bytes], { type: bgAtt.mime })); listUrls.push(u); open.classList.add("has-bg"); open.style.setProperty("--bg-img", `url("${u}")`); }
    const title = Object.assign(document.createElement("b"), { textContent: n.title || t("note.untitled") });
    if (n.pinned) title.prepend(Object.assign(document.createElement("span"), { className: "pin", textContent: "● " }));
    const meta = Object.assign(document.createElement("span"), { className: "meta", textContent: [n.notebook, preview(n.body, n.format)].filter(Boolean).join(" · ") });
    // P8: miniatura della prima foto nel testo
    const th = thumbOf(n), thAtt = th && n.attachments.find(a => a.name === th && a.bytes);
    if (thAtt) { const u = URL.createObjectURL(new Blob([thAtt.bytes], { type: thAtt.mime })); listUrls.push(u); open.append(Object.assign(document.createElement("img"), { className: "thumb", src: u, alt: "" })); }
    open.append(title, meta);
    if (n.tags?.length) open.append(Object.assign(document.createElement("span"), { className: "tags", textContent: n.tags.map(x => "#" + x).join(" ") }));
    const badge = n.shared ? t("share.badgeFrom", { owner: n.shared.owner || "Google" }) : n.sharedWith?.length ? t("share.badgeWith", { n: n.sharedWith.length }) : "";
    if (badge || n.link) open.append(Object.assign(document.createElement("span"), { className: "share-badge", textContent: [badge && "👥 " + badge, n.link && "🔗"].filter(Boolean).join("  ") }));
    li.append(open);
    return li;
  }));
  $("#count").textContent = t("notes.count", { n: sorted.length });
  paintNav();
  $("#ver").textContent = t("ui.version", { v: APP_VERSION });
}
const reload = async () => { notes = await allNotes(); render(); };

// ---- Cestino (P2: le note restano finché non lo svuoti) ----
function renderTrash(list) {
  $("#notes").replaceChildren(...list.map(n => {
    const li = document.createElement("li");
    const card = Object.assign(document.createElement("div"), { className: "trash-card" });
    card.dataset.color = colorKey(n.color);
    const btn = (k, cls, run) => Object.assign(document.createElement("button"), { type: "button", className: cls, textContent: t(k), onclick: run });
    card.append(Object.assign(document.createElement("b"), { textContent: n.title || t("note.untitled") }),
      Object.assign(document.createElement("span"), { className: "meta", textContent: preview(n.body, n.format) }),
      Object.assign(document.createElement("div"), { className: "acts" }));
    card.lastChild.append(btn("trash.restore", "btn ghost", () => restore(n)), btn("trash.forever", "btn danger", () => forever([n])));
    li.append(card);
    return li;
  }));
}
async function toTrash(ids) {
  const now = Date.now(), moved = notes.filter(n => ids.includes(n.id)).map(n => ({ ...n, trashed: now, updated: now }));
  if (!moved.length) return [];
  await putNotes(moved); await reload(); sync.changed();
  return moved;
}
async function restore(n) {
  await putNotes([{ ...n, trashed: 0, updated: Date.now() }]); await reload(); sync.changed();
  toast(t("trash.restored")); usage.track("restore");
}
async function forever(list) {
  if (!list.length || !(await confirmDlg(list.length === 1 ? t("trash.sureOne", { t: list[0].title || t("note.untitled") }) : t("trash.sureAll", { n: list.length }), t("trash.forever")))) return;
  await deleteNotes(list.map(n => n.id)); await reload(); sync.changed();
  toast(t("trash.gone", { n: list.length })); usage.track("delete-forever");
}
/** Domanda di conferma per le azioni che non si possono annullare. true = confermato. */
function confirmDlg(text, action) {
  const d = $("#confirmDlg");
  $("#confirmTxt").textContent = text; $("#confirmGo").textContent = action;
  d.returnValue = ""; d.showModal();
  return new Promise(ok => d.addEventListener("close", () => ok(d.returnValue === "go"), { once: true }));
}

// ---- Menu laterale (P2): tutte, taccuini con sottocartelle, etichette, fissate, archivio ----
function viewName(v) {
  if (v === "pinned") return t("nav.pinned");
  if (v === "archived") return t("nav.archive");
  if (v === "trash") return t("nav.trash");
  if (v === "shared") return t("nav.shared");
  if (v.startsWith("nb:")) return splitPath(v.slice(3)).pop();
  if (v.startsWith("tag:")) return "#" + v.slice(4);
  return t("notes.title");
}
function paintNav() {
  const item = (v, icon, label, count, depth = 0) => {
    const b = Object.assign(document.createElement("button"), { type: "button", className: "nav-item" });
    b.dataset.view = v;
    if (depth) b.style.paddingInlineStart = `calc(var(--s3) + ${depth * 20}px)`;
    if (v === view) b.setAttribute("aria-current", "page");
    b.append(Object.assign(document.createElement("i"), { className: `ic ic-${icon}`, ariaHidden: "true" }),
      Object.assign(document.createElement("span"), { textContent: label }),
      Object.assign(document.createElement("small"), { textContent: count == null ? "" : String(count) }));
    return b;
  };
  const head = k => Object.assign(document.createElement("h3"), { className: "nav-h", textContent: t(k) });
  const live = notes.filter(n => !n.archived && !n.trashed);
  const nbs = notebookTree(notes), tags = tagCounts(notes);
  const sharedN = live.filter(n => n.shared).length;
  const archived = notes.filter(n => n.archived && !n.trashed).length, pinned = live.filter(n => n.pinned).length, trashed = notes.filter(n => n.trashed).length;
  $("#navList").replaceChildren(
    item("all", "notes", t("nav.all"), live.length),
    ...(nbs.length ? [head("nav.notebooks"), ...nbs.map(x => item("nb:" + x.path, "book", x.name, x.count, x.depth))] : []),
    ...(tags.length ? [head("nav.tags"), ...tags.map(x => item("tag:" + x.tag, "tag", x.tag, x.count))] : []),
    ...(pinned || archived || trashed || sharedN || sync?.gdriveOn?.() ? [head("nav.more")] : []),
    ...(sharedN || sync?.gdriveOn?.() ? [item("shared", "share", t("nav.shared"), sharedN)] : []),
    ...(pinned ? [item("pinned", "pin", t("nav.pinned"), pinned)] : []),
    ...(archived ? [item("archived", "archive", t("nav.archive"), archived)] : []),
    ...(trashed ? [item("trash", "trash", t("nav.trash"), trashed)] : []),
  );
}
function setupNav() {
  const dlg = $("#drawer");
  $("#menuBtn").onclick = () => { paintNav(); dlg.showModal(); };
  $("#drawerClose").onclick = () => dlg.close();
  dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); }); // tocco fuori dal pannello
  $("#navList").addEventListener("click", e => {
    const b = e.target.closest(".nav-item"); if (!b) return;
    view = b.dataset.view; dlg.close(); render(); usage.track("nav");
  });
  let timer;
  $("#search").addEventListener("input", e => { clearTimeout(timer); timer = setTimeout(() => { query = e.target.value; render(); }, 150); });
}

function setupNotes() {
  // Nel cestino subito, con «Annulla» nell'avviso (niente domande di conferma).
  const remove = async id => {
    const n = notes.find(x => x.id === id); if (!n) return;
    await toTrash([id]); usage.track("delete");
    toast(t("trash.moved"), { label: t("backup.undo"), run: async () => { await putNotes([n]); await reload(); sync.changed(); } });
  };
  $("#emptyTrash").onclick = () => forever(notes.filter(n => n.trashed));
  const editor = setupEditor({ t, onClose: async ({ note: n, how, ...f }) => {
    const { title, body, bg } = f;
    if (how === "delete") return n && remove(n.id);
    const after = async id => { if (how === "share" && id) shareUi?.open(id); const x = notes.find(y => y.id === id); if (x?.link) shareUi?.refreshLink(x); };
    if (n) {
      const e = editNote(n, f);
      if (!e) return remove(n.id);
      if (e !== n) { await putNotes([e]); await reload(); sync.changed(); usage.track("edit"); }
      return after(n.id);
    }
    if (!title.trim() && !body.trim() && !bg) return;
    const created = makeNote({ ...f, title: title.trim(), body: body.trim(), source: "sumi" });
    await putNotes([created]); await reload(); sync.changed();
    mascot.say("added"); usage.track("add");
    return after(created.id);
  } });
  const ctx = () => ({ notebooks: notebookTree(notes).map(x => x.path),
    preset: view.startsWith("nb:") ? { notebook: view.slice(3) } : view.startsWith("tag:") ? { tags: [view.slice(4)] } : {} });
  $("#newNote").onclick = () => editor.open(null, ctx()); $("#firstNote").onclick = () => editor.open(null, ctx());
  attachNoteList($("#notes"), { onOpen: id => editor.open(notes.find(x => x.id === id), ctx()), onDelete: remove });
}

function setupSettings() {
  const dlg = $("#settings"), sel = $("#lang");
  for (const [code, v] of Object.entries(LINGUE)) sel.add(new Option(v.name, code));
  sel.value = lang();
  sel.onchange = async () => { await chooseLang(sel.value); render(); mascot.say("hello"); };
  const current = getTheme();
  dlg.querySelectorAll('input[name="theme"]').forEach(r => { r.checked = r.value === current; r.onchange = () => setTheme(r.value); });
  $("#statsRow").hidden = !usage.available();
  // R17: cosa succede fuori dall'app, con «Cambia» per rispondere di nuovo
  const bgShow = () => { const s = bg.state(); $("#bgRow").hidden = s === "off"; $("#bgState").textContent = t(`bg.state.${s}`); $("#bgChange").hidden = s === "ios"; };
  $("#bgChange").onclick = async () => { await bg.ask({ again: true }); setTimeout(bgShow, 800); };
  dlg.addEventListener("toggle", bgShow); bgShow();
  $("#stats").checked = usage.consent() === true;
  $("#stats").onchange = e => usage.setConsent(e.target.checked);
  $("#settingsBtn").onclick = () => dlg.showModal();
  $("#tourAgain").onclick = () => { dlg.close(); tour(STEPS); };
  // R18: esporta/importa da file
  $("#exportBtn").onclick = () => {
    const url = URL.createObjectURL(new Blob([makeBackup(CONFIG.id, APP_VERSION, notes)], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: url, download: `${CONFIG.id}-${new Date().toISOString().slice(0, 10)}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    usage.track("export");
  };
  $("#importBtn").onclick = () => $("#importFile").click();
  $("#importFile").onchange = async e => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    try {
      const before = notes;
      await replaceAll(readBackup(await f.text(), CONFIG.id)); await reload(); sync.changed(); dlg.close(); mascot.say("imported", "wow"); usage.track("import");
      toast(t("backup.done"), { label: t("backup.undo"), run: async () => { await replaceAll(before); await reload(); sync.changed(); } }); // si può annullare
    }
    catch { toast(t("backup.bad")); }
  };
}

const tour = steps => runTour(steps, { mascotSvg: CONFIG.mascot ? mascotSVG({ size: 64 }) : "", onEnd: () => markSeen(APP_VERSION) });

async function start() {
  await setLang(preferred());
  setTheme(getTheme());
  if (CONFIG.mascot) {
    $("#logo").innerHTML = mascotSVG({ size: 44 });
    mascot = mountMascot($("#mascot"), $("#bubble"));
    $("#logo").onclick = () => mascot.say("cheer");
  } else {
    $(".hero").hidden = true;
    $("#logo").innerHTML = '<img src="icons/icon.svg" alt="" width="44" height="44">';
  }

  setupSettings();
  $("#share").onclick = async () => { if ((await share()) === "shared") usage.track("share"); };
  $("#help").onclick = () => tour(STEPS);
  $("#legalBtn").onclick = showLegal;
  setupInstall($("#install"), () => mascot.say("installed", "wow"));
  if (CONFIG.music) {
    const btn = $("#music");
    const paint = () => { btn.setAttribute("aria-pressed", String(playing())); btn.firstElementChild.className = `ic ic-${playing() ? "music" : "music-off"}`; };
    btn.hidden = false; btn.onclick = () => { setMusic(!playing()); paint(); }; paint();
    // I browser chiedono un tocco prima dell'audio: riaccende la musica al primo tocco, tranne sul suo pulsante.
    if (wanted()) addEventListener("pointerdown", e => { if (!btn.contains(e.target) && !playing()) { setMusic(true); paint(); } }, { once: true });
  }

  setupNotes(); setupNav();
  setupImport({ existing: allNotes, save: async chosen => { await putNotes(chosen); await reload(); sync.changed(); },
    remove: ids => toTrash(ids), say: (e, m) => mascot.say(e, m), track: usage.track });
  sync = await setupSync({ db: { all: allNotes, put: putNotes, del: deleteNotes }, onChange: reload, say: (e, m) => mascot.say(e, m) });
  await reload();
  shareUi = setupShare({ notes: () => notes, sync, db: { put: putNotes, del: deleteNotes }, reload,
    save: async n => { await putNotes([n]); await reload(); sync.changed(); },
    setView: v => { view = v; render(); }, track: e => usage.track(e) });
  $("#addShared").onclick = () => shareUi.addShared();

  const ok = await gate({ mascotSvg: CONFIG.mascot ? mascotSVG({ size: 72 }) : "", askStats: usage.available() && usage.consent() === null });
  if (ok && usage.available()) usage.setConsent(ok.stats);
  usage.track("open");
  tour(pick(seen(), APP_VERSION));
  mascot.say("hello");
  setupUpdates();
  shareUi.start(); // ?condivisa=… (invito) o ?nota=… (link in sola lettura)
}
start();
