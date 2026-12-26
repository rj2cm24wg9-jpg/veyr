import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EMBER_SPENT_CLEAR, emberSpent } from "./emberSpent.ts";

test("ember is spent only at or below zero", () => {
  assert.equal(EMBER_SPENT_CLEAR, 0);
  assert.equal(emberSpent(0, 100), true);
  assert.equal(emberSpent(-1, 100), true);
  assert.equal(emberSpent(-0.01, 40), true);
  assert.equal(emberSpent(0.01, 100), false);
  assert.equal(emberSpent(1, 100), false);
  assert.equal(emberSpent(100, 100), false);
});

test("spent clears once ember is above the threshold", () => {
  assert.equal(emberSpent(EMBER_SPENT_CLEAR, 100), true);
  assert.equal(emberSpent(EMBER_SPENT_CLEAR + 0.001, 100), false);
  assert.equal(emberSpent(EMBER_SPENT_CLEAR + 1, 50), false);
});

test("ember is never spent when max ember is not positive", () => {
  assert.equal(emberSpent(0, 0), false);
  assert.equal(emberSpent(-4, 0), false);
  assert.equal(emberSpent(0, -1), false);
  assert.equal(emberSpent(-4, -1), false);
  assert.equal(emberSpent(3, 0), false);
});

test("the ember bar uses the spent helper for its class and name", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { emberSpent } from "./ui/emberSpent";'), "bar does not use the spent helper");
  assert.ok(src.includes('kindLow === "mana" && emberSpent(v, max)'), "spent is not limited to the ember bar");
  assert.ok(src.includes('const kindIn = spent ? `${kindLow} spent` : kindLow;'), "spent ember does not add the spent class");
  assert.ok(src.includes('const base = `${aria ?? label}${lowHp ? ", low" : ""}${spent ? ", spent" : ""}`;'), "aria-label does not say ember is spent");
  assert.ok(src.includes('<div className={`vm-vbar ${kind}`} role="meter" aria-label={name} aria-valuenow={shown} aria-valuemin={0} aria-valuemax={max} title={name}>'), "spent ember does not use the shared bar name");
  assert.ok(src.includes('<Bar v={mana} max={maxMana} kind="mana" label="EM" aria="Ember" />'), "ember call site changed");
  assert.equal(src.split("emberSpent(v, max)").length - 1, 1, "emberSpent is used outside the mana bar");
});

test("the spent ember bar is a desaturated pulse of painted dusk tokens", () => {
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  const start = css.indexOf(".vm-vbar.mana.spent {");
  assert.ok(start >= 0, "spent ember rule missing");
  const end = css.indexOf(".vm-vbar.mana.spent { animation: none;", start);
  assert.ok(end > start, "reduced motion does not stop the spent pulse");
  const block = css.slice(start, css.indexOf("}", end) + 1);
  assert.ok(block.includes("--sign-c: var(--muted);"), "spent sign is not the muted token");
  assert.ok(block.includes("var(--moss)"), "spent track is not the moss token");
  assert.ok(block.includes("var(--ink)"), "spent track is not the ink token");
  assert.ok(block.includes("animation: vm-winded"), "spent bar does not pulse");
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(block), false, "spent rule uses a raw hex");
  assert.equal(/\brgba?\s*\(|\bhsla?\s*\(/i.test(block), false, "spent rule uses a raw colour");
});
