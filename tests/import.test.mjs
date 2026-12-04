import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { htmlToMarkdown } from "../js/logic/import/html-md.js";
import { md5 } from "../js/logic/import/md5.js";
import { parseEnex } from "../js/logic/import/evernote.js";
import { parseKeepNote } from "../js/logic/import/keep.js";
import { readZip } from "../js/logic/import/zip.js";
import { importFiles } from "../js/logic/import/index.js";
import { dedupe, makeNote, uniqueName } from "../js/logic/note.js";

const enc = s => new TextEncoder().encode(s);

// Zip minimo per i test (compresso con deflate, CRC non controllato dal lettore).
function zip(files) {
  const parts = [], central = []; let off = 0;
  for (const [name, content] of Object.entries(files)) {
    const n = enc(name), raw = typeof content === "string" ? enc(content) : content, data = deflateRawSync(raw);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8);
    h.writeUInt16LE(0x6000, 10); h.writeUInt16LE(0x5b65, 12); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    parts.push(h, n, data);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 6); c.writeUInt16LE(8, 10); c.writeUInt16LE(0x6000, 12); c.writeUInt16LE(0x5b65, 14);
    c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(off, 42);
    central.push(c, n); off += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(central), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(central.length / 2, 8); e.writeUInt16LE(central.length / 2, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return new Uint8Array(Buffer.concat([...parts, cd, e]));
}

test("md5", () => {
  assert.equal(md5(enc("")), "d41d8cd98f00b204e9800998ecf8427e");
  assert.equal(md5(enc("hello")), "5d41402abc4b2a76b9719d911017c592");
  assert.equal(md5(enc("a".repeat(100))), "36a92cc94a9e0fa21f625f8bfb007adf");
});

