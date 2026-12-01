// R17: lavoro in background. Le elaborazioni pesanti girano in un Web Worker (l'interfaccia non si blocca) e,
// con CONFIG.background, continuano anche con l'app nascosta o lo schermo spento (js/background.js).
// Uso: const r = await runInWorker(new URL("./workers/mio.worker.js", import.meta.url), dati,
//        { onProgress: p => barra(p), title: "Elaboro…", label: p => `${Math.round(p * 100)}%`, done: "Fatto!", stop: () => ctl.abort() });
// Il worker risponde con { progress: 0..1 } durante il lavoro e { result } oppure { error } alla fine.
import * as bg from "./background.js";

let active = 0;
const guard = e => { e.preventDefault(); e.returnValue = ""; }; // avvisa se si chiude a metà
export async function runInWorker(url, data, { onProgress, title, label, done, stop } = {}) {
  await bg.ask(); // la prima volta: continuare fuori dall'app?
  return new Promise((resolve, reject) => {
    const w = new Worker(url, { type: "module" });
    let ended = false;
    if (active++ === 0) addEventListener("beforeunload", guard);
    bg.begin({ title, stop: () => { stop?.(); finish(); reject(new Error("stopped")); } });
    const finish = (msg) => {
      if (ended) return; ended = true;
      w.terminate(); bg.end(msg);
      if (--active === 0) removeEventListener("beforeunload", guard);
    };
    w.onmessage = ({ data: m }) => {
      if ("progress" in m) { onProgress?.(m.progress); if (label) bg.update(label(m.progress)); }
      else if ("error" in m) { finish(); reject(new Error(m.error)); }
      else { finish(done); resolve(m.result); }
    };
    w.onerror = e => { finish(); reject(e); };
    w.postMessage(data);
  });
}
export const busy = () => active > 0;
