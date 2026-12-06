// Importa (proposte 2026-12-01 P1+P4 e 2026-12-03 P2+P3): scegli il servizio → guida in 3 passi con il pulsante giusto.
//   Evernote: «Collega Evernote» (ponte worker/), poi resta collegato e «Importa le novità» prende solo le note cambiate.
//   Google Keep (scelta A, 2026-12-04): modo veloce «Copia in Documenti Google» → «Prendi da Google Drive»;
//     per portare anche etichette e allegati, Takeout (consegna in Drive); da Android, «Invia» → Sumi Note (share_target).
//   Note di Apple (2026-12-06 P8): guida per dispositivo — iPhone/iPad «Esporta come Markdown», Mac con Exporter (zip), altri da iCloud.
// Sempre: «oppure scegli un file dal telefono». Prima di salvare, l'anteprima per provenienza e taccuino (P4).
import { t, lang } from "./i18n.js";
import { toast } from "./ui.js";
import { CONFIG } from "./config.js";
import { groups, pickGroups } from "./logic/import/preview.js";
import { dedupe } from "./logic/note.js";
import { evernote } from "./import/evernote.js";
import { drivePickerReady, pickKeepFromDrive } from "./import/drive-picker.js";
import { appleRoute } from "./logic/device.js";
import { parseKeepDoc, noteFromShare } from "./logic/import/keep-doc.js";

