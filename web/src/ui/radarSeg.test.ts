import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Game's radar() emits ten blip kinds (s p n a e m b f g o). A
// Record<string, string> colour map lets a kind ship with no colour
// and fall back to white; key it by the union so tsc catches a gap.
// App.tsx is JSX, so pin the typing in source.
test("radar colours are keyed by the blip-kind union", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("type BlipKind ="), "no BlipKind union for radar blips");
  assert.ok(src.includes("RADAR_COLOR: Record<BlipKind, string>"), "radar colour map not keyed by BlipKind");
});
