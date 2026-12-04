import { test } from "node:test";
import assert from "node:assert/strict";
import { parseKeepDoc, noteFromShare } from "../js/logic/import/keep-doc.js";

test("documento con più note separate da titoli: una nota ciascuna, caselle come liste", () => {
  const html = `<html><head><style>.c1{font-weight:700}</style></head><body>
    <p class="c4 title"><span>Spesa</span></p><p><span>☐ pane</span></p><p><span>☑ latte</span></p>
    <p class="c4 title"><span>Idee viaggio</span></p><p><span>Lisbona a maggio</span></p>
    <h2>Telefono idraulico</h2><p>333 000</p></body></html>`;
  const ns = parseKeepDoc(html, "Spesa", 0);
  assert.deepEqual(ns.map(n => n.title), ["Spesa", "Idee viaggio", "Telefono idraulico"]);
  assert.equal(ns[0].body, "- [ ] pane\n- [x] latte");
  assert.equal(ns[1].body, "Lisbona a maggio");
  assert.ok(ns.every(n => n.notebook === "Google Keep" && n.source === "keep"));
});

test("separatori: linee orizzontali e interruzioni di pagina; note senza titolo", () => {
  const html = `<p>Prima nota</p><p>riga due</p><hr><p>Seconda</p><p style="page-break-before:always">Terza nota</p><p>x</p>`;
  const ns = parseKeepDoc(html, "Doc", 0);
  assert.deepEqual(ns.map(n => n.title), ["Prima nota", "Seconda", "Terza nota"]);
});

test("una sola nota senza separatori: titolo dal nome del documento", () => {
  const [n] = parseKeepDoc("<p>solo testo</p>", "Promemoria", 0);
  assert.equal(n.title, "Promemoria"); assert.equal(n.body, "solo testo");
});

test("condivisione da un'altra app", () => {
  assert.deepEqual((({ title, body }) => ({ title, body }))(noteFromShare({ text: "Spesa\n☐ pane\n☑ latte" }, 0)), { title: "Spesa", body: "- [ ] pane\n- [x] latte" });
  const n = noteFromShare({ title: "Link", text: "guarda", url: "https://example.com" }, 0);
  assert.equal(n.title, "Link"); assert.equal(n.body, "guarda\n\nhttps://example.com"); assert.equal(n.source, "share");
});
