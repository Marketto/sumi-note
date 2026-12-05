// Taccuini, etichette, fissate, archivio, cestino e ricerca (proposta P2 «menu laterale», 2026-12-04). Logica pura, testata.
// Un taccuino può avere sottocartelle con « / » nel nome: «Casa / Ricette» sta dentro «Casa».

const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
export const splitPath = nb => String(nb || "").split("/").map(s => s.trim()).filter(Boolean);
export const joinPath = parts => parts.join(" / ");

/** Albero dei taccuini (note non archiviate): [{ path, name, depth, count }] in ordine alfabetico, genitori prima dei figli.
 *  count = note del taccuino e delle sue sottocartelle. */
export function notebookTree(notes) {
  const map = new Map();
  for (const n of notes) {
    if (n.archived || n.trashed) continue;
    const parts = splitPath(n.notebook);
    for (let i = 1; i <= parts.length; i++) {
      const path = joinPath(parts.slice(0, i));
      const e = map.get(path) || { path, name: parts[i - 1], depth: i - 1, count: 0 };
      e.count++; map.set(path, e);
    }
  }
  return [...map.values()].sort((a, b) => splitPath(a.path).join("\u0000").localeCompare(splitPath(b.path).join("\u0000"), undefined, { sensitivity: "base" }));
}

/** Etichette con il numero di note (non archiviate), in ordine alfabetico. */
export function tagCounts(notes) {
  const map = new Map();
  for (const n of notes) if (!n.archived && !n.trashed) for (const t of new Set(n.tags || [])) map.set(t, (map.get(t) || 0) + 1);
  return [...map].map(([tag, count]) => ({ tag, count })).sort((a, b) => a.tag.localeCompare(b.tag, undefined, { sensitivity: "base" }));
}

/** Vista: "all" | "pinned" | "archived" | "trash" | "nb:<percorso>" | "tag:<etichetta>". q: testo da cercare (senza accenti e maiuscole). */
export function filterNotes(notes, view = "all", q = "") {
  const words = norm(q).split(/\s+/).filter(Boolean);
  return notes.filter(n => {
    if (view === "trash") return !!n.trashed && (!words.length || words.every(w => norm([n.title, n.body].join(" ")).includes(w)));
    if (n.trashed) return false;
    if (view === "archived") { if (!n.archived) return false; }
    else if (n.archived) return false;
    if (view === "pinned" && !n.pinned) return false;
    if (view === "shared" && !n.shared) return false;
    if (view.startsWith("nb:")) { const p = splitPath(view.slice(3)), mine = splitPath(n.notebook); if (p.some((x, i) => norm(mine[i]) !== norm(x))) return false; }
    if (view.startsWith("tag:") && !(n.tags || []).includes(view.slice(4))) return false;
    if (!words.length) return true;
    const hay = norm([n.title, n.body, n.notebook, ...(n.tags || [])].join(" "));
    return words.every(w => hay.includes(w));
  });
}

/** Etichette scritte dall'utente («#idee, viaggi lavoro») → ["idee", "viaggi", "lavoro"] senza doppioni. */
export function parseTags(s) {
  const out = [];
  for (const t of String(s || "").split(/[,\s]+/)) { const x = t.replace(/^#+/, "").trim(); if (x && !out.some(o => norm(o) === norm(x))) out.push(x); }
  return out;
}

/** Percorso del taccuino ripulito: «casa/ ricette » → «casa / ricette». */
export const cleanNotebook = s => joinPath(splitPath(s));

/** Prima immagine nel testo che non sia lo sfondo: nome dell'allegato per la miniatura della scheda (P8). */
export function thumbOf(n) {
  for (const m of String(n.body || "").matchAll(/!\[[^\]]*\]\(att:([^)\s]+)\)/g)) {
    const name = decodeURI(m[1]);
    if (name !== n.bg && (n.attachments || []).some(a => a.name === name && /^image\//.test(a.mime))) return name;
  }
  return "";
}
