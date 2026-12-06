// Che dispositivo è? Serve a mostrare la guida giusta per le Note di Apple (proposta 2026-12-06 P8).
// iPad con Safari «da computer» dice Macintosh ma ha il tocco: lo si riconosce dai punti di tocco. Logica pura.

/** ua: navigator.userAgent; touch: navigator.maxTouchPoints. → "ios" | "mac" | "other" */
export function appleRoute(ua = "", touch = 0) {
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  if (/Macintosh|Mac OS X/i.test(ua)) return touch > 1 ? "ios" : "mac";
  return "other";
}
