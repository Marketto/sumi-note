import { test } from "node:test";
import assert from "node:assert/strict";
import { baseString, sign, signedParams, seal, unseal } from "../worker/src/oauth1.js";
import worker, { allowedReturn, allowedNoteStore } from "../worker/src/index.js";

test("firma OAuth 1.0a: esempio dell'RFC 5849 §1.2", async () => {
  const p = await signedParams({ url: "http://photos.example.net/photos?file=vacation.jpg&size=original", consumerKey: "dpf43f3p2l4k3l03", consumerSecret: "kd94hf93k423kf44",
    token: "nnch734d00sl2jdk", tokenSecret: "pfkkdhi9sl3r4s00", nonce: "kllo9940pd9333jh", timestamp: 1191242096 });
  assert.equal(p.oauth_signature, "tR3+Ty81lMeYAr/Fid0kMTYa/WM=");
});

test("base della firma: codifica e ordine", () => {
  assert.equal(baseString("get", "https://a.b/c?x=1 2", { "a b": "ä" }), "GET&https%3A%2F%2Fa.b%2Fc&a%2520b%3D%25C3%25A4%26x%3D1%25202");
});

test("segreto cifrato: si riapre solo intatto, con la chiave giusta e in tempo", async () => {
  const s = await seal("tok sec", "k");
  assert.equal(await unseal(s, "k"), "tok sec");
  assert.equal(await unseal(s, "altra"), null);
  assert.equal(await unseal(s.slice(0, -2) + "AA", "k"), null);
  assert.equal(await unseal(s, "k", -1), null);
});

test("indirizzi consentiti", () => {
  assert.ok(allowedReturn("https://marketto.github.io/sumi-note/", "https://marketto.github.io"));
  assert.equal(allowedReturn("https://evil.example/", "https://marketto.github.io"), null);
  assert.equal(allowedReturn("javascript:alert(1)", "https://marketto.github.io"), null);
  assert.ok(allowedNoteStore("https://www.evernote.com/shard/s123/notestore", "www.evernote.com"));
  assert.equal(allowedNoteStore("https://www.evernote.com.evil.io/shard/s1/notestore", "www.evernote.com"), null);
  assert.equal(allowedNoteStore("https://www.evernote.com/shard/s1/other", "www.evernote.com"), null);
});

test("senza chiavi risponde «non configurato»; inoltro rifiutato da altre origini", async () => {
  const r = await worker.fetch(new Request("https://w.dev/evernote/start"), {});
  assert.equal(r.status, 503);
  const env = { EVERNOTE_CONSUMER_KEY: "k", EVERNOTE_CONSUMER_SECRET: "s", EVERNOTE_HOST: "www.evernote.com", ALLOWED_ORIGIN: "https://marketto.github.io" };
  const bad = await worker.fetch(new Request("https://w.dev/evernote/edam", { method: "POST", headers: { Origin: "https://evil.example", "X-Edam-Url": "https://www.evernote.com/shard/s1/notestore" }, body: "x" }), env);
  assert.equal(bad.status, 403);
  const ret = await worker.fetch(new Request("https://w.dev/evernote/start?return=https://evil.example/"), env);
  assert.equal(ret.status, 400);
});
