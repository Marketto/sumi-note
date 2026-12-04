// Colori delle note (proposta P1 «Pastello Sumi», 2026-12-04). Le tinte vere sono nel CSS (per tema); qui solo i nomi.
// I colori di Google Keep importati diventano il colore più vicino della tavolozza.
export const COLORS = ["lemon", "peach", "pink", "lavender", "sky", "mint", "sand", "gray"];

const KEEP = { yellow: "lemon", orange: "peach", red: "pink", pink: "pink", purple: "lavender", blue: "sky", cerulean: "sky",
  dark_blue: "sky", teal: "mint", green: "mint", brown: "sand", gray: "gray", grey: "gray" };

/** Nome della tavolozza (o "" = nessun colore) da qualsiasi valore salvato o importato. */
export function colorKey(c) {
  const k = String(c || "").trim().toLowerCase();
  if (COLORS.includes(k)) return k;
  return KEEP[k] || "";
}
