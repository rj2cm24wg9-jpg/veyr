import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { onlineStatusLabel } from "./onlineStatusLabel.ts";

// The worlds list said "N here now" only when someone was in, and said
// nothing when the count was zero. That line had no name. Colour and
// omission were the only offline signal.

test("a reached realm names the live count", () => {
  assert.equal(onlineStatusLabel(3), "Online — 3 players in realm");
  assert.equal(onlineStatusLabel(2), "Online — 2 players in realm");
  assert.equal(onlineStatusLabel(1), "Online — 1 player in realm");
  assert.equal(onlineStatusLabel(1.9), "Online — 1 player in realm");
});

test("a reached empty realm is an online line, not a missing one", () => {
  assert.equal(onlineStatusLabel(0), "Online — nobody in realm");
  assert.equal(onlineStatusLabel(0.9), "Online — nobody in realm");
  assert.equal(onlineStatusLabel(-1), "Online — nobody in realm");
  assert.equal(onlineStatusLabel(-0.2), "Online — nobody in realm");
  assert.notEqual(onlineStatusLabel(0), "Offline — nobody in realm");
  assert.notEqual(onlineStatusLabel(0), onlineStatusLabel(null));
});

test("a realm that was not reached says so", () => {
  assert.equal(onlineStatusLabel(null), "Offline — realm not answering");
  assert.equal(onlineStatusLabel(Number.NaN), "Offline — realm not answering");
  assert.equal(onlineStatusLabel(Number.POSITIVE_INFINITY), "Offline — realm not answering");
  assert.equal(onlineStatusLabel(3, false), "Online — 3 players in realm");
});

test("a build with no online realm says it is not set up", () => {
  assert.equal(onlineStatusLabel(null, true), "Offline — online worlds are not set up");
  assert.equal(onlineStatusLabel(4, true), "Offline — online worlds are not set up");
  assert.equal(onlineStatusLabel(0, true), "Offline — online worlds are not set up");
});

test("the Online panel shows the helper as text and as the aria-label", () => {
  const src = readFileSync(new URL("./Online.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { onlineStatusLabel } from "./onlineStatusLabel";'), "panel does not use the status helper");
  assert.equal(src.includes("here now"), false, "live count still vanishes when nobody is in");
  assert.ok(src.includes("const presence = solo ? null : onlineStatusLabel(w.online);"), "world card does not name its live count");
  assert.ok(src.includes('<span role="status" aria-label={presence}>{presence}</span>'), "live count is not text and an aria-label");
  assert.ok(src.includes("const offline = onlineStatusLabel(null, true);"), "missing realm has no offline line");
  assert.ok(src.includes('<p className="vm-sub" role="status" aria-label={offline}>{offline}</p>'), "offline line is not text and an aria-label");
  assert.ok(src.includes("const lost = solo ? null : onlineStatusLabel(null);"), "a failed reach has no offline line");
  assert.ok(src.includes('<p className="vm-sub" role="status" aria-label={lost}>{lost}</p>'), "failed reach is not text and an aria-label");
  assert.ok(src.includes('role="status" aria-label={wait}'), "reaching the realm is not named");
});
