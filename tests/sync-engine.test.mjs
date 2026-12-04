// Motore di sincronizzazione con un cloud finto in memoria e due «dispositivi».
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeNote } from "../js/logic/note.js";

const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
Object.assign(globalThis, { addEventListener() {}, setInterval: () => 0, document: { addEventListener() {}, hidden: false }, localStorage: store() });
Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true });
const { createSync } = await import("../js/sync/engine.js");

function fakeCloud() {
  const files = new Map(); let n = 0;
  return {
    files,
    p: {
      id: "fake", name: "Cloud", ready: () => true, connected: () => true, renamesInPlace: false,
      async list() { return [...files].filter(([k]) => k.endsWith(".md")).map(([k, v]) => ({ name: k, rev: v.rev, ref: k })); },
      async read(ref) { return new TextDecoder().decode(files.get(ref).bytes); },
      async readBytes(ref) { if (!files.has(ref)) throw new Error("not-found"); return files.get(ref).bytes; },
      async write(name, text) { return this.writeBytes(name, new TextEncoder().encode(text)); },
      async writeBytes(name, bytes) { files.set(name, { bytes, rev: `r${++n}` }); return { rev: `r${n}`, ref: name }; },
      async remove(ref) { files.delete(ref); },
      async findRef(name) { return name; },
    },
  };
}
function device(cloud, choice = "both") {
  const db = new Map(), ls = store();
  const api = { all: async () => [...db.values()], put: async ns => ns.forEach(x => db.set(x.id, structuredClone(x))), del: async ids => ids.forEach(id => db.delete(id)) };
  let sync;
  const use = () => { globalThis.localStorage = ls; };
  return {
    db,
    async run() { use(); sync ??= createSync({ providers: [cloud.p], db: api, onStatus() {}, onChange() {}, onConflict: async () => choice }); await sync.run(); },
  };
}

test("due dispositivi: carica, scarica, modifica, rinomina, conflitto «tienile entrambe», allegati", async () => {
  const cloud = fakeCloud(), A = device(cloud), B = device(cloud);
  const n1 = makeNote({ id: "n1", title: "Spesa", body: "pane", created: 1, attachments: [{ name: "f.png", mime: "image/png", bytes: new Uint8Array([7]) }] });
  A.db.set("n1", n1);
  await A.run();
  assert.deepEqual([...cloud.files.keys()].sort(), ["Spesa [n1].md", "n1~f.png"]);

  await B.run();
  assert.equal(B.db.get("n1").body, "pane");
  assert.deepEqual([...B.db.get("n1").attachments[0].bytes], [7]);

  // B cambia titolo e testo → il file vecchio sparisce, A riceve la modifica.
  B.db.set("n1", { ...B.db.get("n1"), title: "Spesa casa", body: "pane e latte", updated: 2 });
  await B.run();
  assert.ok(cloud.files.has("Spesa casa [n1].md") && !cloud.files.has("Spesa [n1].md"));
  await A.run();
  assert.equal(A.db.get("n1").body, "pane e latte");

  // Modifiche diverse su A e B: B carica per primo, A trova il conflitto e tiene entrambe.
  A.db.set("n1", { ...A.db.get("n1"), body: "versione A", updated: 3 });
  B.db.set("n1", { ...B.db.get("n1"), body: "versione B", updated: 4 });
  await B.run(); await A.run();
  const bodies = [...A.db.values()].map(n => n.body).sort();
  assert.deepEqual(bodies, ["versione A", "versione B"]);
  assert.equal([...cloud.files.keys()].filter(k => k.endsWith(".md")).length, 2);
  await B.run();
  assert.deepEqual([...B.db.values()].map(n => n.body).sort(), ["versione A", "versione B"]);

  // Cancellata su B → sparisce dal cloud e poi da A.
  B.db.delete("n1"); await B.run(); await A.run();
  assert.equal(A.db.has("n1"), false);
});

test("stessa nota uguale da tutte e due le parti alla prima sincronizzazione: nessun conflitto", async () => {
  const cloud = fakeCloud(); let asked = 0;
  const A = device(cloud), B = device(cloud);
  const n = makeNote({ id: "z", title: "Uguale", body: "x", created: 1 });
  A.db.set("z", n); await A.run();
  B.db.set("z", structuredClone(n));
  globalThis.localStorage = store();
  const { createSync: cs } = await import("../js/sync/engine.js");
  const s = cs({ providers: [cloud.p], db: { all: async () => [...B.db.values()], put: async () => {}, del: async () => {} }, onStatus() {}, onChange() {}, onConflict: async () => { asked++; return null; } });
  await s.run();
  assert.equal(asked, 0);
});

test("nota vecchia (senza trashed/format/bg) identica sui due dispositivi: nessuna domanda di conflitto", async () => {
  const cloud = fakeCloud();
  let asked = 0;
  const mk = () => {
    const db = new Map(), ls = store();
    const api = { all: async () => [...db.values()], put: async ns => ns.forEach(x => db.set(x.id, structuredClone(x))), del: async ids => ids.forEach(id => db.delete(id)) };
    let sync;
    return { db, async run() { globalThis.localStorage = ls; sync ??= createSync({ providers: [cloud.p], db: api, onStatus() {}, onChange() {}, onConflict: async () => { asked++; return null; } }); await sync.run(); } };
  };
  const A = mk(), B = mk();
  const old = { id: "o1", title: "Vecchia", body: "uguale", notebook: "", tags: [], pinned: false, archived: false, color: "", created: 1, updated: 1, source: "keep", attachments: [] };
  A.db.set("o1", structuredClone(old)); await A.run();
  B.db.set("o1", structuredClone(old)); await B.run();      // B la ha già (stessa nota, salvata «alla vecchia»)
  A.db.set("o1", { ...A.db.get("o1"), updated: 1 }); await A.run();
  await B.run();
  assert.equal(asked, 0);
});
