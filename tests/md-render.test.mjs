import { test } from "node:test";
import assert from "node:assert/strict";
import { markdownToHtml, inline } from "../js/logic/md-render.js";
import { htmlToMarkdown } from "../js/logic/import/html-md.js";

test("markdownToHtml: blocchi e in linea", () => {
  assert.equal(markdownToHtml("# Spesa\nPer **sabato** e _domenica_:\nriga due"),
    "<h1>Spesa</h1><p>Per <b>sabato</b> e <i>domenica</i>:<br>riga due</p>");
  assert.equal(markdownToHtml("- [x] pane\n- [ ] latte"), '<ul class="checklist"><li data-checked="true">pane</li><li data-checked="false">latte</li></ul>');
  assert.equal(markdownToHtml("1. uno\n2. due\n  - sotto"), "<ol><li>uno</li><li>due<ul><li>sotto</li></ul></li></ol>");
  assert.equal(markdownToHtml("```mermaid\nA-->B\n```"), '<pre data-lang="mermaid"><code>A--&gt;B</code></pre>');
  assert.equal(markdownToHtml("> citazione"), "<blockquote><p>citazione</p></blockquote>");
});

test("markdownToHtml: sicuro", () => {
  assert.equal(markdownToHtml("<script>alert(1)</script>"), "<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>");
  assert.equal(inline("[x](javascript:void0)"), "x");
  assert.equal(inline("![a](javascript:x)"), "a");
  assert.equal(inline('![f](att:foto%201.jpg)', n => `blob:${n}`), '<img src="blob:foto 1.jpg" alt="f" data-att="foto 1.jpg">');
  assert.equal(inline("`<b>`"), "<code>&lt;b&gt;</code>");
});

test("andata e ritorno Markdown → HTML → Markdown", () => {
  const md = "# Spesa\n\nPer **sabato** e _domenica_:\n\n- [x] pane\n- [ ] latte\n\n1. uno\n2. due\n\n![frigo](att:frigo.jpg)\n\n[sito](https://example.com)";
  assert.equal(htmlToMarkdown(markdownToHtml(md)), md);
});
