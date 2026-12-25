import test from "node:test";
import assert from "node:assert/strict";
import { createStall, reportLine, STALL_MS } from "./stall.ts";

test("a screen that stands still is stuck, and only then", () => {
  const s = createStall(1000);
  assert.equal(s.see(0, "Reaching the realm…"), null);
  assert.equal(s.see(999, "Reaching the realm…"), null);
  assert.equal(s.see(2500, "Reaching the realm…"), 2);
});

test("progress, a new screen or no screen start the count again", () => {
  const s = createStall(1000);
  s.see(0, "Loading Hearthfen 10%");
  assert.equal(s.see(900, "Loading Hearthfen 20%"), null);
  assert.equal(s.see(1800, "Loading Hearthfen 20%"), null);
  assert.equal(s.see(1900, null), null);
  assert.equal(s.see(9000, null), null);
  assert.equal(s.see(9100, "Loading Hearthfen 20%"), null);
});

test("choosing to wait gives it the full time again", () => {
  const s = createStall(1000);
  s.see(0, "a");
  assert.equal(s.see(1000, "a"), 1);
  s.wait(1000);
  assert.equal(s.see(1500, "a"), null);
  assert.equal(s.see(2000, "a"), 1);
});

test("a console has a fair while, and the report says where and on what", () => {
  assert.ok(STALL_MS >= 45_000);
  assert.equal(reportLine({ stage: "Opening your worlds", seconds: 61, fps: 2, gpu: "", shell: "0.1.6.0", model: "Xbox Series X" }), "Opening your worlds · 61s · 2 frames/s · graphics chip not named · shell 0.1.6.0 · Xbox Series X");
});
