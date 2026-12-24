import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BOSS_FINISHING_FRACTION, bossFinishing } from "./bossFinishing.ts";

test("a boss is finishing only at or below 10 percent while still above zero", () => {
  assert.equal(BOSS_FINISHING_FRACTION, 0.1);
  assert.equal(bossFinishing(10, 100), true);
  assert.equal(bossFinishing(9.999, 100), true);
  assert.equal(bossFinishing(1, 100), true);
  assert.equal(bossFinishing(0.01, 100), true);
  assert.equal(bossFinishing(10.001, 100), false);
  assert.equal(bossFinishing(11, 100), false);
  assert.equal(bossFinishing(50, 100), false);
  assert.equal(bossFinishing(100, 100), false);
});

test("the finishing line is a share of max health, and the line itself counts", () => {
  assert.equal(bossFinishing(1, 10), true);
  assert.equal(bossFinishing(2, 10), false);
  assert.equal(bossFinishing(5, 50), true);
  assert.equal(bossFinishing(1, 11), true);
  assert.equal(bossFinishing(2, 11), false);
  assert.equal(bossFinishing(BOSS_FINISHING_FRACTION, 1), true);
  assert.equal(bossFinishing(BOSS_FINISHING_FRACTION + 0.0001, 1), false);
  assert.equal(bossFinishing(BOSS_FINISHING_FRACTION * 80, 80), true);
});

test("zero health is beaten, not nearly beaten", () => {
  assert.equal(bossFinishing(0, 100), false);
  assert.equal(bossFinishing(0, 1), false);
  assert.equal(bossFinishing(-1, 100), false);
  assert.equal(bossFinishing(-0.01, 40), false);
});

test("a boss is never finishing when max health is not positive", () => {
  assert.equal(bossFinishing(1, 0), false);
  assert.equal(bossFinishing(0, 0), false);
  assert.equal(bossFinishing(-4, 0), false);
  assert.equal(bossFinishing(1, -1), false);
  assert.equal(bossFinishing(0, -10), false);
  assert.equal(bossFinishing(50, -5), false);
  assert.equal(bossFinishing(-4, -1), false);
});

test("the boss plate uses the finishing helper for its class and name", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { bossFinishing } from "./ui/bossFinishing";'), "plate does not use the finishing helper");
  assert.ok(
    src.includes('className={`vm-boss${hasParty ? " has-party" : ""}${bossFinishing(hud.boss.hp, hud.boss.max) ? " is-finishing" : ""}`}'),
    "boss plate does not take is-finishing",
  );
  assert.ok(src.includes('className="vm-boss-bar"'), "boss bar class was rewritten");
  assert.ok(src.includes("ref={bossBar}"), "finishing name is not applied to the progress bar");
  assert.ok(
    src.includes('aria-label={`${hud.boss.name}, health ${hud.boss.hp} of ${hud.boss.max}`}'),
    "plain health label was dropped",
  );
  assert.ok(
    src.includes("const plain = `${boss.name}, health ${boss.hp} of ${boss.max}`;"),
    "finishing name is not the health line",
  );
  assert.ok(
    src.includes('node.setAttribute("aria-label", bossFinishing(boss.hp, boss.max) ? `${plain}, nearly beaten` : plain);'),
    "aria-label does not say nearly beaten",
  );
  assert.equal(src.split("bossFinishing(").length - 1, 2, "bossFinishing is used outside the plate and its name");
});

test("the finishing boss bar is an antique-gold pulse of painted dusk tokens", () => {
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  const start = css.indexOf("#root .vm-boss.is-finishing .vm-boss-bar {");
  assert.ok(start >= 0, "finishing boss bar rule missing");
  const end = css.indexOf("#root .vm-boss.is-finishing .vm-boss-bar { animation: none;", start);
  assert.ok(end > start, "reduced motion does not stop the finishing pulse");
  const block = css.slice(start, css.indexOf("}", end) + 1);
  assert.ok(block.includes("var(--gold)"), "finishing bar is not antique gold");
  assert.ok(block.includes("@keyframes vm-boss-finishing"), "finishing bar does not pulse");
  assert.ok(block.includes("#root .vm-boss.is-finishing .vm-boss-bar i"), "finishing fill is not styled");
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(block), false, "finishing rule uses a raw hex");
  assert.equal(/\brgba?\(|\bhsla?\(/i.test(block), false, "finishing rule uses a raw colour function");
});
