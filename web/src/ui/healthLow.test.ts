import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HEALTH_LOW_FRACTION, healthLow } from "./healthLow.ts";

test("health is low only below 30 percent while still above zero", () => {
  assert.equal(HEALTH_LOW_FRACTION, 0.3);
  assert.equal(healthLow(29, 100), true);
  assert.equal(healthLow(29.9, 100), true);
  assert.equal(healthLow(0.01, 100), true);
  assert.equal(healthLow(1, 100), true);
  assert.equal(healthLow(30, 100), false);
  assert.equal(healthLow(30.01, 100), false);
  assert.equal(healthLow(31, 100), false);
  assert.equal(healthLow(100, 100), false);
});

test("the low line is a strict share of max health", () => {
  assert.equal(healthLow(HEALTH_LOW_FRACTION * 10 - 0.001, 10), true);
  assert.equal(healthLow(3, 10), false);
  assert.equal(healthLow(HEALTH_LOW_FRACTION, 1), false);
  assert.equal(healthLow(15, 50), false);
  assert.equal(healthLow(14.999, 50), true);
});

test("zero health is not low", () => {
  assert.equal(healthLow(0, 100), false);
  assert.equal(healthLow(0, 1), false);
  assert.equal(healthLow(-1, 100), false);
  assert.equal(healthLow(-0.01, 40), false);
});

test("health is never low when max health is not positive", () => {
  assert.equal(healthLow(1, 0), false);
  assert.equal(healthLow(0, 0), false);
  assert.equal(healthLow(-4, 0), false);
  assert.equal(healthLow(1, -1), false);
  assert.equal(healthLow(0, -10), false);
  assert.equal(healthLow(50, -5), false);
  assert.equal(healthLow(-4, -1), false);
});

test("the health bar uses the low helper for its class and name", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { healthLow } from "./ui/healthLow";'), "bar does not use the low helper");
  assert.ok(src.includes('kindGiven === "hp" && healthLow(v, max)'), "low is not limited to the health bar");
  assert.ok(src.includes("const kindLow = lowHp ? `${kindGiven} low` : kindGiven;"), "low health does not add the low class");
  assert.ok(src.includes("const kindIn = spent ? `${kindLow} spent` : kindLow;"), "low health does not reach the bar class");
  assert.ok(src.includes('const base = `${aria ?? label}${lowHp ? ", low" : ""}${spent ? ", spent" : ""}`;'), "aria-label does not say health is low");
  assert.ok(src.includes('<div className={`vm-vbar ${kind}`} role="meter" aria-label={name} aria-valuenow={shown} aria-valuemin={0} aria-valuemax={max} title={name}>'), "low health does not share the bar name");
  assert.ok(src.includes('<Bar v={hp} max={maxHp} kind="hp" label="HP" aria="Health" />'), "health call site changed");
  assert.equal(src.split("healthLow(").length - 1, 1, "healthLow is used outside the hp bar");
});

test("the low health bar is a slow pulse of painted dusk tokens", () => {
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  const start = css.indexOf(".vm-vbar.hp.low {");
  assert.ok(start >= 0, "low health rule missing");
  const end = css.indexOf(".vm-vbar.hp.low { animation: none;", start);
  assert.ok(end > start, "reduced motion does not stop the low health pulse");
  const block = css.slice(start, css.indexOf("}", end) + 1);
  assert.ok(block.includes("--sign-c: var(--c-danger);"), "low sign is not the danger token");
  assert.ok(block.includes("var(--red)"), "low fill is not the red token");
  assert.ok(block.includes("var(--ink)"), "low track is not the ink token");
  assert.ok(block.includes("@keyframes vm-hp-low"), "low health bar does not pulse");
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(block), false, "low health rule uses a raw hex");
  assert.equal(/\brgba?\(|\bhsla?\(/i.test(block), false, "low health rule uses a raw colour function");
});
