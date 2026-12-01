import { test } from "node:test";
import assert from "node:assert/strict";
import { makeBackup, readBackup } from "../js/logic/backup.js";
import { makeNote } from "../js/logic/note.js";

test("esporta e reimporta le stesse note, allegati compresi", () => {
  const notes = [makeNote({ id: "a", title: "Mele", body: "rosse", tags: ["frutta"], attachments: [{ name: "f.png", mime: "image/png", bytes: new Uint8Array([0, 1, 254, 255]) }] }, 1)];
  assert.deepEqual(readBackup(makeBackup("x", "0.1.0", notes), "x"), notes);
});

test("rifiuta file non validi o di un'altra app", () => {
  assert.throws(() => readBackup("non è json", "x"), /bad-json/);
  assert.throws(() => readBackup(makeBackup("altra", "0.1.0", []), "x"), /bad-app/);
  assert.throws(() => readBackup(JSON.stringify({ app: "x", data: { notes: [{ id: 1 }] } }), "x"), /bad-data/);
});
