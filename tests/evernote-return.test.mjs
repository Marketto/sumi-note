// Ritorno da «Collega Evernote»: con il piano gratuito Evernote si ferma e si torna senza risposta → "blocked".
import { test } from "node:test";
import assert from "node:assert/strict";

const store = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
globalThis.localStorage = store();
globalThis.sessionStorage = store();
globalThis.location = { search: "", pathname: "/sumi-note/", hash: "", origin: "https://marketto.github.io" };
globalThis.history = { replaceState() {} };
const { evernote } = await import("../js/import/evernote.js");

const setPending = ago => {
  localStorage.setItem("sumi.evernote", JSON.stringify({ clientId: "c", pending: Date.now() - ago }));
  sessionStorage.setItem("sumi.oauth", JSON.stringify({ provider: "evernote", verifier: "v", state: "s" }));
};

test("niente in sospeso: nessun ritorno", async () => {
  localStorage.removeItem("sumi.evernote"); sessionStorage.removeItem("sumi.oauth");
  assert.equal(await evernote.finish(), null);
  assert.equal(evernote.planBlocked(), false);
});

test("appena partito (meno di 3 s): non decide ancora", async () => {
  setPending(500);
  assert.equal(await evernote.finish(), null);
});

test("tornato senza risposta: piano gratuito → blocked, la guida parte dal file .enex", async () => {
  setPending(20_000);
  assert.equal(await evernote.finish(), "blocked");
  assert.equal(evernote.planBlocked(), true);
  assert.equal(sessionStorage.getItem("sumi.oauth"), null);
  assert.equal(await evernote.finish(), null, "una volta sola");
});

test("ritorno con accesso negato: false, e il segnale resta finché non si collega", async () => {
  setPending(20_000);
  location.search = "?state=s&error=access_denied";
  assert.equal(await evernote.finish(), false);
  location.search = "";
});

test("scollegare mantiene il segnale del piano", () => {
  evernote.markBlocked();
  evernote.disconnect();
  assert.equal(evernote.planBlocked(), true);
});
