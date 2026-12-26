import { test } from "node:test";
import assert from "node:assert/strict";
import { menuDrawDue, SAFE_KEY, SAFE_PIXELS, safePixels, safeStart, SOFT_PIXELS, softwareGpu } from "./safeStart.ts";
import { storedQuality, storeQuality } from "./gfx.ts";

const store = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

test("the first start on a console begins on Low, once", () => {
  const s = store();
  storeQuality(s, "high", {});
  assert.equal(safeStart(s), true);
  assert.equal(storedQuality(s), "low");
  assert.equal(s.getItem(SAFE_KEY), "1");
  // what the player picks afterwards is theirs
  storeQuality(s, "high", {});
  assert.equal(safeStart(s), false);
  assert.equal(storedQuality(s), "high");
});

test("a console with nothing stored, or on Low already, starts on Low", () => {
  const none = store();
  assert.equal(safeStart(none), true);
  assert.equal(storedQuality(none), "low");
  const low = store();
  storeQuality(low, "low", { scale: 0.85 });
  assert.equal(safeStart(low), false);
  assert.equal(storedQuality(low), "low");
});

test("software renderers are known by name", () => {
  for (const n of ["Google SwiftShader", "Microsoft Basic Render Driver", "ANGLE (Microsoft, WARP)", "llvmpipe"]) assert.equal(softwareGpu(n), true, n);
  for (const n of ["ANGLE (AMD, AMD Radeon Direct3D11)", "not said", ""]) assert.equal(softwareGpu(n), false, n);
});

test("fewer pixels on Low and fewer still in software, never more than the console's ceiling", () => {
  assert.equal(safePixels("low", false, 1600 * 900), SAFE_PIXELS);
  assert.equal(safePixels("high", false, 3840 * 2160), 3840 * 2160);
  assert.equal(safePixels("high", true, 3840 * 2160), SOFT_PIXELS);
  assert.equal(safePixels("low", false, 640 * 360), 640 * 360);
});

test("a quick scene is drawn every frame, a slow one leaves the page to the menu", () => {
  assert.equal(menuDrawDue(0, 16), true);
  assert.equal(menuDrawDue(100, 100), false);
  assert.equal(menuDrawDue(400, 100), true);
  assert.equal(menuDrawDue(1999, 5000), false);
  assert.equal(menuDrawDue(2000, 5000), true);
});
