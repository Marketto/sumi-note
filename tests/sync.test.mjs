import { test } from "node:test";
import assert from "node:assert/strict";
import { noteToMd, mdToNote, fileName, idFromName, noteHash } from "../js/logic/sync/md.js";
import { planSync } from "../js/logic/sync/plan.js";
import { makeNote } from "../js/logic/note.js";

test("nota → .md → nota: tutto uguale, allegati collegati ai file accanto", () => {
  const n = makeNote({ id: "ab12", title: "Spesa: «casa»", body: "- [ ] pane\n\n![foto è.png](att:foto%20%C3%A8.png)", notebook: "Casa", tags: ["a", "b"], pinned: true, color: "yellow", created: 1700000000000, updated: 1700000500000, source: "keep",
    attachments: [{ name: "foto è.png", mime: "image/png", bytes: new Uint8Array([1]) }] });
  const md = noteToMd(n);
  assert.match(md, /^---\nid: "ab12"\n/);
  assert.match(md, /!\[foto è\.png\]\(ab12~foto%20%C3%A8\.png\)/);
  const back = mdToNote(md, fileName(n));
  const { attachments, ...rest } = back, { attachments: a0, ...rest0 } = n;
  assert.deepEqual(rest, rest0);
  assert.deepEqual(attachments, [{ name: "foto è.png", mime: "image/png", file: "ab12~foto è.png" }]);
  assert.equal(fileName(n), "Spesa «casa» [ab12].md");
  assert.equal(idFromName(fileName(n)), "ab12");
});

test("file .md scritto a mano (senza intestazione) diventa una nota", () => {
  const n = mdToNote("Ciao\nmondo", "Promemoria.md", 5);
  assert.equal(n.title, "Promemoria"); assert.equal(n.body, "Ciao\nmondo"); assert.match(n.id, /^f/);
  assert.equal(mdToNote("x", "Promemoria.md").id, n.id); // stesso nome, stesso id
});

test("impronta: cambia col contenuto, non coi byte degli allegati", () => {
  const n = makeNote({ id: "x", title: "a", body: "b", created: 1 });
  assert.equal(noteHash(n), noteHash({ ...n }));
  assert.notEqual(noteHash(n), noteHash({ ...n, body: "c" }));
});

test("piano a tre vie", () => {
  const base = { same: { rev: "1", hash: 1 }, up: { rev: "1", hash: 1 }, down: { rev: "1", hash: 1 }, both: { rev: "1", hash: 1 }, goneR: { rev: "1", hash: 1 }, goneL: { rev: "1", hash: 1 }, goneRchanged: { rev: "1", hash: 1 } };
  const local = [{ id: "same", hash: 1 }, { id: "up", hash: 2 }, { id: "down", hash: 1 }, { id: "both", hash: 2 }, { id: "goneR", hash: 1 }, { id: "goneRchanged", hash: 9 }, { id: "newL", hash: 3 }];
  const remote = [{ id: "same", rev: "1" }, { id: "up", rev: "1" }, { id: "down", rev: "2" }, { id: "both", rev: "2" }, { id: "goneL", rev: "1" }, { id: "newR", rev: "1" }];
  assert.deepEqual(planSync(local, remote, base), {
    upload: ["up", "goneRchanged", "newL"], download: ["down", "newR"], deleteRemote: ["goneL"], deleteLocal: ["goneR"], conflicts: ["both"],
  });
});

test("prima sincronizzazione con la stessa nota da tutte e due le parti: conflitto (lo risolve chi esegue se uguale)", () => {
  assert.deepEqual(planSync([{ id: "a", hash: 1 }], [{ id: "a", rev: "r" }], {}).conflicts, ["a"]);
});

import { noteToMd as toMd2, mdToNote as fromMd2, noteHash as hash2 } from "../js/logic/sync/md.js";
test("nota salvata prima dei campi nuovi (bg, format, trashed): stessa impronta dopo il giro nel cloud", () => {
  const old = { id: "a1", title: "T", body: "x", notebook: "", tags: [], pinned: false, archived: false, color: "", created: 0, updated: 0, source: "keep", attachments: [] };
  assert.equal(hash2(fromMd2(toMd2(old), "T.md", 0)), hash2(old));
  assert.equal(hash2({ ...old, trashed: 0, bg: "", format: "" }), hash2(old));
});

import { sameContent } from "../js/logic/sync/md.js";
test("stesso contenuto: date diverse e Markdown scritto in modo diverso non contano", () => {
  const a = { id: "x", title: "Locali", body: "Primavalle:\n- Pizzeria", notebook: "", tags: [], created: 1, updated: 1, attachments: [] };
  assert.ok(sameContent(a, { ...a, body: "Primavalle:\n\n- Pizzeria", updated: 99 }));
  assert.ok(!sameContent(a, { ...a, body: "Primavalle:\n\n- Pizzeria al taglio" }));
  assert.ok(!sameContent(a, { ...a, notebook: "Roma" }));
});

test("campi della condivisione (link, sharedWith): nota vecchia, stessa impronta", () => {
  const old = { id: "a2", title: "T", body: "x", notebook: "", tags: [], pinned: false, archived: false, color: "", created: 0, updated: 0, source: "", attachments: [] };
  assert.equal(hash2(fromMd2(toMd2(old), "T.md", 0)), hash2(old));
  const s = { ...old, link: "abc", sharedWith: ["anna@example.com"] };
  const back = fromMd2(toMd2(s), "T.md", 0);
  assert.deepEqual([back.link, back.sharedWith], ["abc", ["anna@example.com"]]);
});
