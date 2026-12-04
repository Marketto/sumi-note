// Trova account e indirizzo del ponte Evernote su Cloudflare partendo dal solo token.
// Uso (in GitHub Actions): CLOUDFLARE_API_TOKEN=… node tools/cf-worker.mjs
// Scrive in $GITHUB_OUTPUT: account=<id> e url=https://<worker>.<sottodominio>.workers.dev
// Non stampa mai il token. Se qualcosa manca esce con 0 e output vuoti.
import { appendFileSync, readFileSync } from "node:fs";

const API = "https://api.cloudflare.com/client/v4";
const token = (process.env.CLOUDFLARE_API_TOKEN || "").trim();
const name = (readFileSync(new URL("../worker/wrangler.toml", import.meta.url), "utf8").match(/^name\s*=\s*"([^"]+)"/m) || [])[1];

async function cf(path) {
  const r = await fetch(API + path, { headers: { authorization: `Bearer ${token}` } });
  const j = await r.json().catch(() => ({}));
  if (!j.success) throw new Error(`${path}: ${(j.errors || []).map((e) => e.code + " " + e.message).join("; ") || r.status}`);
  return j.result;
}

function out(k, v) {
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`);
  else console.log(`${k}=${v}`);
}

let account = (process.env.CLOUDFLARE_ACCOUNT_ID || "").trim();
let url = "";
if (token && name) {
  try {
    if (!account) {
      const list = await cf("/accounts?per_page=50");
      if (list.length !== 1) throw new Error(`il token vede ${list.length} account: imposta CLOUDFLARE_ACCOUNT_ID`);
      account = list[0].id;
    }
    const sub = await cf(`/accounts/${account}/workers/subdomain`);
    if (sub && /^[\w-]+$/.test(sub.subdomain)) url = `https://${name}.${sub.subdomain}.workers.dev`;
  } catch (e) {
    console.log(`::notice::Cloudflare: ${e.message}`);
  }
}
out("account", /^[a-f0-9]{32}$/.test(account) ? account : "");
out("url", url);
if (url) console.log(`Ponte Evernote: ${url}`);
