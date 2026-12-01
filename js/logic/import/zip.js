// Lettura di archivi .zip (Google Takeout, cartelle esportate da Note di Apple) senza librerie.
// Usa DecompressionStream("deflate-raw"), presente nei browser recenti e in Node 18+. Niente ZIP64 né cifratura.

const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

async function inflate(bytes) {
  const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

export const isZip = b => b.length > 4 && u32(b, 0) === 0x04034b50;

/** Restituisce [{ name, bytes, date }] dei file (cartelle e __MACOSX esclusi). */
export async function readZip(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let end = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error("bad-zip");
  const count = u16(b, end + 10);
  let p = u32(b, end + 16);
  const td = new TextDecoder(), out = [];
  for (let i = 0; i < count; i++) {
    if (u32(b, p) !== 0x02014b50) throw new Error("bad-zip");
    const flags = u16(b, p + 8), method = u16(b, p + 10), time = u16(b, p + 12), day = u16(b, p + 14);
    const csize = u32(b, p + 20), nlen = u16(b, p + 28), xlen = u16(b, p + 30), clen = u16(b, p + 32), local = u32(b, p + 42);
    const name = td.decode(b.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + xlen + clen;
    if (name.endsWith("/") || /(^|\/)(__MACOSX|\.DS_Store)/.test(name)) continue;
    if (flags & 1) throw new Error("zip-encrypted");
    const start = local + 30 + u16(b, local + 26) + u16(b, local + 28), raw = b.subarray(start, start + csize);
    const data = method === 0 ? raw.slice() : method === 8 ? await inflate(raw) : null;
    if (!data) continue;
    const date = Date.UTC(1980 + (day >> 9), ((day >> 5) & 15) - 1, day & 31, time >> 11, (time >> 5) & 63, (time & 31) * 2);
    out.push({ name, bytes: data, date });
  }
  return out;
}
