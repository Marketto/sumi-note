import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { allowedTarget } from "../worker/src/index.js";

const env = { ALLOWED_ORIGIN: "https://marketto.github.io" };

test("solo gli indirizzi di Evernote previsti", () => {
  assert.ok(allowedTarget("https://mcp.evernote.com/mcp"));
  assert.equal(allowedTarget("https://mcp.evernote.com/mcp/../x"), null);
  assert.equal(allowedTarget("https://evil.example/"), null);
});

test("rifiuta altre origini e indirizzi non previsti; risponde al preflight", async () => {
  const pre = await worker.fetch(new Request("https://w.dev/proxy?url=https://mcp.evernote.com/mcp", { method: "OPTIONS" }), env);
  assert.equal(pre.status, 204); assert.equal(pre.headers.get("Access-Control-Allow-Origin"), env.ALLOWED_ORIGIN);
  const bad = await worker.fetch(new Request("https://w.dev/proxy?url=https://mcp.evernote.com/mcp", { method: "POST", headers: { Origin: "https://evil.example" }, body: "{}" }), env);
  assert.equal(bad.status, 403);
  const other = await worker.fetch(new Request("https://w.dev/proxy?url=https://example.com/", { method: "POST", headers: { Origin: env.ALLOWED_ORIGIN }, body: "{}" }), env);
  assert.equal(other.status, 400);
});

test("inoltra metodo, intestazioni utili e corpo; espone la sessione MCP", async () => {
  const real = globalThis.fetch;
  let seen;
  globalThis.fetch = async (u, o) => { seen = { u, o }; return new Response('{"ok":1}', { status: 200, headers: { "Content-Type": "application/json", "Mcp-Session-Id": "s1", "Set-Cookie": "x=1" } }); };
  try {
    const r = await worker.fetch(new Request("https://w.dev/proxy?url=https://mcp.evernote.com/mcp", { method: "POST", headers: { Origin: env.ALLOWED_ORIGIN, Authorization: "Bearer t", Cookie: "no", "Content-Type": "application/json" }, body: "{}" }), env);
    assert.equal(seen.u, "https://mcp.evernote.com/mcp"); assert.equal(seen.o.headers.get("authorization"), "Bearer t"); assert.equal(seen.o.headers.get("cookie"), null);
    assert.equal(r.headers.get("Mcp-Session-Id"), "s1"); assert.equal(r.headers.get("Set-Cookie"), null);
    assert.equal(await r.text(), '{"ok":1}');
  } finally { globalThis.fetch = real; }
});

import { dropboxLink } from "../worker/src/index.js";
test("link di Dropbox: solo www.dropbox.com/scl/fi con rlkey, scaricato con dl=1", async () => {
  assert.equal(dropboxLink("https://www.dropbox.com/scl/fi/abc123/condivisa-n1.json?rlkey=k9z&dl=0"), "https://www.dropbox.com/scl/fi/abc123/condivisa-n1.json?rlkey=k9z&dl=1");
  assert.equal(dropboxLink("https://www.dropbox.com/scl/fi/abc123/x.json"), null, "senza rlkey");
  assert.equal(dropboxLink("https://evil.example/scl/fi/a/b?rlkey=k"), null);
  assert.equal(dropboxLink("https://www.dropbox.com/home?rlkey=k"), null);
  const real = globalThis.fetch; let seen;
  globalThis.fetch = async u => { seen = u; return new Response('{"sumi":1}', { status: 200 }); };
  try {
    const ok = await worker.fetch(new Request("https://w.dev/dropbox?url=" + encodeURIComponent("https://www.dropbox.com/scl/fi/abc123/c.json?rlkey=k9z&dl=0"), { headers: { Origin: env.ALLOWED_ORIGIN } }), env);
    assert.equal(ok.status, 200); assert.equal(seen, "https://www.dropbox.com/scl/fi/abc123/c.json?rlkey=k9z&dl=1");
    assert.equal(ok.headers.get("Access-Control-Allow-Origin"), env.ALLOWED_ORIGIN); assert.equal(await ok.text(), '{"sumi":1}');
    const bad = await worker.fetch(new Request("https://w.dev/dropbox?url=x", { headers: { Origin: "https://evil.example" } }), env);
    assert.equal(bad.status, 403);
  } finally { globalThis.fetch = real; }
});
