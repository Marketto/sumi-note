// Anteprima dell'importazione (proposta P4): note raggruppate per provenienza e taccuino, da togliere a gruppi. Logica pura.
export const groupKey = n => `${n.source}\u0000${n.notebook}`;

/** [{ key, source, notebook, count }] in ordine: Evernote, Keep, Apple, poi per taccuino. */
export function groups(notes) {
  const m = new Map();
  for (const n of notes) { const k = groupKey(n); const g = m.get(k) || { key: k, source: n.source, notebook: n.notebook, count: 0 }; g.count++; m.set(k, g); }
  const order = { evernote: 0, keep: 1, apple: 2 };
  return [...m.values()].sort((a, b) => (order[a.source] ?? 9) - (order[b.source] ?? 9) || a.notebook.localeCompare(b.notebook));
}

/** Solo le note dei gruppi scelti. */
export const pickGroups = (notes, keys) => { const k = new Set(keys); return notes.filter(n => k.has(groupKey(n))); };
