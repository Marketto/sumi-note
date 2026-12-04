// Elenco delle note: tocco = apri, scorrimento verso sinistra = elimina (con «Annulla»), tasto Canc = elimina.
// Decisioni del gesto in js/logic/swipe.js. Con «riduci movimento» niente animazioni, il gesto funziona lo stesso.
import { gesture, shown, isDelete } from "./logic/swipe.js";
import { reducedMotion } from "./ui.js";

/** list: <ul>; onOpen(id); onDelete(id). Gli elementi sono <li><button class="note-open" data-id>…</button></li>. */
export function attachNoteList(list, { onOpen, onDelete }) {
  let g = null, swiped = false;
  const reset = b => { b.style.transform = ""; b.closest("li")?.classList.remove("swiping"); };
  list.addEventListener("pointerdown", e => {
    const b = e.target.closest(".note-open");
    if (!b || e.button > 0) return;
    g = { b, x: e.clientX, y: e.clientY, id: e.pointerId, mode: "none", w: b.offsetWidth };
    swiped = false;
  });
  list.addEventListener("pointermove", e => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (g.mode === "none") {
      g.mode = gesture(dx, dy);
      if (g.mode === "swipe") { g.b.setPointerCapture(g.id); g.b.closest("li").classList.add("swiping"); }
      if (g.mode === "scroll") { g = null; return; }
    }
    if (g.mode === "swipe") { g.b.style.transform = `translateX(${shown(dx, g.w)}px)`; swiped = true; }
  });
  const end = e => {
    if (!g || e.pointerId !== g.id) return;
    const { b, mode, w } = g, dx = e.clientX - g.x; g = null;
    if (mode !== "swipe") return;
    if (e.type === "pointerup" && isDelete(dx, w)) {
      const done = () => onDelete(b.dataset.id);
      if (reducedMotion()) return done();
      b.style.transform = `translateX(${-w - 20}px)`;
      b.addEventListener("transitionend", done, { once: true });
      setTimeout(done, 400);
    } else reset(b);
  };
  list.addEventListener("pointerup", end);
  list.addEventListener("pointercancel", end);
  list.addEventListener("click", e => {
    const b = e.target.closest(".note-open");
    if (!b) return;
    if (swiped) { swiped = false; e.preventDefault(); return; }
    onOpen(b.dataset.id);
  });
  list.addEventListener("keydown", e => {
    const b = e.target.closest(".note-open");
    if (b && (e.key === "Delete" || e.key === "Backspace")) { e.preventDefault(); onDelete(b.dataset.id); }
  });
}
