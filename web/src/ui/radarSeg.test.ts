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

// Minimap recomputed size * dpr twice (resize check + assignment),
// c - 7 twice (blip scale, range rings) and c - 1.5 twice (outer
// ring drawn before and after the blips) every frame.
test("minimap resolves its geometry once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const minimap = src.slice(src.indexOf("function Minimap"), src.indexOf("const HUNGER_LABEL"));
  assert.ok(minimap.includes("const scaled = size * dpr;"), "scaled size not resolved once");
  assert.ok(minimap.includes("const inner = c - 7;"), "inner radius not resolved once");
  assert.ok(minimap.includes("const ring = c - 1.5;"), "ring radius not resolved once");
  for (const expr of ["size * dpr", "c - 7", "c - 1.5"]) {
    assert.equal(minimap.split(expr).length - 1, 1, `${expr} still recomputed outside its const`);
  }
});

// Minimap walked hud.camYaw twice per render (north tick in the
// paint effect, effect deps).
test("minimap resolves camYaw once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const minimap = src.slice(src.indexOf("function Minimap"), src.indexOf("const HUNGER_LABEL"));
  assert.ok(minimap.includes("const camYaw = hud.camYaw;"), "camYaw not resolved once");
  assert.equal(minimap.split("hud.camYaw").length - 1, 1, "hud.camYaw still walked outside its const");
  assert.ok(minimap.includes("const na = camYaw;"), "north tick does not read the camYaw const");
  assert.ok(minimap.includes("}, [radar, camYaw]);"), "paint effect deps do not read the camYaw const");
});

// The north tick recomputed c - 8 twice per paint (x and y);
// resolve the tick radius once with the other geometry.
test("minimap resolves tick radius once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const minimap = src.slice(src.indexOf("function Minimap"), src.indexOf("const HUNGER_LABEL"));
  assert.ok(minimap.includes("const tick = c - 8;"), "tick radius not resolved once");
  assert.equal(minimap.split("c - 8").length - 1, 1, "c - 8 still recomputed outside its const");
  assert.ok(minimap.includes('g.fillText("N", c - Math.sin(na) * tick, c - Math.cos(na) * tick);'), "north tick does not read the tick const");
});

// Minimap built its prompt class inline in JSX, walking hud.prompt
// in the button; resolve the button class once.
test("minimap resolves prompt class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const minimap = src.slice(src.indexOf("function Minimap"), src.indexOf("const HUNGER_LABEL"));
  assert.ok(minimap.includes('const buttonClass = ["vm-minimap-button", hud.prompt && "is-prompt"].filter(Boolean).join(" ");'), "button class not resolved once");
  assert.ok(minimap.includes('className={buttonClass}'), "minimap button does not read buttonClass");
  assert.equal(minimap.split('vm-minimap-button${hud.prompt').length - 1, 0, "hud.prompt still branched in button class");
});
