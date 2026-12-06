import { test } from "node:test";
import assert from "node:assert/strict";
import { appleRoute } from "../js/logic/device.js";

test("guida Apple: iPhone, iPad, Mac, altro", () => {
  assert.equal(appleRoute("Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X)", 5), "ios");
  assert.equal(appleRoute("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari", 5), "ios"); // iPad «da computer»
  assert.equal(appleRoute("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari", 0), "mac");
  assert.equal(appleRoute("Mozilla/5.0 (Linux; Android 15) Chrome", 5), "other");
  assert.equal(appleRoute("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", 0), "other");
});
