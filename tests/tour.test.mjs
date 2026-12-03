import { test } from "node:test";
import assert from "node:assert/strict";
import { pick, cmp, STEPS } from "../js/tour.js";

test("confronto di versioni", () => {
  assert.ok(cmp("0.10.0", "0.9.9") > 0);
  assert.equal(cmp("1.2.0", "1.2"), 0);
});

test("wizard: tutto al primo avvio, solo novità dopo un aggiornamento, niente se già visto", () => {
  const old = STEPS.map(s => ({ ...s, v: "0.1.0" }));
  const steps = [...old.filter(s => s.id !== "end"), { id: "nuova", v: "0.2.0", sel: "#x" }, old.find(s => s.id === "end")];
  assert.deepEqual(pick("", "0.2.0", steps).map(s => s.id), steps.map(s => s.id));
  assert.deepEqual(pick("0.1.0", "0.2.0", steps).map(s => s.id), ["news", "nuova", "end"]);
  assert.deepEqual(pick("0.2.0", "0.2.0", steps), []);
  // Al primo avvio della versione attuale compaiono tutti i passi veri.
  assert.deepEqual(pick("", "99.0.0").map(s => s.id), STEPS.map(s => s.id));
});
