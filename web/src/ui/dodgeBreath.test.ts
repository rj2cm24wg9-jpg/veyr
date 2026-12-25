import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DODGE_BREATH, dodgeBreath } from "./dodgeBreath.ts";

// Block and ember fade when they cannot be used. The dodge button stayed
// bright below the breath a roll needs, then refused with a toast.

test("a roll is short only below the breath it needs", () => {
  assert.equal(DODGE_BREATH, 12);
  assert.equal(dodgeBreath(0), "No roll");
  assert.equal(dodgeBreath(1), "No roll");
  assert.equal(dodgeBreath(11), "No roll");
  assert.equal(dodgeBreath(11.999), "No roll");
  assert.equal(dodgeBreath(-1), "No roll");
  assert.equal(dodgeBreath(-0.01), "No roll");
});

test("enough breath leaves the dodge button bare", () => {
  assert.equal(dodgeBreath(DODGE_BREATH), "");
  assert.equal(dodgeBreath(DODGE_BREATH + 0.001), "");
  assert.equal(dodgeBreath(12), "");
  assert.equal(dodgeBreath(20), "");
  assert.equal(dodgeBreath(100), "");
});

test("a non-finite reading is not a shortfall", () => {
  assert.equal(dodgeBreath(Number.NaN), "");
  assert.equal(dodgeBreath(Number.POSITIVE_INFINITY), "");
  assert.equal(dodgeBreath(Number.NEGATIVE_INFINITY), "");
});

test("the hint matches the roll gate and is painted on the button", () => {
  const game = readFileSync(new URL("../game/Game.ts", import.meta.url), "utf8");
  assert.ok(game.includes(`if (P.stam < ${DODGE_BREATH})`), "roll refusal drifted from the touch hint");
  assert.ok(game.includes('say("Out of breath")'), "the refusal no longer says out of breath");

  const src = readFileSync(new URL("./Controls.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { dodgeBreath } from "./dodgeBreath";'), "dodge button does not use the hint helper");
  assert.ok(src.includes("const breath = dodgeBreath(hud.stam);"), "hint is not taken from stamina");
  assert.equal(src.split("dodgeBreath(").length - 1, 1, "dodgeBreath is called more than once");
  assert.ok(
    src.includes('className={`vm-btn vm-dodge${breath ? " is-dim" : ""}`} {...btn("dodge")} aria-label="Dodge"'),
    "dodge class, handler or name changed",
  );
  assert.ok(src.includes("{breath && <b style={DODGE_BREATH_CHIP}>{breath}</b>}"), "shortfall is not printed on the button");
  assert.ok(src.includes('background: "var(--gold)"'), "the hint chip is not the gold count the heal button already uses");
  assert.equal(src.includes('aria-label="Dodge"'), true, "dodge name was dropped");
});
