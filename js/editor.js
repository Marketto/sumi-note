// Editor delle note a tutto schermo (P4 «editor visuale» + P7 «spunta con un tocco», scelti il 2026-12-04).
// Si scrive in modo visuale; sotto la nota resta Markdown (md-render.js per aprire, htmlToMarkdown per salvare) oppure,
// per le note in formato HTML, HTML ripulito (sanitize.js). Dal menu ⋯: «Modifica come Markdown / come HTML» (codice).
// Diagrammi: blocchi ```mermaid mostrati disegnati (diagram.js), modificabili in una finestra con anteprima.
// Barra: grassetto, corsivo, titolo, elenco, caselle, foto, colore e foto di sfondo (P1-A + P3). Le foto si riducono a 1600 px (image.js).
// Si salva da solo quando si chiude (‹, Esc, tasto indietro). Nota vuota = non si salva (o si elimina se esisteva).
import { markdownToHtml } from "./logic/md-render.js";
import { htmlToMarkdown } from "./logic/import/html-md.js";
import { uniqueName } from "./logic/note.js";
import { shrinkImage } from "./image.js";
import { COLORS, colorKey } from "./logic/colors.js";
import { parseTags, cleanNotebook } from "./logic/organize.js";
import { sanitizeHtml } from "./sanitize.js";
import { drawDiagram } from "./diagram.js";

const $ = s => document.querySelector(s);

