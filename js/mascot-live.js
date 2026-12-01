// R01–R02: mascotte viva e interattiva. Respira e galleggia, sbatte le ciglia, muove pinna e braccine (CSS + SVG),
// segue il dito con gli occhi in modo morbido, ogni tanto si guarda intorno, salta e incoraggia al tocco,
// si addormenta se non succede niente. Cambiando stato le animazioni continuano senza scatti.
// Con «riduci movimento» resta ferma ma parla.
import { mascotSVG } from "./mascot.js";
import { t } from "./i18n.js";
import { reducedMotion } from "./ui.js";

const T0 = performance.now();

export function mountMascot(el, bubble) {
  let mood = "happy", sleepTimer;
  const eye = { x: 0, y: 0, tx: 0, ty: 0, raf: 0, lastMove: 0 };

  const applyEyes = () => { const p = el.querySelector(".m-pupils"); if (p) p.style.transform = `translate(${eye.x.toFixed(2)}px, ${eye.y.toFixed(2)}px)`; };
  const draw = m => {
    mood = m;
    const s = (performance.now() - T0) / 1000;
    el.style.setProperty("--t", `${-s.toFixed(3)}s`); // stessa fase di prima: niente scatti al cambio di stato
    el.innerHTML = mascotSVG({ mood: m });
    const svg = el.querySelector("svg");
    if (svg?.setCurrentTime) { svg.setCurrentTime(s); if (reducedMotion()) svg.pauseAnimations(); }
    applyEyes();
  };
  const jump = () => { if (reducedMotion()) return; el.classList.remove("jump"); void el.offsetWidth; el.classList.add("jump"); };
  const wake = () => { clearTimeout(sleepTimer); if (mood === "sleep") draw("happy"); sleepTimer = setTimeout(() => { draw("sleep"); bubble.textContent = t("mascot.ev.sleep"); }, 90_000); };

  /** Fa parlare la mascotte: event è una chiave mascot.ev.* (più varianti separate da «|»). */
  function say(event, m = "happy") { draw(m); bubble.textContent = t(`mascot.ev.${event}`); jump(); wake(); }

  // Occhi: inseguono il bersaglio con un'attenuazione morbida (niente scatti), al massimo 2,5 unità.
  const loop = () => {
    eye.x += (eye.tx - eye.x) * 0.16; eye.y += (eye.ty - eye.y) * 0.16;
    applyEyes();
    eye.raf = Math.abs(eye.tx - eye.x) + Math.abs(eye.ty - eye.y) > 0.02 ? requestAnimationFrame(loop) : 0;
  };
  const lookAt = (dx, dy) => {
    const d = Math.hypot(dx, dy) || 1, k = Math.min(2.5, d / 60);
    eye.tx = (dx / d) * k; eye.ty = (dy / d) * k;
    if (!eye.raf && !reducedMotion()) eye.raf = requestAnimationFrame(loop);
  };
  addEventListener("pointermove", e => {
    eye.lastMove = performance.now();
    const r = el.getBoundingClientRect();
    lookAt(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height * 0.48));
  }, { passive: true });
  // Senza puntatore si guarda intorno ogni tanto, come un animale vero.
  const idle = () => {
    if (mood !== "sleep" && performance.now() - eye.lastMove > 4000 && !document.hidden) {
      const a = Math.random() * Math.PI * 2, far = Math.random() < 0.35 ? 0 : 60 + Math.random() * 80;
      lookAt(Math.cos(a) * far, Math.sin(a) * far * 0.6);
    }
    setTimeout(idle, 2200 + Math.random() * 3200);
  };

  const tap = () => say("cheer", Math.random() < 0.3 ? "wow" : "happy");
  el.addEventListener("click", tap);
  el.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tap(); } });
  addEventListener("pointerdown", wake, { passive: true });
  draw("happy"); wake(); idle();
  return { say, draw };
}
