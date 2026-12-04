// HTML delle note (formato HTML, contenuti incollati o importati) ripulito prima di mostrarlo: solo tag e attributi noti,
// niente script, eventi o stili pericolosi. Lavora sul DOM del browser (DOMParser): i testi restano testi.
const TAGS = new Set(["p", "br", "b", "strong", "i", "em", "u", "s", "del", "strike", "mark", "sup", "sub", "small", "span", "div",
  "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "blockquote", "pre", "code", "a", "img", "hr",
  "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption", "figure", "figcaption"]);
const DROP = new Set(["script", "style", "iframe", "object", "embed", "noscript", "template", "svg", "math", "form", "input", "button", "textarea", "select", "link", "meta", "base"]);
const ATTRS = { a: ["href", "title"], img: ["src", "alt", "title", "data-att", "width", "height"], td: ["colspan", "rowspan"], th: ["colspan", "rowspan"],
  li: ["data-checked"], ul: ["class"], pre: ["data-lang"], ol: ["start"] };
const STYLE = /^(color|background-color|text-align|font-weight|font-style|text-decoration)$/;
const safeUrl = (u, img) => (img ? /^(https?:|att:|blob:|data:image\/(png|jpe?g|gif|webp);)/i : /^(https?:|mailto:|att:|#)/i).test(String(u).trim());

/** html → HTML sicuro. img(name) dà l'URL di un allegato (per «att:nome»). */
export function sanitizeHtml(html, { img } = {}) {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const walk = node => {
    for (const el of [...node.children]) {
      const tag = el.tagName.toLowerCase();
      if (DROP.has(tag)) { el.remove(); continue; }
      walk(el);
      if (!TAGS.has(tag)) { el.replaceWith(...el.childNodes); continue; }
      for (const a of [...el.attributes]) {
        const n = a.name.toLowerCase(), ok = (ATTRS[tag] || []).includes(n) || n === "style";
        if (!ok) { el.removeAttribute(a.name); continue; }
        if (n === "class" && a.value !== "checklist") el.removeAttribute(a.name);
        if ((n === "href" || n === "src") && !safeUrl(a.value, n === "src")) el.removeAttribute(a.name);
        if (n === "style") {
          const keep = String(a.value).split(";").map(x => x.split(":").map(s => s.trim())).filter(([k, v]) => k && v && STYLE.test(k.toLowerCase()) && !/url\(|expression|javascript/i.test(v));
          if (keep.length) el.setAttribute("style", keep.map(([k, v]) => `${k}: ${v}`).join("; ")); else el.removeAttribute("style");
        }
      }
      if (tag === "img") {
        const src = el.getAttribute("src") || "";
        // «att:nome»: con img() diventa l'URL dell'allegato da mostrare (data-att tiene il nome); senza, resta com'è.
        if (/^att:/i.test(src) && img) { const name = decodeURI(src.slice(4)); el.dataset.att = name; const u = img(name); if (u) el.src = u; else el.removeAttribute("src"); }
        if (!el.getAttribute("src")) el.remove();
      }
      if (tag === "a") el.setAttribute("rel", "noopener noreferrer");
    }
  };
  walk(doc.body);
  return doc.body.innerHTML;
}
