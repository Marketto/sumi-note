// Da Markdown (il formato delle note) a HTML per l'editor e la lettura. Logica pura, senza DOM.
// Sicuro: tutto il testo è scappato e si producono solo tag noti; link solo http(s)/mailto/att, immagini solo att/http(s)/data:image.
// Il ritorno da HTML a Markdown lo fa htmlToMarkdown (import/html-md.js): i due insieme fanno andata e ritorno.
// Supporta: titoli #–###, paragrafi, a capo, **grassetto**, _corsivo_ / *corsivo*, ~~barrato~~, `codice`, blocchi ```,
// > citazioni, elenchi puntati e numerati (annidati con 2 spazi), caselle - [ ] / - [x], immagini, link, ---.

const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const safeHref = u => (/^(https?:|mailto:|att:)/i.test(u) ? u : "");
const safeSrc = u => (/^(https?:|att:|data:image\/(png|jpe?g|gif|webp);)/i.test(u) ? u : "");

/** Testo in linea: escape, poi i segni Markdown. img(name) → URL dell'allegato (blob) se serve. */
export function inline(s, img = n => `att:${encodeURI(n)}`) {
  const codes = [];
  let t = String(s).replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
  t = esc(t)
    .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, src) => {
      const name = /^att:/i.test(src) ? decodeURI(src.slice(4)) : "";
      const url = name ? img(name) : safeSrc(src.replace(/&amp;/g, "&"));
      return url ? `<img src="${esc(url)}" alt="${alt}"${name ? ` data-att="${esc(name)}"` : ""}>` : alt;
    })
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, href) => { const h = safeHref(href.replace(/&amp;/g, "&")); return h ? `<a href="${esc(h)}">${label}</a>` : label; })
    .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, "<b>$1</b>")
    .replace(/(^|[^\w*])\*(?=\S)([^*]*?\S)\*(?!\w)/g, "$1<i>$2</i>")
    .replace(/(^|[^\w])_(?=\S)([^_]*?\S)_(?!\w)/g, "$1<i>$2</i>")
    .replace(/~~(?=\S)([\s\S]*?\S)~~/g, "<s>$1</s>");
  return t.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[+i])}</code>`);
}

const LIST = /^(\s*)([-*+]|\d+[.)])\s+(\[( |x|X)\]\s+)?(.*)$/;

/** Markdown → HTML. opts.img(name) dà l'URL di un allegato immagine. */
export function markdownToHtml(md, opts = {}) {
  const img = opts.img;
  const lines = String(md ?? "").replace(/\r\n?/g, "\n").split("\n");
  const out = [];
  let para = [];
  const flush = () => { if (para.length) out.push(`<p>${para.map(l => inline(l, img)).join("<br>")}</p>`); para = []; };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^```/.test(line)) {
      flush();
      const lang = line.slice(3).trim(), code = [];
      while (++i < lines.length && !/^```/.test(lines[i])) code.push(lines[i]);
      out.push(`<pre${lang ? ` data-lang="${esc(lang)}"` : ""}><code>${esc(code.join("\n"))}</code></pre>`);
      continue;
    }
    if (!line.trim()) { flush(); continue; }
    let m;
    if ((m = /^(#{1,6})\s+(.*)$/.exec(line))) { flush(); const n = Math.min(3, m[1].length); out.push(`<h${n}>${inline(m[2], img)}</h${n}>`); continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { flush(); out.push("<hr>"); continue; }
    if (/^>\s?/.test(line)) {
      flush();
      const q = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) q.push(lines[i++].replace(/^>\s?/, ""));
      i--;
      out.push(`<blockquote>${markdownToHtml(q.join("\n"), opts)}</blockquote>`);
      continue;
    }
    if (LIST.test(line)) {
      flush();
      const items = [];
      while (i < lines.length && (m = LIST.exec(lines[i]))) {
        items.push({ depth: Math.floor(m[1].replace(/\t/g, "  ").length / 2), ol: /\d/.test(m[2]), check: m[3] ? (m[4] !== " ") : null, text: m[5] });
        i++;
      }
      i--;
      out.push(renderList(items, img));
      continue;
    }
    para.push(line);
  }
  flush();
  return out.join("");
}

// Elenchi annidati; un elenco con caselle diventa <ul class="checklist"> con data-checked su ogni voce.
function renderList(items, img) {
  let html = "", k = 0;
  const level = depth => {
    const first = items[k];
    const check = first.check !== null, tag = first.ol && !check ? "ol" : "ul";
    html += `<${tag}${check ? ' class="checklist"' : ""}>`;
    while (k < items.length && items[k].depth >= depth) {
      const it = items[k];
      if (it.depth > depth) { level(it.depth); continue; }
      html += it.check !== null ? `<li data-checked="${it.check}">` : "<li>";
      html += inline(it.text, img);
      k++;
      if (k < items.length && items[k].depth > depth) level(items[k].depth);
      html += "</li>";
    }
    html += `</${tag}>`;
  };
  while (k < items.length) level(items[k].depth);
  return html;
}