export function setupEditor({ t, onClose }) {
  const dlg = $("#noteDlg"), body = $("#noteBody"), title = $("#noteTitle"), file = $("#edFile");
  const ed = dlg.querySelector(".ed"), sheet = $("#edSheet"), bgFile = $("#edBgFile");
  let note = null, atts = [], urls = [], color = "", bg = "", pinned = false, archived = false;
  let dirty = false; // true appena l'utente cambia qualcosa: se no, alla chiusura la nota resta identica (niente riscrittura del Markdown)
  let format = "", mode = "visual"; // format: "" = Markdown, "html"; mode: "visual" | "md" | "html" (codice)
  const code = $("#edCode"), modeSheet = $("#edModeSheet"), mmDlg = $("#mmDlg"), mmCode = $("#mmCode"), mmView = $("#mmView");
  const pinBtn = $("#edPin"), archBtn = $("#edArchive"), nbIn = $("#noteNb"), tagsIn = $("#noteTags");
  const paintFlags = () => { pinBtn.setAttribute("aria-pressed", String(pinned)); archBtn.setAttribute("aria-pressed", String(archived)); };
  pinBtn.onclick = () => { pinned = !pinned; paintFlags(); };
  archBtn.onclick = () => { archived = !archived; paintFlags(); };

  const urlOf = name => {
    const a = atts.find(x => x.name === name);
    if (!a?.bytes) return "";
    const u = URL.createObjectURL(new Blob([a.bytes], { type: a.mime }));
    urls.push(u);
    return u;
  };

  /** Colore e foto di sfondo sull'editor (stessa resa della scheda nell'elenco). */
  function paint() {
    ed.dataset.color = color;
    const u = bg && urlOf(bg);
    ed.classList.toggle("has-bg", !!u);
    if (u) ed.style.setProperty("--bg-img", `url("${u}")`); else ed.style.removeProperty("--bg-img");
    $("#edBgDel").hidden = !bg;
    for (const sw of sheet.querySelectorAll(".swatch")) sw.setAttribute("aria-checked", String(sw.dataset.color === color));
  }
  // Tavolozza: «nessuno» + 8 colori, come gruppo di scelte (frecce o tocco).
  $("#edSwatches").replaceChildren(...["", ...COLORS].map(c => {
    const b = Object.assign(document.createElement("button"), { type: "button", className: "swatch" });
    b.dataset.color = c; b.setAttribute("role", "radio");
    b.setAttribute("aria-label", t(`col.${c || "none"}`)); b.title = t(`col.${c || "none"}`);
    if (!c) b.textContent = "⊘";
    b.onclick = () => { color = c; paint(); };
    return b;
  }));
  $("#edSheetOk").onclick = () => sheet.close();
  $("#edBgPick").onclick = () => bgFile.click();
  $("#edBgDel").onclick = () => { bg = ""; paint(); };
  bgFile.addEventListener("change", async () => {
    const f = bgFile.files[0]; bgFile.value = "";
    if (!f) return;
    try {
      const img = await shrinkImage(f);
      const name = uniqueName("sfondo-" + img.name, new Set(atts.map(a => a.name)));
      atts.push({ name, mime: img.mime, bytes: img.bytes });
      bg = name; paint();
    } catch { /* immagine non leggibile */ }
  });

  /** Le voci degli elenchi con caselle hanno data-checked (la casella è disegnata dal CSS); le altre no. */
  function normalize() {
    for (const li of body.querySelectorAll("li")) {
      if (li.parentElement?.matches("ul.checklist")) { if (!/^(true|false)$/.test(li.dataset.checked)) li.dataset.checked = "false"; }
      else delete li.dataset.checked;
    }
  }
  const caretLi = () => { let n = getSelection()?.anchorNode; while (n && n !== body && n.nodeName !== "LI") n = n.parentNode; return n?.nodeName === "LI" && n.parentElement?.matches("ul.checklist") ? n : null; };
  const place = (node, end = false) => { const r = document.createRange(); r.selectNodeContents(node); r.collapse(!end); getSelection().removeAllRanges(); getSelection().addRange(r); };
  const toggle = li => { dirty = true; li.dataset.checked = String(li.dataset.checked !== "true"); if (li.dataset.checked === "true") li.parentElement.append(li); };

  /** HTML dell'editor pulito per salvarlo: immagini «att:nome», diagrammi come <pre data-lang="mermaid">, voci vuote tolte. */
  function cleanHtml() {
    const c = body.cloneNode(true);
    c.querySelectorAll("ul.checklist > li").forEach(li => { if (!li.textContent.trim() && !li.querySelector("img")) li.remove(); });
    c.querySelectorAll("figure.mm").forEach(f => {
      const pre = document.createElement("pre"); pre.dataset.lang = "mermaid";
      pre.append(Object.assign(document.createElement("code"), { textContent: f.dataset.code || "" }));
      f.replaceWith(pre);
    });
    c.querySelectorAll("[contenteditable]").forEach(x => x.removeAttribute("contenteditable"));
    // Le immagini tornano «att:nome» (sul clone non si cambia src: il browser proverebbe a caricarle).
    return c.innerHTML.replace(/<img\b[^>]*>/g, tag => {
      const name = /data-att="([^"]*)"/.exec(tag)?.[1];
      return name ? tag.replace(/\ssrc="[^"]*"/, ` src="att:${encodeURI(name.replace(/&amp;/g, "&").replace(/&quot;/g, '"'))}"`).replace(/\sdata-att="[^"]*"/, "") : tag;
    });
  }
  const toMarkdown = () => htmlToMarkdown(cleanHtml());
  /** Testo della nota nel suo formato, da qualsiasi modo (visuale o codice). */
  function current() {
    if (mode === "md") return format === "html" ? sanitizeHtml(markdownToHtml(code.value)) : code.value;
    if (mode === "html") return format === "html" ? code.value : htmlToMarkdown(code.value);
    return format === "html" ? cleanHtml() : toMarkdown();
  }
  /** Mostra un testo (Markdown o HTML) nell'editor visuale, con caselle e diagrammi. */
  function fill(text, fmt) {
    body.innerHTML = fmt === "html" ? sanitizeHtml(text, { img: urlOf }) : markdownToHtml(text, { img: urlOf });
    normalize(); diagrams();
  }

  // ---- Diagrammi ----
  function diagrams() {
    for (const pre of body.querySelectorAll('pre[data-lang="mermaid"]')) pre.replaceWith(figure(pre.textContent));
  }
  function figure(src) {
    const f = document.createElement("figure");
    f.className = "mm"; f.contentEditable = "false"; f.dataset.code = src;
    const view = document.createElement("div"); view.className = "mm-svg";
    const edit = Object.assign(document.createElement("button"), { type: "button", className: "link", textContent: t("ed.mmEdit") });
    edit.onclick = () => editDiagram(f);
    f.append(view, edit);
    drawDiagram(view, src, t("ed.mmErr"));
    return f;
  }
  let mmFig = null, mmTimer;
  function editDiagram(f) {
    mmFig = f; mmCode.value = f.dataset.code; mmDlg.showModal(); mmCode.focus();
    drawDiagram(mmView, mmCode.value, t("ed.mmErr"));
  }
  mmCode.addEventListener("input", () => { clearTimeout(mmTimer); mmTimer = setTimeout(() => drawDiagram(mmView, mmCode.value, t("ed.mmErr")), 400); });
  $("#mmOk").onclick = () => mmDlg.close("ok");
  $("#mmDel").onclick = () => mmDlg.close("del");
  mmDlg.addEventListener("close", () => {
    if (!mmFig) return;
    if (mmDlg.returnValue === "del" || !mmCode.value.trim()) mmFig.remove();
    else if (mmCode.value !== mmFig.dataset.code) mmFig.replaceWith(figure(mmCode.value));
    mmFig = null; mmView.innerHTML = "";
  });

  // ---- Modo di scrittura: visuale o codice (Markdown / HTML) ----
  function setMode(next) {
    if (next === mode) return;
    let text = current(); // nel formato attuale
    if (next === "md" && format === "html") { text = htmlToMarkdown(text); format = ""; }
    if (next === "html" && format !== "html") { text = sanitizeHtml(markdownToHtml(text)); format = "html"; }
    mode = next;
    if (next === "visual") fill(text, format); else code.value = text;
    body.hidden = next !== "visual"; code.hidden = next === "visual";
    dlg.querySelectorAll('.ed-tools [data-tool]:not([data-tool="color"])').forEach(b => (b.disabled = next !== "visual"));
    paintMode();
  }
  function paintMode() {
    for (const b of modeSheet.querySelectorAll("[data-mode]")) b.setAttribute("aria-checked", String(b.dataset.mode === mode));
    $("#edModeNote").textContent = t(format === "html" ? "ed.fmtHtml" : "ed.fmtMd");
  }
  for (const b of modeSheet.querySelectorAll("[data-mode]")) b.onclick = () => setMode(b.dataset.mode);
  $("#edMore").onclick = () => { paintMode(); modeSheet.showModal(); };
  $("#edModeOk").onclick = () => modeSheet.close();

  /** n: nota da aprire (null = nuova). preset: taccuino/etichetta della vista attuale per una nota nuova. notebooks: per i suggerimenti. */
  function open(n, { preset = {}, notebooks = [] } = {}) {
    const isNew = !n;
    note = n || null;
    nbIn.value = n ? n.notebook || "" : preset.notebook || "";
    tagsIn.value = (n ? n.tags || [] : preset.tags || []).map(x => "#" + x).join(" ");
    pinned = !!n?.pinned; archived = !!n?.archived; paintFlags();
    $("#nbList").replaceChildren(...notebooks.map(v => Object.assign(document.createElement("option"), { value: v })));
    atts = [...(n?.attachments || [])];
    $("#noteDlgT").textContent = t(isNew ? "note.new" : "note.edit");
    title.value = n?.title || "";
    body.dataset.ph = t("ed.ph");
    color = colorKey(n?.color); bg = n?.bg && atts.some(a => a.name === n.bg) ? n.bg : "";
    paint();
    format = n?.format === "html" ? "html" : ""; mode = "visual";
    body.hidden = false; code.hidden = true; code.value = "";
    // Nota condivisa con me: le foto nuove non arriverebbero a chi l'ha condivisa (non posso aggiungere file al suo Drive).
    dlg.querySelectorAll(".ed-tools [data-tool]").forEach(b => (b.disabled = !!n?.shared && b.dataset.tool === "photo"));
    $("#edBgPick").disabled = !!n?.shared;
    fill(n?.body || "", format);
    dirty = false;
    $("#noteDel").hidden = isNew;
    dlg.returnValue = "";
    dlg.showModal();
    if (isNew) title.focus({ preventScroll: true });
  }

  // Spunta con un tocco sulla casella (a sinistra della voce): la voce fatta scende in fondo all'elenco, come in Keep.
  body.addEventListener("click", e => {
    const li = e.target.closest?.("ul.checklist > li");
    if (!li || e.target !== li) return;
    const x = e.clientX - li.getBoundingClientRect().left;
    if (getComputedStyle(li).direction === "rtl" ? x < li.offsetWidth - 36 : x > 36) return;
    e.preventDefault(); toggle(li);
  });
  // Tastiera: Ctrl/⌘ + Invio spunta; Invio su una voce vuota esce dall'elenco; la voce nuova parte non spuntata.
  body.addEventListener("keydown", e => {
    const li = caretLi();
    if (!li || e.key !== "Enter" || e.shiftKey) return;
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); toggle(li); return; }
    if (!li.textContent.trim() && !li.querySelector("img")) {
      e.preventDefault();
      const ul = li.parentElement, p = document.createElement("p");
      p.append(document.createElement("br"));
      ul.after(p); li.remove(); if (!ul.children.length) ul.remove();
      place(p); return;
    }
    requestAnimationFrame(() => { const n = caretLi(); if (n && n !== li) n.dataset.checked = "false"; });
  });
  // Rientro degli elenchi: Tab sposta la voce sotto quella di sopra, Maiusc+Tab la riporta su (anche negli elenchi con caselle).
  // Fuori dagli elenchi Tab resta quello del browser (passa al controllo successivo), così la tastiera non resta bloccata.
  const anyLi = () => { let n = getSelection()?.anchorNode; while (n && n !== body && n.nodeName !== "LI") n = n.parentNode; return n?.nodeName === "LI" ? n : null; };
  const keepCaret = fn => { const s = getSelection(), a = s.anchorNode, o = s.anchorOffset; fn(); if (a?.isConnected) { const r = document.createRange(); r.setStart(a, Math.min(o, a.length ?? a.childNodes.length)); r.collapse(true); s.removeAllRanges(); s.addRange(r); } };
  function indent(li) {
    const prev = li.previousElementSibling;
    if (!prev) return false;
    let sub = [...prev.children].reverse().find(c => /^(UL|OL)$/.test(c.tagName));
    if (!sub) { sub = document.createElement(li.parentElement.tagName); if (li.parentElement.className) sub.className = li.parentElement.className; prev.append(sub); }
    keepCaret(() => sub.append(li));
    return true;
  }
  function outdent(li) {
    const list = li.parentElement, up = list.parentElement;
    if (up?.tagName !== "LI") return false;
    keepCaret(() => {
      const rest = [];
      for (let n = li.nextElementSibling; n; n = n.nextElementSibling) rest.push(n);
      if (rest.length) {
        let sub = [...li.children].reverse().find(c => /^(UL|OL)$/.test(c.tagName));
        if (!sub) { sub = document.createElement(list.tagName); if (list.className) sub.className = list.className; li.append(sub); }
        sub.append(...rest);
      }
      up.after(li);
      if (!list.children.length) list.remove();
    });
    return true;
  }
  body.addEventListener("keydown", e => {
    if (e.key !== "Tab" || e.ctrlKey || e.metaKey || e.altKey) return;
    const li = anyLi();
    if (!li) return;
    // Tab dentro un elenco non porta via il cursore; Maiusc+Tab al primo livello sì (via d'uscita con la tastiera, WCAG 2.1.2).
    const moved = e.shiftKey ? outdent(li) : indent(li);
    if (moved || !e.shiftKey) e.preventDefault();
    if (moved) { dirty = true; normalize(); }
  });
  body.addEventListener("input", normalize);
  for (const el of [body, title, code, nbIn, tagsIn]) el.addEventListener("input", () => (dirty = true));
  dlg.addEventListener("click", e => { if (e.target.closest("[data-tool], .swatch, #edPin, #edArchive, #edBgDel, [data-mode], #mmOk, #mmDel")) dirty = true; }, true);
  for (const f of [file, bgFile]) f.addEventListener("change", () => (dirty = true));
  // Incolla come testo semplice: niente stili o script da altre pagine.
  body.addEventListener("paste", e => {
    const text = e.clipboardData?.getData("text/plain");
    if (text == null) return;
    e.preventDefault();
    document.execCommand("insertText", false, text);
  });

  const cmd = (c, v) => { body.focus(); document.execCommand(c, false, v); normalize(); };
  const block = () => { const s = getSelection(); let n = s?.anchorNode; while (n && n !== body && !(n.nodeType === 1 && /^(P|H\d|DIV|LI)$/.test(n.tagName))) n = n.parentNode; return n === body ? null : n; };
  const tools = {
    bold: () => cmd("bold"),
    italic: () => cmd("italic"),
    heading: () => cmd("formatBlock", block()?.tagName === "H2" ? "P" : "H2"),
    list: () => {
      const ul = block()?.closest?.("ul");
      if (ul?.classList.contains("checklist")) { ul.classList.remove("checklist"); normalize(); return; }
      cmd("insertUnorderedList");
    },
    check: () => {
      body.focus();
      let ul = block()?.closest?.("li")?.parentElement;
      if (ul?.tagName !== "UL") {
        if (!getSelection().rangeCount || !body.contains(getSelection().anchorNode)) place(body, true);
        const before = new Set(body.querySelectorAll("ul"));
        cmd("insertUnorderedList");
        ul = [...body.querySelectorAll("ul")].find(u => !before.has(u)) || block()?.closest?.("ul");
        if (ul) ul.classList.remove("checklist"); // appena creato: sotto diventa elenco con caselle
      }
      if (!ul) return;
      ul.classList.toggle("checklist");
      normalize();
    },
    photo: () => file.click(),
    diagram: () => {
      const f = figure("flowchart LR\n  A[Idea] --> B[Nota]");
      const b = block(); const p = document.createElement("p"); p.append(document.createElement("br"));
      if (b && body.contains(b)) b.after(f, p); else body.append(f, p);
      editDiagram(f);
    },
    color: () => sheet.showModal(),
  };
  for (const b of dlg.querySelectorAll("[data-tool]")) {
    b.addEventListener("mousedown", e => e.preventDefault()); // la selezione nel testo resta dov'era
    b.addEventListener("click", () => tools[b.dataset.tool]());
  }

  file.addEventListener("change", async () => {
    const picked = [...file.files]; file.value = "";
    body.focus();
    for (const f of picked) {
      try {
        const img = await shrinkImage(f);
        const name = uniqueName(img.name, new Set(atts.map(a => a.name)));
        atts.push({ name, mime: img.mime, bytes: img.bytes });
        const el = Object.assign(document.createElement("img"), { src: urlOf(name), alt: name });
        el.dataset.att = name;
        const p = document.createElement("p"); p.append(el);
        const b = block();
        if (b && body.contains(b)) b.after(p); else body.append(p);
      } catch { /* immagine non leggibile: si salta */ }
    }
  });

  $("#edBack").onclick = () => dlg.close("save");
  $("#noteDel").onclick = () => dlg.close("delete");
  $("#edShare").onclick = () => dlg.close("share"); // si salva, poi si apre Condividi
  dlg.addEventListener("cancel", e => { e.preventDefault(); dlg.close("save"); });
  dlg.addEventListener("close", () => {
    const n = note, how = dlg.returnValue;
    note = null;
    const md = how === "delete" ? "" : !dirty && n ? n.body : current();
    // Allegati che non compaiono più nel testo: tolti (es. foto cancellata).
    const used = atts.filter(a => a.name === bg || md.includes(`att:${encodeURI(a.name)}`) || !/^image\//.test(a.mime));
    const out = { note: n, how, title: title.value, body: md, format, attachments: used, color, bg, pinned, archived, notebook: cleanNotebook(nbIn.value), tags: parseTags(tagsIn.value) };
    for (const d of [sheet, modeSheet, mmDlg]) if (d.open) d.close();
    ed.style.removeProperty("--bg-img"); ed.classList.remove("has-bg");
    body.innerHTML = "";
    urls.forEach(u => URL.revokeObjectURL(u)); urls = [];
    onClose(out);
  });

  return { open };
}
