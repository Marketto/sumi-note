// Protocollo binario Thrift (quello dell'API di Evernote), minimo: scrive una chiamata e legge la risposta. Logica pura.
// Valori in scrittura: [tipo, valore]; struct = { id: [tipo, valore] }; list = [T.LIST, [tipoElemento, [valori…]]].
// In lettura le struct diventano { id: valore }, le stringhe restano byte (Uint8Array): usa str() per il testo.
export const T = { STOP: 0, BOOL: 2, BYTE: 3, DOUBLE: 4, I16: 6, I32: 8, I64: 10, STRING: 11, STRUCT: 12, MAP: 13, SET: 14, LIST: 15 };
const te = new TextEncoder(), td = new TextDecoder();
export const str = v => (v instanceof Uint8Array ? td.decode(v) : v ?? "");

class Writer {
  constructor() { this.parts = []; this.len = 0; }
  push(u) { this.parts.push(u); this.len += u.length; }
  i8(v) { this.push(Uint8Array.of(v & 255)); }
  i16(v) { const b = new Uint8Array(2); new DataView(b.buffer).setInt16(0, v); this.push(b); }
  i32(v) { const b = new Uint8Array(4); new DataView(b.buffer).setInt32(0, v); this.push(b); }
  i64(v) { const b = new Uint8Array(8); new DataView(b.buffer).setBigInt64(0, BigInt(Math.trunc(v))); this.push(b); }
  bin(v) { const u = typeof v === "string" ? te.encode(v) : v; this.i32(u.length); this.push(u); }
  value(type, v) {
    switch (type) {
      case T.BOOL: return this.i8(v ? 1 : 0);
      case T.BYTE: return this.i8(v);
      case T.I16: return this.i16(v);
      case T.I32: return this.i32(v);
      case T.I64: return this.i64(v);
      case T.DOUBLE: { const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, v); return this.push(b); }
      case T.STRING: return this.bin(v);
      case T.STRUCT: return this.struct(v);
      case T.LIST: case T.SET: { const [et, items] = v; this.i8(et); this.i32(items.length); for (const x of items) this.value(et, x); return; }
      default: throw new Error("thrift-type");
    }
  }
  struct(fields) {
    for (const [id, f] of Object.entries(fields)) { if (f == null || f[1] == null) continue; this.i8(f[0]); this.i16(+id); this.value(f[0], f[1]); }
    this.i8(T.STOP);
  }
  bytes() { const out = new Uint8Array(this.len); let o = 0; for (const p of this.parts) { out.set(p, o); o += p.length; } return out; }
}

/** Chiamata: messaggio CALL con nome, numero di sequenza e argomenti (struct). */
export function encodeCall(name, args, seq = 1) {
  const w = new Writer();
  w.i32(0x80010001 | 0); w.bin(name); w.i32(seq); w.struct(args);
  return w.bytes();
}

class Reader {
  constructor(u) { this.u = u; this.dv = new DataView(u.buffer, u.byteOffset, u.byteLength); this.o = 0; }
  need(n) { if (this.o + n > this.u.length) throw new Error("thrift-short"); }
  i8() { this.need(1); return this.dv.getInt8(this.o++); }
  i16() { this.need(2); const v = this.dv.getInt16(this.o); this.o += 2; return v; }
  i32() { this.need(4); const v = this.dv.getInt32(this.o); this.o += 4; return v; }
  i64() { this.need(8); const v = this.dv.getBigInt64(this.o); this.o += 8; return Number(v); }
  bin() { const n = this.i32(); if (n < 0) throw new Error("thrift-bad"); this.need(n); const v = this.u.slice(this.o, this.o + n); this.o += n; return v; }
  value(t) {
    switch (t) {
      case T.BOOL: return this.i8() !== 0;
      case T.BYTE: return this.i8();
      case T.I16: return this.i16();
      case T.I32: return this.i32();
      case T.I64: return this.i64();
      case T.DOUBLE: { this.need(8); const v = this.dv.getFloat64(this.o); this.o += 8; return v; }
      case T.STRING: return this.bin();
      case T.STRUCT: return this.struct();
      case T.LIST: case T.SET: { const et = this.i8(), n = this.i32(), out = []; for (let i = 0; i < n; i++) out.push(this.value(et)); return out; }
      case T.MAP: { const kt = this.i8(), vt = this.i8(), n = this.i32(), out = new Map(); for (let i = 0; i < n; i++) out.set(this.value(kt), this.value(vt)); return out; }
      default: throw new Error("thrift-type");
    }
  }
  struct() { const out = {}; for (;;) { const t = this.i8(); if (t === T.STOP) return out; const id = this.i16(); out[id] = this.value(t); } }
}

/** Legge la risposta: { name, seq, result } (result = struct del risultato: 0 = valore, 1… = eccezioni); errore per le eccezioni di protocollo. */
export function decodeReply(bytes) {
  const r = new Reader(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
  const head = r.i32();
  if ((head & 0xffff0000) !== (0x80010000 | 0)) throw new Error("thrift-version");
  const type = head & 0xff, name = str(r.bin()), seq = r.i32(), body = r.struct();
  if (type === 3) throw Object.assign(new Error("thrift-exception"), { detail: str(body[1]) });
  return { name, seq, result: body };
}

/** Solo per i test: scrive una risposta come farebbe il server. */
export function encodeReply(name, result, seq = 1) {
  const w = new Writer();
  w.i32(0x80010002 | 0); w.bin(name); w.i32(seq); w.struct(result);
  return w.bytes();
}
