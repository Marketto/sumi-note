// Foto per le note: ridotte a 1600 px sul lato lungo e salvate in JPEG (PNG se hanno trasparenza, GIF così come sono).
// Così una foto del telefono passa da ~4 MB a ~300 KB e la sincronizzazione resta leggera.
const MAX = 1600;

export async function shrinkImage(file) {
  const base = (file.name || "foto").replace(/\.[^.]+$/, "") || "foto";
  if (file.type === "image/gif") return { name: base + ".gif", mime: "image/gif", bytes: new Uint8Array(await file.arrayBuffer()) };
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
  c.getContext("2d").drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  const png = file.type === "image/png";
  const mime = png ? "image/png" : "image/jpeg";
  const blob = await new Promise(ok => c.toBlob(ok, mime, 0.85));
  if (!blob) throw new Error("image");
  return { name: base + (png ? ".png" : ".jpg"), mime, bytes: new Uint8Array(await blob.arrayBuffer()) };
}
