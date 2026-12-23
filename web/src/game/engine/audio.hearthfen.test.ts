import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Charlie, 21 Dec 2026: delete the ticking/beeping sound in Hearthfen. That was the
// ambient smith's-hammer ping near Mara's forge (a metallic tone every ~0.65 s,
// audible across most of the village). It must stay gone; the rest of the
// ambience (birds, crickets, music box) is untouched.
const src = readFileSync(new URL("./audio.ts", import.meta.url), "utf8");
const game = readFileSync(new URL("../Game.ts", import.meta.url), "utf8");

test("no ambient forge-hammer tick in Hearthfen", () => {
  assert.doesNotMatch(src, /forgeNext/);
  assert.doesNotMatch(src, /o\.forge/);
  assert.doesNotMatch(game, /forge: P\.zone === "over"/);
});

test("other ambience still present", () => {
  assert.match(src, /birdNext/);
  assert.match(src, /boxNote/);
  assert.match(src, /amb_forest/);
});
