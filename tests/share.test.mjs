import { test } from "node:test";
import assert from "node:assert/strict";
import { shareText, inviteLink, viewLink, shareParams, attName, makeBundle, readBundle, isEmail } from "../js/logic/share.js";

test("testo da condividere: caselle, elenchi, niente segni", () => {
  const n = { title: "Spesa", body: "Per **sabato**:\n\n- [x] pane\n- [ ] latte\n- uova\n\n![f](att:frigo.jpg)\n\n[sito](https://x.it)" };
  assert.equal(shareText(n), "Spesa\n\nPer sabato:\n\n☑ pane\n☐ latte\n• uova\n\nsito (https://x.it)");
  assert.equal(shareText({ title: "H", format: "html", body: "<p><b>ciao</b></p>" }), "H\n\nciao");
});

test("link d'invito e di lettura, parametri", () => {
  const ids = ["1AbCdEfGhIjKlMnOp", "2ZyXwVuTsRqPoNm"];
  const u = new URL(inviteLink(ids));
  assert.deepEqual(shareParams(u.search), { invite: ids });
  assert.deepEqual(shareParams(new URL(viewLink("1AbCdEfGhIjKlMnOp")).search), { view: { provider: "gdrive", id: "1AbCdEfGhIjKlMnOp" } });
  const dbx = "https://www.dropbox.com/scl/fi/abc123/condivisa-n1.json?rlkey=k9z&dl=0";
  assert.deepEqual(shareParams(new URL(viewLink("d:" + dbx)).search), { view: { provider: "dropbox", url: dbx } });
  assert.equal(shareParams("?nota=d." + Buffer.from("https://evil.example/x").toString("base64url")), null);
  assert.equal(shareParams("?nota=<script>"), null);
  assert.equal(attName("n1~foto 1.jpg"), "foto 1.jpg");
});

test("pacchetto della nota per il link: andata e ritorno, solo immagini", () => {
  const b64 = u => Buffer.from(u).toString("base64"), unb64 = s => new Uint8Array(Buffer.from(s, "base64"));
  const n = { title: "T", body: "x ![f](att:f.png)", color: "sky", attachments: [{ name: "f.png", mime: "image/png", bytes: new Uint8Array([1, 2]) }, { name: "a.pdf", mime: "application/pdf", bytes: new Uint8Array([3]) }] };
  const back = readBundle(makeBundle(n, b64), unb64);
  assert.equal(back.body, n.body); assert.equal(back.color, "sky");
  assert.deepEqual(back.attachments.map(a => [a.name, [...a.bytes]]), [["f.png", [1, 2]]]);
  assert.throws(() => readBundle('{"x":1}', unb64));
  assert.ok(isEmail("anna@example.com")); assert.ok(!isEmail("anna@example"));
});
