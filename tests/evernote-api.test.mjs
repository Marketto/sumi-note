import { test } from "node:test";
import assert from "node:assert/strict";
import { T, encodeCall, decodeReply, encodeReply, str } from "../js/logic/import/thrift.js";
import * as api from "../js/logic/import/evernote-api.js";
import { md5 } from "../js/logic/import/md5.js";

const enc = s => new TextEncoder().encode(s);

test("thrift: la chiamata ha intestazione, nome e argomenti corretti", () => {
  const b = encodeCall("listTags", { 1: [T.STRING, "tok"] }, 7);
  assert.deepEqual([...b.slice(0, 4)], [0x80, 0x01, 0x00, 0x01]);
  assert.deepEqual([...b.slice(4, 8)], [0, 0, 0, 8]);
  assert.equal(new TextDecoder().decode(b.slice(8, 16)), "listTags");
  assert.deepEqual([...b.slice(16, 20)], [0, 0, 0, 7]);
  assert.deepEqual([...b.slice(20, 23)], [T.STRING, 0, 1]);
  assert.equal(b.at(-1), 0);
});

test("thrift: andata e ritorno di struct, liste, numeri grandi", () => {
  const r = decodeReply(encodeReply("x", { 0: [T.STRUCT, { 1: [T.I64, 1700000000123], 2: [T.LIST, [T.STRING, ["a", "è"]]], 3: [T.BOOL, true], 4: [T.STRUCT, { 9: [T.I32, -5] }] }] }));
  const v = r.result[0];
  assert.equal(v[1], 1700000000123); assert.deepEqual(v[2].map(str), ["a", "è"]); assert.equal(v[3], true); assert.equal(v[4][9], -5);
});

test("Evernote: metadati, nota completa con immagine e taccuino, novità", () => {
  const meta = api.readMetadata(encodeReply("findNotesMetadata", { 0: [T.STRUCT, { 1: [T.I32, 0], 2: [T.I32, 2], 3: [T.LIST, [T.STRUCT, [
    { 1: [T.STRING, "g1"], 2: [T.STRING, "Uno"], 6: [T.I64, 10], 7: [T.I64, 30], 11: [T.STRING, "nb"] },
    { 1: [T.STRING, "g2"], 2: [T.STRING, "Due"], 6: [T.I64, 5], 7: [T.I64, 20], 11: [T.STRING, "nb"] },
  ]]] }] }));
  assert.equal(meta.total, 2);
  assert.deepEqual(api.newerThan(meta.notes, 25).map(m => m.guid), ["g1"]);
  assert.deepEqual(api.newerThan(meta.notes).map(m => m.guid), ["g2", "g1"]);

  const png = enc("png!");
  const note = api.readNote(encodeReply("getNote", { 0: [T.STRUCT, {
    1: [T.STRING, "g1"], 2: [T.STRING, "Viaggio"], 3: [T.STRING, `<en-note><div>Ciao</div><en-media hash="${md5(png)}" type="image/png"/></en-note>`],
    6: [T.I64, 1000], 7: [T.I64, 2000], 11: [T.STRING, "nb"], 12: [T.LIST, [T.STRING, ["t1"]]],
    13: [T.LIST, [T.STRUCT, [{ 3: [T.STRUCT, { 3: [T.STRING, png] }], 4: [T.STRING, "image/png"], 11: [T.STRUCT, { 10: [T.STRING, "mare.png"] }] }]]],
  }] }), { notebooks: new Map([["nb", "Personale"]]), tags: new Map([["t1", "viaggi"]]) }, 0);
  assert.equal(note.title, "Viaggio"); assert.equal(note.notebook, "Personale"); assert.deepEqual(note.tags, ["viaggi"]);
  assert.equal(note.created, 1000); assert.equal(note.updated, 2000); assert.equal(note.source, "evernote");
  assert.equal(note.body, "Ciao\n![mare.png](att:mare.png)");
  assert.deepEqual([...note.attachments[0].bytes], [...png]);
});

test("Evernote: limite di richieste e token scaduto diventano errori chiari", () => {
  const rate = encodeReply("getNote", { 2: [T.STRUCT, { 1: [T.I32, 19], 3: [T.I32, 900] }] });
  assert.throws(() => api.readNote(rate, { notebooks: new Map(), tags: new Map() }), e => e.message === "evernote-rate" && e.rateLimit === 900);
  const auth = encodeReply("listTags", { 1: [T.STRUCT, { 1: [T.I32, 9] }] });
  assert.throws(() => api.readTags(auth), /evernote-auth/);
});
