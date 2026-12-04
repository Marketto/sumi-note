import { test } from "node:test";
import assert from "node:assert/strict";
import { makeNote, editNote } from "../js/logic/note.js";
import { gesture, shown, isDelete } from "../js/logic/swipe.js";

test("editNote: cambia titolo e testo, tiene il resto", () => {
  const n = makeNote({ title: "A", body: "x", notebook: "Lavoro", tags: ["t"], source: "keep", created: 1, updated: 2 });
  const e = editNote(n, { title: " B ", body: "y\r\n" }, 9);
  assert.deepEqual({ ...e }, { ...n, title: "B", body: "y", updated: 9 });
  assert.equal(editNote(n, { title: "A", body: "x" }, 9), n, "senza cambi resta uguale");
  assert.equal(editNote(n, { title: " ", body: "" }, 9), null);
});

test("scorrimento: orizzontale elimina oltre il 35%, verticale scorre la pagina", () => {
  assert.equal(gesture(3, 4), "none");
  assert.equal(gesture(-30, 5), "swipe");
  assert.equal(gesture(-10, 30), "scroll");
  assert.equal(shown(20, 300), 0);
  assert.equal(shown(-100, 300), -100);
  assert.ok(shown(-400, 300) > -400);
  assert.equal(isDelete(-90, 300), false);
  assert.equal(isDelete(-110, 300), true);
});

import { colorKey, COLORS } from "../js/logic/colors.js";
test("colori: tavolozza e colori di Keep", () => {
  assert.equal(COLORS.length, 8);
  assert.equal(colorKey("lemon"), "lemon");
  assert.equal(colorKey("YELLOW"), "lemon");
  assert.equal(colorKey("cerulean"), "sky");
  assert.equal(colorKey("DEFAULT"), "");
  assert.equal(colorKey("#ff0000"), "");
});

test("editNote: colore e sfondo contano come modifica", () => {
  const n = makeNote({ title: "A", body: "x", updated: 1 });
  assert.equal(editNote(n, { title: "A", body: "x", color: "sky" }, 5).color, "sky");
  assert.equal(editNote(n, { title: "A", body: "x", bg: "mare.jpg" }, 5).bg, "mare.jpg");
  assert.notEqual(editNote(n, { title: "", body: "", bg: "mare.jpg" }, 5), null, "solo foto di sfondo: la nota resta");
});

test("editNote: taccuino, etichette, fissata, archiviata", () => {
  const n = makeNote({ title: "A", body: "x", updated: 1 });
  const e = editNote(n, { title: "A", body: "x", notebook: "Casa / Ricette", tags: ["dolci"], pinned: true, archived: false }, 7);
  assert.deepEqual([e.notebook, e.tags, e.pinned, e.updated], ["Casa / Ricette", ["dolci"], true, 7]);
  assert.equal(editNote(e, { title: "A", body: "x", notebook: "Casa / Ricette", tags: ["dolci"], pinned: true, archived: false }, 9), e);
});
