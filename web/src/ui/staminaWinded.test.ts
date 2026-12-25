import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { STAMINA_WINDED_CLEAR, staminaWinded } from "./staminaWinded.ts";

test("stamina is winded only at or below zero", () => {
  assert.equal(STAMINA_WINDED_CLEAR, 0);
  assert.equal(staminaWinded(0, 100), true);
  assert.equal(staminaWinded(-1, 100), true);
  assert.equal(staminaWinded(-0.01, 40), true);
  assert.equal(staminaWinded(0.01, 100), false);
  assert.equal(staminaWinded(1, 100), false);
  assert.equal(staminaWinded(100, 100), false);
});

test("winded clears once stamina is above the threshold", () => {
  assert.equal(staminaWinded(STAMINA_WINDED_CLEAR, 100), true);
  assert.equal(staminaWinded(STAMINA_WINDED_CLEAR + 0.001, 100), false);
  assert.equal(staminaWinded(STAMINA_WINDED_CLEAR + 1, 50), false);
});

test("stamina is never winded when max stamina is not positive", () => {
  assert.equal(staminaWinded(0, 0), false);
  assert.equal(staminaWinded(-4, 0), false);
  assert.equal(staminaWinded(0, -1), false);
  assert.equal(staminaWinded(-4, -1), false);
  assert.equal(staminaWinded(3, 0), false);
});

test("the stamina bar uses the winded helper for its class and name", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { staminaWinded } from "./ui/staminaWinded";'), "bar does not use the winded helper");
  assert.ok(src.includes('kindIn === "stam" && staminaWinded(v, max)'), "winded is not limited to the stamina bar");
  assert.ok(src.includes('const kind = winded ? `${kindIn} winded` : kindIn;'), "spent stamina does not add the winded class");
  assert.ok(src.includes('const name = winded ? `${base}, spent, winded` : base;'), "aria-label does not say stamina is spent and winded");
  assert.ok(src.includes('<Bar v={stam} max={maxStam} kind="stam" label="ST" aria="Stamina" />'), "stamina call site changed");
});

test("the winded stamina bar is a desaturated pulse of painted dusk tokens", () => {
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  const start = css.indexOf(".vm-vbar.stam.winded {");
  assert.ok(start >= 0, "winded stamina rule missing");
  const end = css.indexOf(".vm-vbar.stam.winded { animation: none;", start);
  assert.ok(end > start, "reduced motion does not stop the winded pulse");
  const block = css.slice(start, css.indexOf("}", end) + 1);
  assert.ok(block.includes("--sign-c: var(--muted);"), "winded sign is not the muted token");
  assert.ok(block.includes("var(--moss)"), "winded track is not the moss token");
  assert.ok(block.includes("var(--ink)"), "winded track is not the ink token");
  assert.ok(block.includes("@keyframes vm-winded"), "winded bar does not pulse");
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(block), false, "winded rule uses a raw hex");
});
