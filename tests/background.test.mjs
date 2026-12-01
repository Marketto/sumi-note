import { test } from "node:test";
import assert from "node:assert/strict";
import { humWav } from "../js/background.js";

test("tono muto: WAV valido di 12 s, 17 kHz, ampiezza bassa", () => {
  const b = humWav(), v = new DataView(b), s = i => String.fromCharCode(...new Uint8Array(b, i, 4));
  assert.equal(s(0), "RIFF"); assert.equal(s(8), "WAVE"); assert.equal(s(36), "data");
  assert.equal(v.getUint32(24, true), 44100);
  assert.equal(v.getUint32(40, true), 44100 * 12 * 2);            // almeno 5 s: Chrome mostra il riquadro del lettore
  let max = 0; for (let i = 0; i < 2000; i++) max = Math.max(max, Math.abs(v.getInt16(44 + i * 2, true)));
  assert.ok(max <= 100 && max > 50, `ampiezza ${max}`);            // ≈ −50 dB: non si sente
});
