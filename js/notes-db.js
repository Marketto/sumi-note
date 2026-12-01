// Archivio delle note sul dispositivo (R-DATI-01): IndexedDB, che tiene anche gli allegati come byte.
const DB = "sumi-note", STORE = "notes";
let dbp;
const open = () => dbp ??= new Promise((ok, ko) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
  r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
});
const tx = async (mode, fn) => {
  const db = await open();
  return new Promise((ok, ko) => { const t = db.transaction(STORE, mode), s = t.objectStore(STORE), res = fn(s); t.oncomplete = () => ok(res?.result ?? res); t.onerror = () => ko(t.error); });
};

export const allNotes = () => tx("readonly", s => s.getAll());
export const putNotes = notes => tx("readwrite", s => { for (const n of notes) s.put(n); });
export const deleteNotes = ids => tx("readwrite", s => { for (const id of ids) s.delete(id); });
export const replaceAll = notes => tx("readwrite", s => { s.clear(); for (const n of notes) s.put(n); });
