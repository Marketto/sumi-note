// R17: lavoro in secondo piano (tecnica di Schiaccia PDF, `sfondo.js`, R-APP-05…08 e 23).
// Chrome su Android non congela una pagina che riproduce audio: durante i lavori lunghi suona un <audio> in loop
// (tono a 17 kHz, −50 dB: non si sente; niente basse frequenze, che alcuni telefoni trasformano in vibrazione).
// Il tono porta anche il riquadro del lettore (Media Session) con l'avanzamento e i pulsanti per fermare.
// In più: una notifica silenziosa quando l'app va in secondo piano (icona nella barra), la notifica dell'esito
// a lavoro finito e lo schermo tenuto acceso mentre l'app è aperta. Su iPhone la pagina si ferma comunque:
// lì si avvisa di restare nell'app. Si attiva solo con CONFIG.background e con il sì dell'utente.
// Uso: await bg.ask(); bg.begin({ title, stop }); bg.update("3 di 10 · 30%"); … bg.end(t("bg.done"));
import { CONFIG } from "./config.js";
import { t } from "./i18n.js";
import { toast } from "./ui.js";

const KEY = `${CONFIG.id}:bg`;
const EVERY = 20_000; // riquadro e avanzamento: al massimo ogni 20 s (su alcuni telefoni ogni aggiornamento vibra)
export const ios = typeof navigator !== "undefined" && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

