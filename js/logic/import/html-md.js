// Da HTML (note di Apple, Keep, ENML di Evernote) a Markdown semplice. Logica pura, senza DOM (gira anche in Node).
// Gestisce: paragrafi e div, a capo, titoli, grassetto/corsivo/barrato, link, immagini, elenchi (anche annidati),
// caselle di spunta (en-todo, input checkbox, ul.checklist di Apple), citazioni, codice, tabelle semplici, righe.

const NAMED = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", hellip: "…", mdash: "—", ndash: "–", laquo: "«", raquo: "»",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", euro: "€", copy: "©", reg: "®", trade: "™", deg: "°", middot: "·", bull: "•", times: "×" };
export function decodeEntities(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") { const c = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(c) ? String.fromCodePoint(c) : m; }
    return NAMED[e.toLowerCase()] ?? m;
  });
}

const attrs = s => {
  const o = {};
  for (const m of String(s).matchAll(/([^\s=\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) o[m[1].toLowerCase()] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? "");
  return o;
};
const SKIP = new Set(["script", "style", "head", "title", "noscript"]);
const BLOCK = new Set(["div", "p", "section", "article", "header", "footer", "body", "en-note", "table", "figure", "address", "dl", "dd", "dt"]);
const TOKEN = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<!(?:DOCTYPE|doctype)[^>]*>|<\?[\s\S]*?\?>|<(\/?)([a-zA-Z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)|</g;

export function htmlToMarkdown(html) {
  let out = "", skip = 0, pre = 0, quote = 0, checklist = 0;
  const lists = [], links = [];
  const lastLine = () => out.slice(out.lastIndexOf("\n") + 1);
  const prefix = () => "> ".repeat(quote);
  const nl = (blank = false) => {
    out = out.replace(/[ \t]+$/, "");
    if (!out) return;
    if (!out.endsWith("\n")) out += "\n";
    if (blank && !out.endsWith("\n\n")) out += (quote ? prefix().trimEnd() : "") + "\n";
  };
  const write = s => { if (out.endsWith("\n") || !out) out += prefix(); out += s; };
  const text = t => {
    if (pre) { write(decodeEntities(t).replace(/\n/g, "\n" + prefix())); return; }
    let s = decodeEntities(t).replace(/[\s ]+/g, " ");
    if (!s.trim() && (out.endsWith("\n") || !out || out.endsWith(" "))) return;
    if (out.endsWith("\n") || !out || /\s$/.test(lastLine())) s = s.replace(/^ /, "");
    if (s) write(s);
  };
  const box = checked => { const l = lastLine(); if (/^(> )*\s*([-*]|\d+\.) $/.test(l)) write(checked ? "[x] " : "[ ] "); else { nl(); write(checked ? "- [x] " : "- [ ] "); } };

  for (const m of String(html).matchAll(TOKEN)) {
    const [, cdata, close, rawName, rawAttrs, selfClose, txt] = m;
    if (cdata !== undefined) { if (!skip) text(cdata); continue; }
    if (txt !== undefined || m[0] === "<") { if (!skip) text(txt ?? "<"); continue; }
    if (!rawName) continue;
    const name = rawName.toLowerCase(), a = close ? {} : attrs(rawAttrs);
    if (SKIP.has(name)) { if (close) skip = Math.max(0, skip - 1); else if (!selfClose) skip++; continue; }
    if (skip) continue;
    if (!close) {
      if (BLOCK.has(name)) { name === "p" ? nl(true) : nl(); }
      else if (/^h[1-6]$/.test(name)) { nl(true); write("#".repeat(+name[1]) + " "); }
      else if (name === "br") { out = out.replace(/[ \t]+$/, ""); out += "\n"; }
      else if (name === "hr") { nl(true); write("---"); nl(true); }
      else if (name === "ul" || name === "ol") { nl(); lists.push({ ol: name === "ol", n: 0, check: /checklist/.test(a.class || "") }); }
      else if (name === "li") {
        nl(); const l = lists[lists.length - 1] || { ol: false, n: 0 };
        write("  ".repeat(Math.max(0, lists.length - 1)) + (l.ol ? `${++l.n}. ` : "- "));
        if (l.check || a["data-checked"] !== undefined || /checked|done/.test(a.class || "")) write(/checked|done|true/.test((a.class || "") + a["data-checked"]) ? "[x] " : "[ ] ");
      }
      else if (name === "en-todo") box(a.checked === "true");
      else if (name === "input" && a.type === "checkbox") box("checked" in a);
      else if (name === "b" || name === "strong") write("**");
      else if (name === "i" || name === "em") write("_");
      else if (name === "s" || name === "strike" || name === "del") write("~~");
      else if (name === "code" && !pre) write("`");
      else if (name === "pre") { nl(true); write("```" + (a["data-lang"] || "")); out += "\n"; pre++; }
      else if (name === "blockquote") { nl(true); quote++; }
      else if (name === "a") { links.push(a.href || ""); write("["); }
      else if (name === "img") write(`![${a.alt || ""}](${a.src || ""})`);
      else if (name === "en-media") write(`![](en-media:${a.hash || ""})`);
      else if (name === "tr") nl();
      else if (name === "td" || name === "th") { if (!/^(> )*$/.test(lastLine())) write(" | "); }
    } else {
      if (BLOCK.has(name)) { name === "p" ? nl(true) : nl(); }
      else if (/^h[1-6]$/.test(name)) nl(true);
      else if (name === "ul" || name === "ol") { lists.pop(); nl(!lists.length); }
      else if (name === "b" || name === "strong") write("**");
      else if (name === "i" || name === "em") write("_");
      else if (name === "s" || name === "strike" || name === "del") write("~~");
      else if (name === "code" && !pre) write("`");
      else if (name === "pre") { pre = Math.max(0, pre - 1); nl(); write("```"); nl(true); }
      else if (name === "blockquote") { quote = Math.max(0, quote - 1); nl(true); }
      else if (name === "a") {
        const href = links.pop() || "";
        const i = out.lastIndexOf("["), label = out.slice(i + 1);
        if (!href || href === label || /^(javascript|evernote):/i.test(href)) out = out.slice(0, i) + label; else out += `](${href})`;
      }
    }
  }
  return out.split("\n").map(l => l.replace(/[ \t]+$/, "")).join("\n")
    .replace(/\*\*\*\*|(^|\s)__(?=\s|$)|~~~~/gm, "$1").replace(/\n{3,}/g, "\n\n").trim();
}
