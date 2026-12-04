import { test } from "node:test";
import assert from "node:assert/strict";
import * as m from "../js/logic/import/evernote-mcp.js";
import { md5 } from "../js/logic/import/md5.js";

test("risposte JSON e flusso SSE", () => {
  assert.deepEqual(m.readMessages('{"jsonrpc":"2.0","id":1,"result":{}}', "application/json"), [{ jsonrpc: "2.0", id: 1, result: {} }]);
  const sse = 'event: message\ndata: {"jsonrpc":"2.0","method":"x"}\n\nevent: message\ndata: {"jsonrpc":"2.0","id":2,"result":{"ok":true}}\n\n';
  assert.deepEqual(m.readMessages(sse, "text/event-stream").map(x => x.id ?? x.method), ["x", 2]);
});

test("valore dello strumento: structuredContent, JSON nel testo, errore", () => {
  assert.deepEqual(m.toolValue({ structuredContent: { a: 1 } }), { a: 1 });
  assert.deepEqual(m.toolValue({ content: [{ type: "text", text: '{"notes":[]}' }] }), { notes: [] });
  assert.throws(() => m.toolValue({ isError: true, content: [{ type: "text", text: "no" }] }), /evernote-tool/);
});

test("argomenti adattati allo schema reale dello strumento", () => {
  const schema = { inputSchema: { properties: { query: { type: "string" }, max_results: { type: "integer" }, offset: { type: "integer" } } } };
  assert.deepEqual(m.argsFor(schema, { query: "updated:20261201", limit: 50, offset: 100, cursor: "x" }), { query: "updated:20261201", max_results: 50, offset: 100 });
  assert.deepEqual(m.argsFor({ inputSchema: { properties: { noteGuid: { type: "string" } } } }, { id: "g1" }), { noteGuid: "g1" });
});

test("ricerca, nomi, allegati", () => {
  const s = m.readSearch({ results: [{ guid: "g1", title: "Uno", updated: 1700000000 }], nextCursor: "c2" });
  assert.deepEqual(s.items, [{ id: "g1", title: "Uno", updated: 1700000000000 }]); assert.equal(s.cursor, "c2");
  assert.deepEqual([...m.readNames({ notebooks: [{ id: "n1", name: "Lavoro" }] })], [["n1", "Lavoro"]]);
  assert.deepEqual(m.readAttachments({ attachments: [{ id: "a1", fileName: "f.png", mimeType: "image/png" }] }), [{ id: "a1", name: "f.png", mime: "image/png", hash: "" }]);
  const r = m.readAttachmentBytes({ content: [{ type: "resource", resource: { uri: "x", mimeType: "image/png", blob: btoa("abc") } }] });
  assert.equal(new TextDecoder().decode(r.bytes), "abc");
});

test("nota in ENML con immagine, o in testo semplice", () => {
  const png = new TextEncoder().encode("png");
  const n = m.noteFromMcp({ note: { guid: "g", title: "Viaggio", content: `<en-note><div>Ciao</div><en-media hash="${md5(png)}" type="image/png"/></en-note>`, notebookGuid: "n1", tags: ["t1"], created: "2026-01-01T10:00:00Z", updated: 1767261600000 } },
    { notebooks: new Map([["n1", "Personale"]]), tags: new Map([["t1", "viaggi"]]) }, [{ bytes: png, mime: "image/png", name: "mare.png" }], 0);
  assert.equal(n.title, "Viaggio"); assert.equal(n.notebook, "Personale"); assert.deepEqual(n.tags, ["viaggi"]);
  assert.equal(n.body, "Ciao\n![mare.png](att:mare.png)"); assert.equal(n.created, Date.UTC(2026, 0, 1, 10));
  const p = m.noteFromMcp({ title: "Lista", content: "- [ ] pane", notebook: { name: "Casa" } }, undefined, [], 0);
  assert.equal(p.body, "- [ ] pane"); assert.equal(p.notebook, "Casa"); assert.equal(p.source, "evernote");
});

test("diagnostica senza contenuti", () => {
  assert.deepEqual(m.shape({ notes: [{ title: "segreto", n: 1 }, {}] }), { notes: [{ title: "string", n: "number" }, "×2"] });
});
