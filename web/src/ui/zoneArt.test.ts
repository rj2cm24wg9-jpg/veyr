import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { zoneArt } from "./zoneArt.ts";

const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");

test("zones without their own panel art borrow a neighbour's", () => {
  // public/art has no zone-mine.webp or zone-burger.webp; the death screen
  // used the raw zone id and showed a broken background in those zones.
  assert.equal(zoneArt("mine"), "keep");
  assert.equal(zoneArt("burger"), "over");
  assert.equal(zoneArt("over"), "over");
  assert.equal(zoneArt("mire"), "mire");
});

test("every zone-art background in App goes through zoneArt", () => {
  assert.ok(!app.includes("zone-${hud.zone}"), "raw hud.zone art path remains");
  assert.ok(!app.includes('hud.zone === "mine"'), "inline mine/burger art mapping remains");
  assert.ok((app.match(/zone-\$\{zoneArt\(hud\.zone\)\}/g) ?? []).length >= 3, "region, pause and death art must all use zoneArt");
});

test("the travel map's shrine zone heads use zoneArt too", () => {
  // The shrine list built its heading art from the raw zone id; no
  // shrine stands in the mine or Burger Land today, but a shrine
  // added there would 404 exactly like the death screen did. Every
  // zone-art path in App must go through the map.
  const paths = app.match(/zone-\$\{[^}]+\}/g) ?? [];
  assert.ok(paths.length >= 4, "expected region, pause, death and shrine-head art paths");
  for (const p of paths) assert.ok(p.startsWith("zone-${zoneArt("), `raw zone art path remains: ${p}`);
});
