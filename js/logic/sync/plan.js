// Piano di sincronizzazione a tre vie (R-DATI-02/03): confronta note locali, file nel cloud e lo stato dell'ultima
// sincronizzazione, e dice cosa caricare, scaricare, cancellare e quali note sono in conflitto. Logica pura.
//   local:  [{ id, hash }]                       note sul dispositivo
//   remote: [{ id, rev, name }]                  file nel cloud (rev cambia a ogni modifica)
//   base:   { [id]: { rev, hash } }              com'erano all'ultima sincronizzazione riuscita
// Restituisce { upload: [id], download: [id], deleteRemote: [id], deleteLocal: [id], conflicts: [id] }.
export function planSync(local, remote, base = {}) {
  const L = new Map(local.map(n => [n.id, n])), R = new Map(remote.map(r => [r.id, r]));
  const out = { upload: [], download: [], deleteRemote: [], deleteLocal: [], conflicts: [] };
  for (const id of new Set([...L.keys(), ...R.keys(), ...Object.keys(base)])) {
    const l = L.get(id), r = R.get(id), b = base[id];
    const lChanged = l && (!b || l.hash !== b.hash), rChanged = r && (!b || r.rev !== b.rev);
    if (l && r) {
      if (lChanged && rChanged) out.conflicts.push(id); // se il contenuto è uguale lo scarta chi esegue
      else if (lChanged) out.upload.push(id);
      else if (rChanged) out.download.push(id);
    } else if (l) {
      // Nel cloud non c'è: nuova qui, oppure cancellata altrove (se qui non è cambiata la si cancella, altrimenti si ricarica).
      if (!b || lChanged) out.upload.push(id); else out.deleteLocal.push(id);
    } else if (r) {
      // Qui non c'è: nuova nel cloud, oppure cancellata qui (se nel cloud non è cambiata la si cancella, altrimenti si riscarica).
      if (!b || rChanged) out.download.push(id); else out.deleteRemote.push(id);
    }
  }
  return out;
}
