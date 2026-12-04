// Scorrimento di una nota nell'elenco: verso sinistra oltre il 35% della larghezza = elimina. Logica pura, testata.
export const SWIPE = { start: 10, ratio: 0.35 };

/** Durante il gesto: "none" finché non è chiaro, "swipe" se è orizzontale, "scroll" se è verticale (si lascia scorrere la pagina). */
export function gesture(dx, dy) {
  if (Math.abs(dx) < SWIPE.start && Math.abs(dy) < SWIPE.start) return "none";
  return Math.abs(dx) > Math.abs(dy) * 1.2 ? "swipe" : "scroll";
}

/** Spostamento mostrato: solo verso sinistra, con un po' di resistenza oltre la larghezza. */
export const shown = (dx, width) => (dx >= 0 ? 0 : dx > -width ? dx : -width + (dx + width) / 4);

/** A fine gesto: true se va eliminata. */
export const isDelete = (dx, width) => width > 0 && -dx >= width * SWIPE.ratio;
