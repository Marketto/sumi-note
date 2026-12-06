// Interfaccia della sincronizzazione: sezione «Sincronizza» nelle Impostazioni (P1), riga di stato sotto la barra (P5),
// finestra di confronto per i conflitti (P8). Il lavoro lo fa js/sync/engine.js.
import { t } from "./i18n.js";
import { toast } from "./ui.js";
import { createSync, finishOAuth } from "./sync/engine.js";
import { dropbox } from "./sync/dropbox.js";
import { gdrive } from "./sync/gdrive.js";
import { syncShared } from "./sync/shared.js";
import { markdownToHtml } from "./logic/md-render.js";
import { sanitizeHtml } from "./sanitize.js";

const $ = s => document.querySelector(s);
const PROVIDERS = [dropbox, gdrive];
const time = ms => new Date(ms).toLocaleTimeString(document.documentElement.lang || undefined, { hour: "2-digit", minute: "2-digit" });
const byId = id => PROVIDERS.find(p => p.id === id);

/** db: { all, put, del }; onChange(): ridisegna le note; say(event, mood): mascotte. Restituisce { changed() } da chiamare dopo ogni modifica locale. */
export async function setupSync({ db, onChange, say }) {
  const strip = $("#syncStrip"), act = $("#syncAct");
  let last = { state: "off" };

  const paint = s => {
    last = s;
    strip.hidden = s.state === "off";
    const p = byId(s.provider);
    const [ic, text, button] = {
      syncing: ["ic-refresh", t("sync.syncing")],
      ok: ["ic-check", t("sync.ok", { time: time(s.at || Date.now()) })],
      offline: ["ic-cloud", t("sync.offline")],
      tap: ["ic-info", t("sync.tap", { cloud: p?.name || "" }), t("sync.resume")],
      error: ["ic-info", t("sync.error", { cloud: p?.name || "" }), t("sync.retry")],
    }[s.state] || ["ic-cloud", ""];
    $("#syncIc").className = `ic ${ic}`;
    $("#syncTxt").textContent = text;
    act.hidden = !button; act.textContent = button || "";
    strip.dataset.state = s.state;
    $("#syncLast").textContent = s.at ? t("sync.last", { time: time(s.at) }) : "";
    paintSettings();
  };

  const sync = createSync({ providers: PROVIDERS, db, onStatus: paint, onChange, onConflict: askConflict,
    extra: { gdrive: args => syncShared({ ...args, onGone: n => toast(t("share.gone", { title: n.title || t("note.untitled") })) }) } });

  act.onclick = async () => {
    const p = byId(last.provider);
    if (last.state === "tap" && p?.resume) { try { await p.resume(); } catch { return; } }
    sync.run();
  };
  $("#syncNow").onclick = () => sync.run();

  function paintSettings() {
    const ready = PROVIDERS.filter(p => p.ready());
    $("#syncNone").hidden = ready.length > 0;
    $("#syncNow").hidden = !sync.active().length;
    $("#clouds").replaceChildren(...ready.map(p => {
      const li = document.createElement("li"), on = p.connected();
      const name = Object.assign(document.createElement("b"), { textContent: p.name });
      const st = Object.assign(document.createElement("span"), { className: on ? "ok" : "muted", textContent: on ? t("sync.connected") : "" });
      const b = Object.assign(document.createElement("button"), { type: "button", className: on ? "btn soft" : "btn", textContent: on ? t("sync.disconnect") : t("sync.connect") });
      b.setAttribute("aria-label", `${b.textContent} ${p.name}`);
      b.onclick = async () => {
        if (on) { await sync.disconnect(p); toast(t("sync.disconnected", { cloud: p.name })); paintSettings(); return; }
        try { await p.connect(); } catch { toast(t("sync.connectFail", { cloud: p.name })); return; } // Dropbox lascia la pagina e torna qui
        say("syncOn", "wow"); paintSettings(); sync.run();
      };
      const who = Object.assign(document.createElement("span"), { className: "who" }); who.append(name, st);
      li.append(who, b); return li;
    }));
  }

  // Nuovo dispositivo (2026-12-06 P7): «Ritrova le mie note» nel benvenuto → scegli il cloud, accesso, sincronizza.
  function openRestore() {
    const dlg = $("#restoreDlg"), ready = PROVIDERS.filter(p => p.ready());
    $("#restoreList").replaceChildren(...ready.map(p => {
      const b = Object.assign(document.createElement("button"), { type: "button", className: "btn soft" });
      b.innerHTML = '<i class="ic ic-cloud" aria-hidden="true"></i>';
      b.append(Object.assign(document.createElement("span"), { textContent: p.name }));
      b.onclick = async () => {
        if (!p.connected()) { try { await p.connect(); } catch { toast(t("sync.connectFail", { cloud: p.name })); return; } } // Dropbox lascia la pagina e torna qui
        dlg.close(); say("syncOn", "wow"); toast(t("restore.going", { cloud: p.name })); sync.run();
      };
      return b;
    }));
    if (!ready.length) $("#restoreList").append(Object.assign(document.createElement("p"), { className: "muted small", textContent: t("sync.none") }));
    $("#restoreFile").onclick = () => { dlg.close(); $("#importFile").click(); };
    dlg.showModal();
  }
  $("#restoreBtn").onclick = openRestore;

  // Conflitti (P8): una finestra per nota, con le due versioni affiancate.
  const queue = [];
  let showing = false;
  function askConflict(c) { return new Promise(res => { queue.push({ ...c, res }); if (!showing) nextConflict(); }); }
  const urls = [];
  function nextConflict() {
    const c = queue.shift();
    if (!c) { showing = false; return; }
    showing = true;
    const dlg = $("#conflict"), side = (sel, n, label) => {
      $(`${sel} b`).textContent = label;
      $(`${sel} .cmp-t`).textContent = n.title || t("note.untitled");
      // Testo come si vede nella nota (non il codice): foto con i byte già qui, le altre col solo nome.
      const img = name => { const a = n.attachments?.find(x => x.name === name && x.bytes); if (!a) return ""; const u = URL.createObjectURL(new Blob([a.bytes], { type: a.mime })); urls.push(u); return u; };
      $(`${sel} .cmp-b`).innerHTML = n.format === "html" ? sanitizeHtml(n.body.slice(0, 4000), { img }) : markdownToHtml(n.body.slice(0, 4000), { img });
    };
    $("#conflictT").textContent = t("sync.conflictT", { title: c.local.title || t("note.untitled") });
    side("#cmpL", c.local, t("sync.here", { time: time(c.local.updated) }));
    side("#cmpR", c.remote, `${c.provider.name} · ${time(c.remote.updated)}`);
    $("#keepRemote").textContent = t("sync.keepRemote", { cloud: c.provider.name });
    dlg.returnValue = "";
    dlg.onclose = () => { urls.splice(0).forEach(u => URL.revokeObjectURL(u)); c.res(["local", "remote", "both"].includes(dlg.returnValue) ? dlg.returnValue : null); nextConflict(); };
    dlg.showModal();
  }

  // Ritorno da Dropbox dopo «Collega».
  try { const p = await finishOAuth(PROVIDERS); if (p) say("syncOn", "wow"); }
  catch (e) { if (e.provider) toast(t("sync.connectFail", { cloud: e.provider.name })); }
  paint(sync.status());
  sync.schedule(800);
  return { changed: () => sync.schedule(), run: () => sync.run(), gdriveOn: () => gdrive.ready() && gdrive.connected(), dropboxOn: () => dropbox.ready() && dropbox.connected(), gdriveTap: () => gdrive.needsTap(), resumeGdrive: () => gdrive.resume() };
}
