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
import { makeBackup, readBackup } from "./logic/backup.js";
import { setupImport } from "./import-ui.js";
import { setupSync } from "./sync-ui.js";

const $ = s => document.querySelector(s);
let notes = [];
let sync = { changed() {} }; // pronto dopo setupSync
let mascot = { say: (ev) => toast(t(`mascot.ev.${ev}`)) }; // senza mascotte i messaggi diventano avvisi

// Prima riga utile del testo, senza segni Markdown, per l'anteprima nell'elenco.
const preview = body => body.split("\n").map(l => l.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/^[#>\-*\s]+|\[[ x]\]\s*|[*_~`]/g, "").trim()).filter(Boolean).slice(0, 2).join(" · ");

function render() {
  const has = notes.length > 0;
  $("#welcome").hidden = has;
  $("#notesCard").hidden = !has;
  const sorted = [...notes].sort((a, b) => (b.pinned - a.pinned) || (b.updated - a.updated));
  $("#notes").replaceChildren(...sorted.slice(0, 200).map(n => {
    const li = document.createElement("li");
    li.dataset.del = t("note.delete");
    const open = Object.assign(document.createElement("button"), { type: "button", className: "note-open" });
    open.dataset.id = n.id;
    const title = Object.assign(document.createElement("b"), { textContent: n.title || t("note.untitled") });
    if (n.pinned) title.prepend(Object.assign(document.createElement("span"), { className: "pin", textContent: "● " }));
    const meta = Object.assign(document.createElement("span"), { className: "meta", textContent: [n.notebook, preview(n.body)].filter(Boolean).join(" · ") });
    open.append(title, meta);
    li.append(open);
    return li;
  }));
  $("#count").textContent = t("notes.count", { n: notes.length });
  $("#ver").textContent = t("ui.version", { v: APP_VERSION });
}
const reload = async () => { notes = await allNotes(); render(); };

function setupNotes() {
  const dlg = $("#noteDlg");
  let editing = null; // nota aperta, oppure null per una nota nuova
  const open = n => {
    editing = n || null;
    $("#noteDlgT").textContent = t(n ? "note.edit" : "note.new");
    $("#noteTitle").value = n?.title || ""; $("#noteBody").value = n?.body || "";
    $("#noteDel").hidden = !n;
    dlg.returnValue = ""; dlg.showModal();
  };
  $("#newNote").onclick = () => open(); $("#firstNote").onclick = () => open();
  // Elimina subito, con «Annulla» nell'avviso (niente domande di conferma).
  const remove = async id => {
    const n = notes.find(x => x.id === id); if (!n) return;
    await deleteNotes([id]); await reload(); sync.changed(); usage.track("delete");
    toast(t("note.deleted"), { label: t("backup.undo"), run: async () => { await putNotes([n]); await reload(); sync.changed(); } });
  };
  attachNoteList($("#notes"), { onOpen: id => open(notes.find(x => x.id === id)), onDelete: remove });
  dlg.onclose = async () => {
    const n = editing; editing = null;
    if (dlg.returnValue === "delete" && n) return remove(n.id);
    if (dlg.returnValue !== "save") return;
    const title = $("#noteTitle").value.trim(), body = $("#noteBody").value;
    if (n) {
      const e = editNote(n, { title, body });
      if (!e) return remove(n.id);
      if (e === n) return;
      await putNotes([e]); await reload(); sync.changed(); usage.track("edit");
      return;
    }
    if (!title && !body.trim()) { mascot.say("empty", "think"); return; }
    await putNotes([makeNote({ title, body, source: "sumi" })]); await reload(); sync.changed();
    mascot.say("added"); usage.track("add");
  };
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

  setupNotes();
  setupImport({ existing: allNotes, save: async chosen => { await putNotes(chosen); await reload(); sync.changed(); },
    remove: async ids => { await deleteNotes(ids); await reload(); sync.changed(); }, say: (e, m) => mascot.say(e, m), track: usage.track });
  sync = await setupSync({ db: { all: allNotes, put: putNotes, del: deleteNotes }, onChange: reload, say: (e, m) => mascot.say(e, m) });
  await reload();

  const ok = await gate({ mascotSvg: CONFIG.mascot ? mascotSVG({ size: 72 }) : "", askStats: usage.available() && usage.consent() === null });
  if (ok && usage.available()) usage.setConsent(ok.stats);
  usage.track("open");
  tour(pick(seen(), APP_VERSION));
  mascot.say("hello");
  setupUpdates();
}
start();
