// Note condivise con me (P2): Drive finto via fetch.
import { test } from "node:test";
import assert from "node:assert/strict";

const ls = new Map();
Object.assign(globalThis, { localStorage: { getItem: k => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, String(v)), removeItem: k => ls.delete(k) }, location: { origin: "https://x", pathname: "/" } });
ls.set("sumi.sync.gdrive", JSON.stringify({ access: "tok", exp: Date.now() + 3600e3 }));
const files = new Map(); // id → { text|bytes, version, trashed }
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(url), id = u.pathname.split("/files/")[1]?.split("/")[0];
  const f = files.get(id);
  const res = (status, body) => ({ status, ok: status < 300, json: async () => body, arrayBuffer: async () => body });
  if (!f) return res(404, {});
  if (opts.method === "PATCH") { f.bytes = new Uint8Array(await opts.body.arrayBuffer()); f.version++; return res(200, { version: String(f.version) }); }
  if (u.searchParams.get("alt") === "media") return res(200, f.bytes.buffer.slice(0));
  return res(200, { version: String(f.version), trashed: !!f.trashed, owners: [{ displayName: "Marco" }] });
};
const { acceptShared, syncShared } = await import("../js/sync/shared.js");
const { noteToMd, mdToNote } = await import("../js/logic/sync/md.js");
const { makeNote } = await import("../js/logic/note.js");
const enc = s => new TextEncoder().encode(s);

const db = new Map(), api = { all: async () => [...db.values()], put: async ns => ns.forEach(n => db.set(n.id, structuredClone(n))), del: async ids => ids.forEach(i => db.delete(i)) };

test("invito accettato, modifiche nei due sensi, nota tolta dall'autore", async () => {
  const owner = makeNote({ id: "s1", title: "Spesa", body: "- [ ] latte ![f](att:f.png)", attachments: [{ name: "f.png", mime: "image/png" }] }, 1);
  files.set("MD1", { bytes: enc(noteToMd(owner)), version: 1 });
  files.set("AT1", { bytes: new Uint8Array([9]), version: 1 });
  const n = await acceptShared([{ id: "MD1", name: "Spesa [s1].md" }, { id: "AT1", name: "s1~f.png" }], api);
  assert.equal(n.title, "Spesa"); assert.deepEqual([...db.get("s1").attachments[0].bytes], [9]);
  assert.equal(db.get("s1").shared.owner, "Marco");

  // l'autore cambia la nota → arriva a me
  files.get("MD1").bytes = enc(noteToMd({ ...owner, body: "- [x] latte ![f](att:f.png)", updated: 5 })); files.get("MD1").version = 2;
  await syncShared({ db: api, onConflict: async () => assert.fail("nessun conflitto") });
  assert.match(db.get("s1").body, /\[x\] latte/);

  // io cambio la nota → va nel suo file
  db.set("s1", { ...db.get("s1"), body: "- [x] latte\n- [ ] uova ![f](att:f.png)", updated: 9 });
  await syncShared({ db: api, onConflict: async () => assert.fail("nessun conflitto") });
  assert.match(mdToNote(new TextDecoder().decode(files.get("MD1").bytes)).body, /uova/);
  assert.equal(files.get("MD1").version, 3);

  // l'autore la elimina → sparisce da me
  files.get("MD1").trashed = true;
  let gone = null;
  await syncShared({ db: api, onConflict: async () => null, onGone: x => (gone = x.title) });
  assert.equal(gone, "Spesa"); assert.equal(db.has("s1"), false);
});