const $ = s => document.querySelector(s);
const ACCEPT = { evernote: ".enex,.xml,.zip", keep: ".zip,.json", apple: ".md,.markdown,.txt,.html,.htm,.zip" };
const ALL = ".enex,.xml,.zip,.json,.md,.markdown,.txt,.html,.htm";
const SOURCE = { evernote: "Evernote", keep: "Google Keep" };
const SOURCES = { evernote: 1, keep: 1, apple: 1 };
const EXPORTER = "https://apps.apple.com/app/exporter/id1099120373"; // gratis, macOS 10.15+ (verificato 6/12)
const ICLOUD_NOTES = "https://www.icloud.com/notes";
const TAKEOUT_KEEP = "https://takeout.google.com/settings/takeout/custom/keep";
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const day = ms => new Date(ms).toLocaleDateString(document.documentElement.lang || undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** existing(): note già salvate; save(notes): salva quelle scelte; remove(ids): toglie note; say(event, mood): mascotte; track(evento). */
export function setupImport({ existing, save, remove = async () => {}, say, track = () => {} }) {
  const input = $("#impFile"), dlg = $("#preview"), guide = $("#guide");

  const pickFiles = svc => { input.accept = ACCEPT[svc] || ALL; input.click(); };
  document.querySelectorAll("[data-src]").forEach(b => b.onclick = () => { $("#impDlg").close(); pickFiles(b.dataset.src); });
  document.querySelectorAll("[data-svc]").forEach(b => b.onclick = () => { $("#impDlg").close(); openGuide(b.dataset.svc); });
  // Togli note importate (es. un import sbagliato): stessi gruppi dell'anteprima, nessuno scelto, conferma con un secondo tocco.
  $("#impRemove").onclick = async () => {
    $("#impDlg").close();
    const mine = (await existing()).filter(n => n.source in SOURCES);
    if (!mine.length) { toast(t("imp.rm.none")); return; }
    preview({ notes: mine }, groups(mine), () => {}, "remove");
  };
  $("#importNotes").onclick = () => { $("#settings").close(); paintStates(); $("#impDlg").showModal(); };

  function paintStates() {
    document.querySelectorAll('[data-svc-state="evernote"]').forEach(s => (s.textContent = evernote.available() && evernote.connected() ? t("imp.en.connected") : ""));
  }

  // ---- Guida per servizio (P2) ----
  function openGuide(svc, { autoStart = false } = {}) {
    const steps = [], acts = [];
    let title = t("imp.apple"), state = "", alt = svc, appleSwitch = "";
    const btn = (text, onclick, soft = false) => el("button", { type: "button", className: soft ? "btn soft" : "btn", textContent: text, onclick });
    const link = (text, href) => el("a", { className: "btn soft", href, target: "_blank", rel: "noopener", textContent: text });
    if (svc === "evernote") {
      title = "Evernote";
      if (evernote.available() && evernote.connected()) {
        const last = evernote.lastImport();
        state = last ? t("imp.en.connectedLast", { date: day(last) }) : t("imp.en.connected");
        acts.push(btn(t("imp.en.again"), () => importEvernote()), btn(t("imp.en.disconnect"), () => { evernote.disconnect(); toast(t("imp.en.disconnected")); paintStates(); guide.close(); }, true));
      } else {
        // Strada principale: il file .enex (Evernote gratuito). Il collegamento diretto (MCP) è solo per i piani a pagamento.
        steps.push(t("imp.enx.step1"), t("imp.enx.step2"));
        acts.push(btn(t("imp.pickFile"), () => { guide.close(); pickFiles("evernote"); }));
        if (evernote.available()) {
          if (evernote.planBlocked()) state = t("imp.en.planAuto");
          acts.push(btn(t("imp.en.connectPaid"), async () => { try { await evernote.connect(); } catch { toast(t("imp.en.fail")); showDiag(); } }, true));
        }
        alt = "";
      }
    } else if (svc === "keep") {
      title = "Google Keep";
      if (drivePickerReady()) {
        steps.push(t("imp.kd.step1"), t("imp.kd.step2"), t("imp.kd.step3"), t("imp.drive.account"));
        acts.push(btn(t("imp.keep.fromDrive"), () => fromDrive("keep")), btn(t("imp.kd.full"), () => openGuide("keep-takeout"), true));
        state = t("imp.kd.note");
      } else svc = "keep-takeout";
    }
    if (svc === "keep-takeout") {
      title = "Google Keep · Takeout";
      steps.push(el("li", {}, t("imp.keep.step1"), el("br"), link(t("imp.keep.openTakeout"), TAKEOUT_KEEP)), t(drivePickerReady() ? "imp.keep.step2" : "imp.keep.step2x"), t("imp.keep.step3"));
      if (drivePickerReady()) steps.push(t("imp.drive.account"));
      if (drivePickerReady()) acts.push(btn(t("imp.keep.fromDrive"), () => fromDrive("keep-takeout")));
      else { acts.push(btn(t("imp.pickFile"), () => { guide.close(); pickFiles("keep"); })); alt = ""; }
      alt = drivePickerReady() ? "keep" : "";
    } else if (svc === "apple" || svc.startsWith("apple-")) {
      // Guida per il dispositivo (P8 + migliorie): iPhone/iPad con «Esporta come Markdown», Mac con Exporter, altri con iCloud.
      const route = svc.split("-")[1] || appleRoute(navigator.userAgent, navigator.maxTouchPoints || 0);
      title = `${t("imp.apple")} · ${t(`imp.apple.${route}`)}`;
      if (route === "ios") steps.push(t("imp.apple.ios1"), t("imp.apple.ios2"), t("imp.apple.ios3"));
      else if (route === "mac") steps.push(el("li", {}, t("imp.apple.mac1"), el("br"), link(t("imp.apple.macLink"), EXPORTER)), t("imp.apple.mac2"), t("imp.apple.mac3"), t("imp.apple.mac4"));
      else steps.push(t("imp.apple.other1"), el("li", {}, t("imp.apple.other2"), el("br"), link(t("imp.apple.icloud"), ICLOUD_NOTES)));
      acts.push(btn(t("imp.pickFile"), () => { guide.close(); pickFiles("apple"); }, route === "other"));
      appleSwitch = route;
      alt = "";
    }
    $("#guideT").textContent = title;
    $("#guideState").textContent = state; $("#guideState").hidden = !state;
    $("#guideSteps").replaceChildren(...steps.map(s => (typeof s === "string" ? el("li", { textContent: s }) : s)));
    $("#guideSteps").hidden = !steps.length;
    $("#guideProg").textContent = "";
    $("#guideActs").replaceChildren(...acts);
    $("#guideAlt").replaceChildren(...(appleSwitch ? [t("imp.apple.for") + " ", ...["ios", "mac", "other"].filter(r => r !== appleSwitch)
        .flatMap((r, k) => [k ? " · " : "", el("button", { type: "button", className: "link", textContent: t(`imp.apple.${r}`), onclick: () => openGuide(`apple-${r}`) })])] : []),
      ...(alt ? [t("welcome.or") + " ", el("button", { type: "button", className: "link", textContent: t("imp.fromPhone"), onclick: () => { guide.close(); pickFiles(alt); } })] : []),
      ...(svc === "keep" ? [el("br"), t("imp.kd.share")] : []),
      ...(svc.startsWith("keep") && drivePickerReady() ? [el("br"), el("button", { type: "button", className: "link", textContent: t("imp.drive.switch"), onclick: () => fromDrive(svc, { choose: true }) })] : []));
    if (!guide.open) guide.showModal();
    if (autoStart) importEvernote();
  }

  // Un solo selettore di Google per Keep (documenti e zip insieme). Non può stare sopra un <dialog> aperto:
  // chiudo la guida e la riapro se si annulla o non va.
  async function fromDrive(svc, opts) {
    guide.close();
    try {
      const d = await pickKeepFromDrive(lang(), opts);
      if (d) return await analyse(d.files, d.docs.flatMap(x => parseKeepDoc(x.html, x.name)));
    } catch { toast(t("imp.keep.driveFail")); }
    openGuide(svc);
  }

  // ---- Evernote collegato (P3) ----
  let busy = false;
  async function importEvernote() {
    if (busy) return; busy = true;
    const prog = $("#guideProg"), buttons = [...$("#guideActs").querySelectorAll("button")];
    buttons.forEach(b => (b.disabled = true));
    say("reading", "think");
    try {
      const r = await evernote.fetchNew((done, total) => { prog.textContent = total ? t("imp.en.progress", { done, total }) : t("imp.en.checking"); });
      guide.close();
      if (!r.total) { say("importNone", "think"); toast(t("imp.en.nothingNew")); return; }
      const d = dedupe(await existing(), r.notes);
      if (!d.added.length) { evernote.markDone(r.upTo); toast(t("imp.en.nothingNew")); return; }
      preview({ notes: d.added, duplicates: d.duplicates, skipped: [], pause: r.pause }, groups(d.added), () => evernote.markDone(r.upTo));
    } catch (e) {
      prog.textContent = "";
      if (e.message === "evernote-auth") { evernote.disconnect(); paintStates(); toast(t("imp.en.expired")); }
      else if (e.message === "evernote-plan") { evernote.markBlocked(); paintStates(); toast(t("imp.en.planAuto")); openGuide("evernote"); }
      else toast(t("imp.en.fail"));
      showDiag();
      say("importFail", "think");
    } finally {
      busy = false;
      buttons.forEach(b => (b.disabled = false));
    }
  }

  // Ritorno da Evernote dopo «Collega Evernote»: si parte subito con l'import.
  // Se si torna senza risposta (piano gratuito: Evernote si ferma su «MCP è a pagamento») si passa da solo al file .enex.
  const backFromEvernote = back => {
    if (back === true) { say("syncOn", "wow"); openGuide("evernote", { autoStart: true }); }
    else if (back === false) { toast(t("imp.en.fail")); openGuide("evernote"); showDiag(); }
    else if (back === "blocked") { toast(t("imp.en.planAuto")); openGuide("evernote"); }
    paintStates();
  };
  evernote.finish().then(backFromEvernote);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") evernote.finish().then(back => back && backFromEvernote(back)); });
  paintStates();

  // Dettagli tecnici (senza testo delle note) da copiare e mandare allo sviluppatore se Evernote risponde in modo inatteso.
  function showDiag() {
    const b = el("button", { type: "button", className: "link", textContent: t("imp.en.diag") });
    b.onclick = async () => { try { await navigator.clipboard.writeText(evernote.diagnostics()); toast(t("imp.en.copied")); } catch {} };
    $("#guideAlt").append(el("br"), b);
  }

  // ---- File (dal telefono o da Drive) ----
  input.onchange = async () => {
    const files = [...input.files]; input.value = "";
    if (!files.length) return;
    await analyse(await Promise.all(files.map(async f => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()), date: f.lastModified }))));
  };
  // read: file (zip, enex, json…); extra: note già pronte (documenti di Keep), unite nella stessa anteprima.
  async function analyse(read, extra = []) {
    say("reading", "think");
    let r;
    try {
      const { importFiles } = await import("./logic/import/index.js");
      const have = await existing();
      r = await importFiles(read, have);
      if (extra.length) {
        const d = dedupe([...have, ...r.notes], extra);
        r.notes.push(...d.added); r.duplicates = [...(r.duplicates || []), ...d.duplicates];
      }
    } catch { say("importFail", "think"); return; }
    if (!r.notes.length) say("importNone", "think");
    preview(r, groups(r.notes));
  }

  // Nota condivisa da un'altra app (Android: Keep → Invia → Sumi Note): entra subito.
  const q = new URLSearchParams(location.search);
  if (q.has("share_text") || q.has("share_title") || q.has("share_url")) {
    const n = noteFromShare({ title: q.get("share_title") || "", text: q.get("share_text") || "", url: q.get("share_url") || "" });
    history.replaceState(null, "", location.pathname + location.hash);
    if (n.title || n.body) save([n]).then(() => { say("notesIn", "wow"); toast(t("imp.shared")); track("share-in"); });
  }

  // ---- Anteprima (P4 del 1° dicembre) ----
  function preview(r, gs, after = () => {}, mode = "import") {
    const rm = mode === "remove";
    const total = () => [...dlg.querySelectorAll("#groups input:checked")].reduce((s, c) => s + +c.dataset.n, 0);
    $("#previewT").textContent = rm ? t("imp.rm.title") : gs.length ? t("imp.found", { n: r.notes.length }) : t("imp.none");
    $("#groups").replaceChildren(...gs.map(g => {
      const box = Object.assign(document.createElement("input"), { type: "checkbox", checked: !rm, value: g.key });
      box.dataset.n = g.count;
      const src = SOURCE[g.source] || t("imp.apple");
      const name = el("b", { textContent: [src, g.notebook !== src ? g.notebook : ""].filter(Boolean).join(" · ") });
      return el("li", {}, el("label", {}, box, name, el("span", { className: "n", textContent: String(g.count) })));
    }));
    const info = [];
    if (rm) info.push(t("imp.rm.note"));
    if (r.duplicates?.length) info.push(t("imp.dups", { n: r.duplicates.length }));
    if (r.skipped?.length) info.push(t("imp.skipped", { files: r.skipped.map(s => s.name).join(", ") }));
    if (r.pause) info.push(t("imp.en.pause", { min: Math.ceil(r.pause / 60) }));
    $("#previewNote").textContent = info.join(" · ");
    const go = $("#previewGo");
    let armed = false;
    const paint = () => { const n = total(); armed = false; go.textContent = t(rm ? "imp.rm.go" : "imp.go", { n }); go.disabled = !n; go.classList.toggle("danger", rm); };
    go.onclick = rm ? e => { if (!armed) { e.preventDefault(); armed = true; go.textContent = t("imp.rm.sure", { n: total() }); } } : null;
    go.hidden = !gs.length;
    $("#groups").onchange = paint; paint();
    dlg.returnValue = "";
    dlg.onclose = async () => {
      go.classList.remove("danger");
      if (dlg.returnValue !== "ok") return;
      const chosen = pickGroups(r.notes, [...dlg.querySelectorAll("#groups input:checked")].map(c => c.value));
      if (rm) { await remove(chosen.map(n => n.id)); toast(t("imp.rm.done", { n: chosen.length })); track("remove-imported"); return; }
      await save(chosen);
      after();
      say("notesIn", "wow");
      toast(t("imp.done", { n: chosen.length }));
      track("import-notes");
    };
    dlg.showModal();
  }
}
