import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { blockLabel, emberLabel } from "./touchButtonLabel.ts";

// Ember and Block dim when they cannot be used. The name has to say the
// same thing, because the dim class is visual only.

test("ember says whether it is ready", () => {
  assert.equal(emberLabel(true), "Ember, ready");
  assert.equal(emberLabel(false), "Ember, not ready");
});

test("block stays Block with a shield and says when there is none", () => {
  assert.equal(blockLabel(true), "Block");
  assert.equal(blockLabel(false), "Block, no shield");
});

test("ember and block buttons speak the helper and keep their classes and handlers", () => {
  const src = readFileSync(new URL("./Controls.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { blockLabel, emberLabel } from "./touchButtonLabel";'), "buttons do not use the label helper");
  assert.ok(
    src.includes('className={`vm-btn vm-block ${hud.shield ? "" : "is-dim"}`} {...btn("blockDown", "blockUp")} aria-label={blockLabel(hud.shield)}'),
    "block class, handler or label changed",
  );
  assert.ok(
    src.includes('className={`vm-btn vm-ember ${hud.emberReady ? "" : "is-dim"}`} {...btn("ember")} aria-label={emberLabel(hud.emberReady)}'),
    "ember class, handler or label changed",
  );
  assert.equal(src.includes('aria-label="Block"'), false, "block still has a static name");
  assert.equal(src.includes('aria-label="Ember"'), false, "ember still has a static name");
  for (const label of [
    'aria-label="First-person view"',
    'aria-label="Attack"',
    'aria-label="Dodge"',
    'aria-label="Hold a foe in view"',
    'aria-label={hud.steed.riding ? "Get down from your steed" : "Whistle for your steed"}',
    "aria-label={`Heal: ${bandages} of ${HEAL_CAP} healing items`}",
  ]) {
    assert.ok(src.includes(label), `${label} changed`);
  }
});
