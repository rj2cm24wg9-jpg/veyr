import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLAY_ITEMS } from "../game/data/items.ts";
import { wornShort } from "../game/play/worn-effect.ts";
import { wornMarkTitle } from "./wornMarkTitle.ts";

const RING = "trk_home_amethyst_ring", SAPPHIRE = "trk_home_sapphire_amulet", RUBY = "trk_home_ruby_amulet", BELL = "trk_hound_bell";

// The worn mark shows only "+N" or "Calm". Hover and the accessible name say what that means.

test("a worn trinket that guards spells its defence", () => {
  assert.equal(wornMarkTitle(RING), "Worn trinket: +2 defence");
  for (const id of [RING, SAPPHIRE, RUBY]) {
    const d = PLAY_ITEMS[id].defence;
    assert.ok(d > 0, id);
    assert.equal(wornShort(id), `+${d}`);
    assert.equal(wornMarkTitle(id), `Worn trinket: +${d} defence`);
  }
});

test("a worn trinket that does not guard says calm, no defence", () => {
  assert.equal(PLAY_ITEMS[BELL].defence, 0);
  assert.equal(wornShort(BELL), "Calm");
  assert.equal(wornMarkTitle(BELL), "Worn trinket: calm, no defence");
});

test("every item's title spells the same short mark the HUD shows", () => {
  for (const id of Object.keys(PLAY_ITEMS)) {
    const short = wornShort(id);
    if (short === "Calm") assert.equal(wornMarkTitle(id), "Worn trinket: calm, no defence", id);
    else assert.equal(wornMarkTitle(id), `Worn trinket: ${short} defence`, id);
  }
  assert.equal(wornShort(""), "Calm");
  assert.equal(wornMarkTitle(""), "Worn trinket: calm, no defence");
  assert.equal(wornMarkTitle("no-such-item"), "Worn trinket: calm, no defence");
});

test("the worn mark shares one title for the tooltip and the accessible name", () => {
  const src = readFileSync(new URL("./WornMark.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { wornMarkTitle } from "./wornMarkTitle";'), "mark does not use the title helper");
  assert.ok(src.includes("const title = wornMarkTitle(shown);"), "title is not computed once from the shown trinket");
  assert.equal(src.split("wornMarkTitle(").length - 1, 1, "worn mark title is computed more than once");
  assert.ok(
    src.includes('<span className={`vm-worn${now ? ` is-${now.kind}` : ""}`} role="status" title={title} aria-label={title}>'),
    "role, class or shared title changed",
  );
  assert.ok(src.includes("<b>{now ? wornLine(now) : wornShort(shown)}</b>"), "visible text changed");
  assert.ok(src.includes("if (!shown) return null;"), "empty mark is no longer hidden");
});
