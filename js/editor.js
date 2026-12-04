// Editor delle note a tutto schermo (P4 «editor visuale» + P7 «spunta con un tocco», scelti il 2026-12-04).
// Si scrive in modo visuale; sotto la nota resta Markdown: md-render.js per aprire, htmlToMarkdown per salvare.
// Barra: grassetto, corsivo, titolo, elenco, caselle, foto. Le foto si riducono a 1600 px (image.js).
// Si salva da solo quando si chiude (‹, Esc, tasto indietro). Nota vuota = non si salva (o si elimina se esisteva).
import { markdownToHtml } from "./logic/md-render.js";
import { htmlToMarkdown } from "./logic/import/html-md.js";
import { uniqueName } from "./logic/note.js";
import { shrinkImage } from "./image.js";

const $ = s => document.querySelector(s);

export function setupEditor({ t, onClose }) {
  const dlg = $("#noteDlg"), body = $("#noteBody"), title = $("#noteTitle"), file = $("#edFile");
  let note = null, atts = [], urls = [];

  const urlOf = name => {
    const a = atts.find(x => x.name === name);
    if (!a?.bytes) return "";
    const u = URL.createObjectURL(new Blob([a.bytes], { type: a.mime }));
    urls.push(u);
    return u;
  };

  /** Le voci degli elenchi con caselle hanno data-checked (la casella è disegnata dal CSS); le altre no. */
  function normalize() {
    for (const li of body.querySelectorAll("li")) {
      if (li.parentElement?.matches("ul.checklist")) { if (!/^(true|false)$/.test(li.dataset.checked)) li.dataset.checked = "false"; }
      else delete li.dataset.checked;
    }
  }
  const caretLi = () => { let n = getSelection()?.anchorNode; while (n && n !== body && n.nodeName !== "LI") n = n.parentNode; return n?.nodeName === "LI" && n.parentElement?.matches("ul.checklist") ? n : null; };
  const place = (node, end = false) => { const r = document.createRange(); r.selectNodeContents(node); r.collapse(!end); getSelection().removeAllRanges(); getSelection().addRange(r); };
  const toggle = li => { li.dataset.checked = String(li.dataset.checked !== "true"); if (li.dataset.checked === "true") li.parentElement.append(li); };

  /** HTML dell'editor → Markdown: caselle e immagini tornano nella forma della nota. */
  function toMarkdown() {
    const c = body.cloneNode(true);
    c.querySelectorAll("ul.checklist > li").forEach(li => { if (!li.textContent.trim() && !li.querySelector("img")) li.remove(); });
    // Le immagini tornano «att:nome» nel testo (sul clone non si cambia src: il browser proverebbe a caricarle).
    const html = c.innerHTML.replace(/<img\b[^>]*>/g, tag => {
      const name = /data-att="([^"]*)"/.exec(tag)?.[1];
      return name ? tag.replace(/\ssrc="[^"]*"/, ` src="att:${encodeURI(name.replace(/&amp;/g, "&").replace(/&quot;/g, '"'))}"`) : tag;
    });
    return htmlToMarkdown(html);
  }

  function open(n, isNew = !n) {
    note = n || null;
    atts = [...(n?.attachments || [])];
    $("#noteDlgT").textContent = t(isNew ? "note.new" : "note.edit");
    title.value = n?.title || "";
    body.dataset.ph = t("ed.ph");
    body.innerHTML = markdownToHtml(n?.body || "", { img: urlOf });
    normalize();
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
  body.addEventListener("input", normalize);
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
  dlg.addEventListener("cancel", e => { e.preventDefault(); dlg.close("save"); });
  dlg.addEventListener("close", () => {
    const n = note, how = dlg.returnValue;
    note = null;
    const md = how === "delete" ? "" : toMarkdown();
    // Allegati che non compaiono più nel testo: tolti (es. foto cancellata).
    const used = atts.filter(a => md.includes(`att:${encodeURI(a.name)}`) || !/^image\//.test(a.mime));
    const out = { note: n, how, title: title.value, body: md, attachments: used };
    body.innerHTML = "";
    urls.forEach(u => URL.revokeObjectURL(u)); urls = [];
    onClose(out);
  });

  return { open };
}
