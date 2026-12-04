// Diagrammi Mermaid nelle note (P4): blocchi ```mermaid. La libreria (vendor/mermaid, ~750 KB per iniziare) si carica
// solo quando una nota ha un diagramma; poi resta nella cache offline. securityLevel «strict»: niente script né link.
let lib = null, n = 0;
async function mermaid() {
  if (!lib) {
    lib = import("../vendor/mermaid/mermaid.esm.min.mjs").then(m => m.default);
    const dark = ["dark", "contrast"].includes(document.documentElement.dataset.theme);
    (await lib).initialize({ startOnLoad: false, securityLevel: "strict", theme: dark ? "dark" : "default", fontFamily: "inherit" });
  }
  return lib;
}

/** Disegna il codice nell'elemento; false se il codice ha un errore (resta il messaggio). */
export async function drawDiagram(el, code, errText) {
  try {
    const m = await mermaid();
    const { svg } = await m.render(`mm${Date.now().toString(36)}${n++}`, code);
    el.innerHTML = svg;
    return true;
  } catch {
    el.textContent = errText;
    document.querySelectorAll('[id^="dmm"]').forEach(x => x.remove()); // resti lasciati da Mermaid in caso di errore
    return false;
  }
}
