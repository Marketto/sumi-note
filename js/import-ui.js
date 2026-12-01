// Interfaccia dell'importazione (proposte P1 + P4): fonti nel benvenuto e nelle Impostazioni, istruzioni «Come esporto?»,
// scelta di più file, anteprima per provenienza e taccuino, conferma. Tutto sul dispositivo; la logica è in js/logic/import/.
import { t } from "./i18n.js";
import { toast } from "./ui.js";
import { groups, pickGroups } from "./logic/import/preview.js";

const $ = s => document.querySelector(s);
const ACCEPT = {
  evernote: ".enex,.xml,.zip",
  keep: ".zip,.json",
  apple: ".md,.markdown,.txt,.html,.htm,.zip",
};
const ALL = ".enex,.xml,.zip,.json,.md,.markdown,.txt,.html,.htm";
const SOURCE = { evernote: "Evernote", keep: "Google Keep" };

/** existing(): note già salvate; save(notes): salva quelle scelte; say(event, mood): parla la mascotte. */
export function setupImport({ existing, save, say, track = () => {} }) {
  const input = $("#impFile"), dlg = $("#preview");

  document.querySelectorAll("[data-src]").forEach(b => b.onclick = () => {
    input.accept = ACCEPT[b.dataset.src] || ALL;
    $("#impDlg").close();
    input.click();
  });
  document.querySelectorAll("[data-howto]").forEach(b => b.onclick = () => $("#howto").showModal());
  $("#importNotes").onclick = () => { $("#settings").close(); $("#impDlg").showModal(); };

  input.onchange = async () => {
    const files = [...input.files]; input.value = "";
    if (!files.length) return;
    say("reading", "think");
    let r;
    try {
      const { importFiles } = await import("./logic/import/index.js");
      const read = await Promise.all(files.map(async f => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()), date: f.lastModified })));
      r = await importFiles(read, await existing());
    } catch { say("importFail", "think"); return; }
    if (!r.notes.length) { say("importNone", "think"); preview(r, []); return; }
    preview(r, groups(r.notes));
  };

  function preview(r, gs) {
    const total = () => [...dlg.querySelectorAll("#groups input:checked")].reduce((s, c) => s + +c.dataset.n, 0);
    $("#previewT").textContent = gs.length ? t("imp.found", { n: r.notes.length }) : t("imp.none");
    $("#groups").replaceChildren(...gs.map(g => {
      const li = document.createElement("li"), lab = document.createElement("label");
      const box = Object.assign(document.createElement("input"), { type: "checkbox", checked: true, value: g.key });
      box.dataset.n = g.count;
      const name = document.createElement("b");
      const src = SOURCE[g.source] || t("imp.apple");
      name.textContent = [src, g.notebook !== src ? g.notebook : ""].filter(Boolean).join(" · ");
      const n = Object.assign(document.createElement("span"), { className: "n", textContent: String(g.count) });
      lab.append(box, name, n); li.append(lab); return li;
    }));
    const notes = [];
    if (r.duplicates.length) notes.push(t("imp.dups", { n: r.duplicates.length }));
    if (r.skipped.length) notes.push(t("imp.skipped", { files: r.skipped.map(s => s.name).join(", ") }));
    $("#previewNote").textContent = notes.join(" · ");
    const go = $("#previewGo");
    const paint = () => { const n = total(); go.textContent = t("imp.go", { n }); go.disabled = !n; };
    go.hidden = !gs.length;
    $("#groups").onchange = paint; paint();
    dlg.returnValue = "";
    dlg.onclose = async () => {
      if (dlg.returnValue !== "ok") return;
      const keys = [...dlg.querySelectorAll("#groups input:checked")].map(c => c.value);
      const chosen = pickGroups(r.notes, keys);
      await save(chosen);
      say("notesIn", "wow");
      toast(t("imp.done", { n: chosen.length }));
      track("import-notes");
    };
    dlg.showModal();
  }
}