test("html → markdown: blocchi, stili, liste, spunte, link", () => {
  const md = htmlToMarkdown(`<en-note><div>Ciao <b>mondo</b> &amp; <i>amici</i></div><div><br/></div>
    <h2>Spesa</h2><ul><li>pane</li><li>latte<ul><li>intero</li></ul></li></ul>
    <div><en-todo checked="true"/>fatto</div><div><en-todo checked="false"/>da fare</div>
    <ol><li>uno</li><li>due</li></ol><p>Vai su <a href="https://example.com">sito</a>.</p>
    <blockquote>citazione</blockquote><pre>x = 1\n  y</pre><hr/><table><tr><td>a</td><td>b</td></tr></table></en-note>`);
  assert.match(md, /^Ciao \*\*mondo\*\* & _amici_$/m);
  assert.match(md, /^## Spesa$/m);
  assert.match(md, /^- pane\n- latte\n  - intero$/m);
  assert.match(md, /^- \[x\] fatto\n- \[ \] da fare$/m);
  assert.match(md, /^1\. uno\n2\. due$/m);
  assert.match(md, /\[sito\]\(https:\/\/example\.com\)\./);
  assert.match(md, /^> citazione$/m);
  assert.match(md, /```\nx = 1\n  y\n```/);
  assert.match(md, /^a \| b$/m);
  assert.doesNotMatch(md, /\n{3,}/);
});

test("html → markdown: checklist di Apple e checkbox", () => {
  assert.equal(htmlToMarkdown(`<ul class="checklist"><li class="checked">sì</li><li>no</li></ul>`), "- [x] sì\n- [ ] no");
  assert.equal(htmlToMarkdown(`<li><input type="checkbox" checked> ok</li>`), "- [x] ok");
});

test("Evernote: titolo, testo, etichette, date, immagine collegata con l'MD5", () => {
  const png = enc("finto-png"), b64 = Buffer.from(png).toString("base64"), h = md5(png);
  const xml = `<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE en-export SYSTEM "x"><en-export>
  <note><title>Viaggio &amp; idee</title><content><![CDATA[<?xml version="1.0"?><en-note><div>Prima riga</div><en-media hash="${h}" type="image/png"/></en-note>]]></content>
  <created>20231005T101112Z</created><updated>20231006T080000Z</updated><tag>viaggi</tag><tag>2023</tag>
  <resource><data encoding="base64">${b64.slice(0, 4)}
${b64.slice(4)}</data><mime>image/png</mime><resource-attributes><file-name>mare.png</file-name></resource-attributes></resource>
  <resource><data encoding="base64">${Buffer.from("pdf").toString("base64")}</data><mime>application/pdf</mime></resource></note>
  <note><title></title><content><![CDATA[<en-note><div>Senza titolo</div></en-note>]]></content></note></en-export>`;
  const [a, b] = parseEnex(xml, "Personale", 0);
  assert.equal(a.title, "Viaggio & idee");
  assert.equal(a.notebook, "Personale");
  assert.deepEqual(a.tags, ["viaggi", "2023"]);
  assert.equal(a.created, Date.UTC(2023, 9, 5, 10, 11, 12));
  assert.equal(a.updated, Date.UTC(2023, 9, 6, 8, 0, 0));
  assert.equal(a.attachments.length, 2);
  assert.deepEqual(a.attachments[0].bytes, png);
  assert.match(a.body, /^Prima riga\n!\[mare\.png\]\(att:mare\.png\)/);
  assert.match(a.body, /\[📎 allegato\.pdf\]\(att:allegato\.pdf\)/);
  assert.equal(b.title, "Senza titolo");
});

test("Keep: lista, etichette, colore, fissata, allegato; cestino saltato", () => {
  const files = new Map([["foto.jpg", enc("jpg")]]);
  const n = parseKeepNote({ title: "", listContent: [{ text: "uova", isChecked: true }, { text: "farina", isChecked: false }],
    labels: [{ name: "Casa" }], color: "YELLOW", isPinned: true, isArchived: false, isTrashed: false,
    createdTimestampUsec: 1700000000000000, userEditedTimestampUsec: 1700000500000000,
    attachments: [{ filePath: "foto.jpg", mimetype: "image/jpeg" }] }, files, 0);
  assert.equal(n.title, "uova");
  assert.match(n.body, /^- \[x\] uova\n- \[ \] farina\n\n!\[foto\.jpg\]\(att:foto\.jpg\)$/);
  assert.deepEqual(n.tags, ["Casa"]);
  assert.equal(n.color, "yellow"); assert.equal(n.pinned, true);
  assert.equal(n.created, 1700000000000); assert.equal(n.notebook, "Google Keep");
  assert.equal(parseKeepNote({ textContent: "x", isTrashed: true }), null);
});

test("zip: lettura con deflate", async () => {
  const z = await readZip(zip({ "a/b.txt": "ciao", "__MACOSX/x": "no" }));
  assert.deepEqual(z.map(e => e.name), ["a/b.txt"]);
  assert.equal(new TextDecoder().decode(z[0].bytes), "ciao");
});

test("importFiles: Takeout di Keep, Note di Apple in zip, .enex, doppioni e file sconosciuti", async () => {
  const keep = zip({
    "Takeout/Keep/Spesa.json": JSON.stringify({ title: "Spesa", textContent: "pane", isTrashed: false, userEditedTimestampUsec: 1 }),
    "Takeout/Keep/Spesa.html": "<html>pane</html>",
    "Takeout/Keep/Vecchia.json": JSON.stringify({ title: "Vecchia", textContent: "x", isTrashed: true, userEditedTimestampUsec: 1 }),
    "Takeout/Keep/Labels.txt": "Casa",
  });
  const apple = zip({
    "Note/Lavoro/Riunione.md": "# Riunione\n\nPunti:\n- budget\n\n![](Allegati/lavagna.png)",
    "Note/Lavoro/Allegati/lavagna.png": enc("png"),
    "Note/Ricette/Tiramisù.html": "<html><head><title>Tiramisù</title></head><body><div>Mascarpone</div></body></html>",
  });
  const enex = `<en-export><note><title>Spesa</title><content><![CDATA[<en-note><div>pane</div></en-note>]]></content></note></en-export>`;
  const r = await importFiles([
    { name: "takeout-2026.zip", bytes: keep },
    { name: "Note.zip", bytes: apple },
    { name: "Personale.enex", bytes: enc(enex) },
    { name: "foto.png", bytes: enc("x") },
  ], [makeNote({ title: "Esistente", body: "già qui" })], 0);
  assert.deepEqual(r.counts, { keep: 1, apple: 2 });
  assert.equal(r.duplicates.length, 1); // la nota Spesa di Evernote è uguale a quella di Keep
  const riunione = r.notes.find(n => n.title === "Riunione");
  assert.equal(riunione.notebook, "Lavoro");
  assert.match(riunione.body, /- budget\n\n!\[lavagna\.png\]\(att:lavagna\.png\)/);
  assert.equal(riunione.attachments[0].name, "lavagna.png");
  const tira = r.notes.find(n => n.title === "Tiramisù");
  assert.equal(tira.notebook, "Ricette"); assert.equal(tira.body, "Mascarpone");
  assert.deepEqual(r.skipped, [{ name: "foto.png", why: "unknown" }]);
});

test("importFiles: Takeout completo in più parti → solo Keep, allegati presi dall'altra parte", async () => {
  const part1 = zip({
    "Takeout/Keep/Foto.json": JSON.stringify({ title: "Foto", textContent: "mare", attachments: [{ filePath: "mare.jpg", mimetype: "image/jpeg" }], userEditedTimestampUsec: 1 }),
    "Takeout/Drive/sito/cart.html": "<html><body>{{model.cart}}</body></html>",
    "Takeout/Drive/sito/README.md": "# Progetto",
    "Takeout/archive_browser.html": "<html>indice</html>",
  });
  const part2 = zip({ "Takeout/Keep/mare.jpg": enc("jpg"), "Takeout/Drive/altro.txt": "no" });
  const soloDrive = zip({ "Takeout/Drive/a.txt": "no" });
  const r = await importFiles([
    { name: "takeout-001.zip", bytes: part1 }, { name: "takeout-002.zip", bytes: part2 }, { name: "takeout-drive.zip", bytes: soloDrive },
  ], [], 0);
  assert.deepEqual(r.counts, { keep: 1 });
  assert.equal(r.notes[0].attachments[0].name, "mare.jpg");
  assert.deepEqual(r.skipped, [{ name: "takeout-drive.zip", why: "no-notes" }]);
});

test("doppioni e nomi unici", () => {
  const a = makeNote({ title: "A", body: "x  y" }), b = makeNote({ title: "a", body: "X y" });
  assert.equal(dedupe([a], [b]).duplicates.length, 1);
  const s = new Set();
  assert.deepEqual(["f.png", "f.png", "f.png"].map(n => uniqueName(n, s)), ["f.png", "f-2.png", "f-3.png"]);
});

test("anteprima: gruppi per provenienza e taccuino, scelta a gruppi", async () => {
  const { groups, pickGroups } = await import("../js/logic/import/preview.js");
  const ns = [makeNote({ title: "a", source: "apple", notebook: "Lavoro" }), makeNote({ title: "b", source: "evernote", notebook: "P" }), makeNote({ title: "c", source: "evernote", notebook: "P" }), makeNote({ title: "d", source: "keep", notebook: "Google Keep" })];
  const g = groups(ns);
  assert.deepEqual(g.map(x => [x.source, x.count]), [["evernote", 2], ["keep", 1], ["apple", 1]]);
  assert.deepEqual(pickGroups(ns, [g[0].key, g[2].key]).map(n => n.title), ["a", "b", "c"]);
});