/** WAV PCM 16 bit mono: 12 s (720 periodi esatti) di tono a 17 kHz e ampiezza 100/32767 (≈ −50 dB). Funzione pura. */
export function humWav({ sr = 44100, sec = 12, hz = 17000, amp = 100 } = {}) {
  const k = sr * sec, b = new ArrayBuffer(44 + k * 2), v = new DataView(b);
  const w = (o, x) => { for (let i = 0; i < x.length; i++) v.setUint8(o + i, x.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + k * 2, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, k * 2, true);
  for (let i = 0; i < k; i++) v.setInt16(44 + i * 2, Math.round(Math.sin((2 * Math.PI * hz * i) / sr) * amp), true);
  return b;
}

const pref = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const enabled = () => !!CONFIG.background && !ios && pref() === "1";
/** Stato per le Impostazioni: "off" (non serve), "ios", "ask" (mai chiesto), "no", "yes", "yes-no-notes". */
export function state() {
  if (!CONFIG.background) return "off";
  if (ios) return "ios";
  const p = pref();
  if (p === null) return "ask";
  if (p !== "1") return "no";
  return typeof Notification !== "undefined" && Notification.permission === "denied" ? "yes-no-notes" : "yes";
}

/** La prima volta che parte un lavoro lungo: continuare fuori dall'app e avvisare alla fine? (ricordato) */
let iosSaid = false;
export async function ask({ again = false } = {}) {
  if (!CONFIG.background) return;
  if (ios) { if (!iosSaid) { iosSaid = true; toast(t("bg.ios")); } return; }
  if (pref() !== null && !again) return;
  const yes = await dialog();
  try { localStorage.setItem(KEY, yes ? "1" : "0"); } catch {}
}
function dialog() {
  return new Promise(res => {
    const d = document.createElement("dialog");
    d.setAttribute("aria-labelledby", "bgT");
    d.innerHTML = `<form method="dialog" class="sheet"><h2 id="bgT"></h2><p></p><div class="btns">
      <button class="btn ghost" value="no"></button><button class="btn" value="yes"></button></div></form>`;
    d.querySelector("h2").textContent = t("bg.title");
    d.querySelector("p").textContent = t("bg.body");
    d.querySelector('[value="no"]').textContent = t("bg.no");
    const y = d.querySelector('[value="yes"]'); y.textContent = t("bg.yes");
    // Il permesso per le notifiche va chiesto dentro il tocco.
    y.addEventListener("click", () => { try { if (Notification.permission === "default") Notification.requestPermission().catch(() => {}); } catch {} });
    d.addEventListener("close", () => { d.remove(); res(d.returnValue === "yes"); });
    document.body.append(d); d.showModal();
  });
}

let n = 0, audio = null, last = 0, opt = {}, noteOn = false, lock = null, text = "";
const icons = () => [{ src: "icons/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" }];
const sw = () => (navigator.serviceWorker?.controller ? navigator.serviceWorker.ready : Promise.reject());
const canNote = () => enabled() && typeof Notification !== "undefined" && Notification.permission === "granted" && !!navigator.serviceWorker?.controller;

async function keepScreen(on) {
  try {
    if (on && !lock && navigator.wakeLock && !document.hidden) { lock = await navigator.wakeLock.request("screen"); lock.addEventListener("release", () => { lock = null; }); }
    if (!on && lock) { await lock.release(); lock = null; }
  } catch { lock = null; }
}

/** Inizia un lavoro lungo (si possono annidare: tutto si ferma all'ultimo end). stop = funzione di «Pausa/Stop». */
export function begin({ title = "", stop } = {}) {
  n++;
  if (n === 1) {
    opt = { stop };
    keepScreen(true);
    if (enabled()) {
      try {
        if (!audio) { audio = new Audio(URL.createObjectURL(new Blob([humWav()], { type: "audio/wav" }))); audio.loop = true; audio.setAttribute("playsinline", ""); }
        audio.play()?.catch?.(() => {});
        if (navigator.mediaSession) {
          const s = () => opt.stop?.();
          navigator.mediaSession.setActionHandler("pause", s);
          try { navigator.mediaSession.setActionHandler("stop", s); } catch {}
          navigator.mediaSession.playbackState = "playing";
        }
      } catch {}
    }
  }
  update(title || t("bg.working"), true);
}
/** Avanzamento nel riquadro del lettore (al massimo ogni 20 s, salvo now). */
export function update(msg, now = false) {
  if (!n || !msg) return;
  text = msg;
  const tm = Date.now();
  if (!now && tm - last < EVERY) return;
  last = tm;
  if (enabled() && navigator.mediaSession && typeof MediaMetadata !== "undefined") {
    try { navigator.mediaSession.metadata = new MediaMetadata({ title: msg, artist: document.title, artwork: icons() }); } catch {}
  }
}
/** Fine del lavoro. result = testo della notifica d'esito, mandata solo se l'app è nascosta (vibra solo qui). */
export function end(result) {
  n = Math.max(0, n - 1);
  if (n) return;
  keepScreen(false);
  closeNote();
  try { audio?.pause(); if (audio) audio.currentTime = 0; } catch {}
  try { if (navigator.mediaSession) { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = "none"; } } catch {}
  if (result && document.hidden && canNote())
    sw().then(r => r.showNotification(document.title, { body: result, tag: `${CONFIG.id}-esito`, icon: "icons/icon-192.png", badge: "icons/badge-96.png", vibrate: [180, 80, 180] })).catch(() => {});
}
export const active = () => n > 0;

// Notifica silenziosa una volta sola quando l'app va in secondo piano (ogni nuova notifica può far vibrare).
function showNote() {
  if (noteOn || !n || !canNote()) return;
  noteOn = true;
  sw().then(r => r.showNotification(document.title, { body: text, tag: `${CONFIG.id}-lavoro`, silent: true, renotify: false, icon: "icons/icon-192.png", badge: "icons/badge-96.png" })).catch(() => {});
}
function closeNote() {
  if (!noteOn) return;
  noteOn = false;
  sw().then(r => r.getNotifications({ tag: `${CONFIG.id}-lavoro` })).then(l => l.forEach(x => x.close())).catch(() => {});
}
if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => {
  if (document.hidden) showNote();
  else { closeNote(); if (n) keepScreen(true); } // il blocco dello schermo cade quando la pagina si nasconde
});
