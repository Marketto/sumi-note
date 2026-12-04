import { test } from "node:test";
import assert from "node:assert/strict";
import { notebookTree, tagCounts, filterNotes, parseTags, cleanNotebook, thumbOf } from "../js/logic/organize.js";

const N = [
  { id: 1, title: "Torta", body: "farina, uova", notebook: "Casa / Ricette", tags: ["dolci"], pinned: false, archived: false },
  { id: 2, title: "Spesa", body: "latte", notebook: "Casa", tags: ["spesa", "dolci"], pinned: true, archived: false },
  { id: 3, title: "Riunione", body: "Budget città", notebook: "Lavoro", tags: [], pinned: false, archived: false },
  { id: 4, title: "Vecchia", body: "x", notebook: "Lavoro", tags: ["spesa"], pinned: false, archived: true },
  { id: 5, title: "Libera", body: "y", notebook: "", tags: [], pinned: false, archived: false },
];

test("albero dei taccuini con sottocartelle e conteggi (archivio escluso)", () => {
  assert.deepEqual(notebookTree(N), [
    { path: "Casa", name: "Casa", depth: 0, count: 2 },
    { path: "Casa / Ricette", name: "Ricette", depth: 1, count: 1 },
    { path: "Lavoro", name: "Lavoro", depth: 0, count: 1 },
  ]);
  assert.deepEqual(tagCounts(N), [{ tag: "dolci", count: 2 }, { tag: "spesa", count: 1 }]);
});

test("viste e ricerca", () => {
  const ids = (v, q) => filterNotes(N, v, q).map(n => n.id);
  assert.deepEqual(ids("all"), [1, 2, 3, 5]);
  assert.deepEqual(ids("nb:Casa"), [1, 2], "il taccuino include le sottocartelle");
  assert.deepEqual(ids("nb:Casa / Ricette"), [1]);
  assert.deepEqual(ids("tag:spesa"), [2]);
  assert.deepEqual(ids("pinned"), [2]);
  assert.deepEqual(ids("archived"), [4]);
  assert.deepEqual(ids("all", "CITTA"), [3], "senza accenti né maiuscole");
  assert.deepEqual(ids("all", "casa uova"), [1], "tutte le parole");
});

test("etichette, taccuino, miniatura", () => {
  assert.deepEqual(parseTags("#idee, viaggi  Idee #lavoro"), ["idee", "viaggi", "lavoro"]);
  assert.equal(cleanNotebook(" casa/ ricette /"), "casa / ricette");
  const n = { body: "![s](att:sfondo.jpg) testo ![f](att:foto%201.jpg)", bg: "sfondo.jpg", attachments: [{ name: "sfondo.jpg", mime: "image/jpeg" }, { name: "foto 1.jpg", mime: "image/jpeg" }] };
  assert.equal(thumbOf(n), "foto 1.jpg");
  assert.equal(thumbOf({ body: "niente", attachments: [] }), "");
});

test("cestino: le note cestinate escono da tutte le viste tranne «trash»", () => {
  const M = [...N, { id: 6, title: "Buttata", body: "z", notebook: "Casa", tags: ["dolci"], trashed: 5 }];
  assert.deepEqual(filterNotes(M, "trash").map(n => n.id), [6]);
  assert.ok(!filterNotes(M, "all").some(n => n.id === 6));
  assert.ok(!filterNotes(M, "nb:Casa").some(n => n.id === 6));
  assert.equal(notebookTree(M)[0].count, 2);
  assert.deepEqual(tagCounts(M)[0], { tag: "dolci", count: 2 });
});
