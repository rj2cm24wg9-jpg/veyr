import { test } from "node:test";
import assert from "node:assert/strict";
import { FINDS } from "../data/explore.ts";
import { CACHES } from "../data/world.ts";
import { chestOpenFx, chestRichness } from "./chestfx.ts";

const caches = FINDS.filter((f) => f.kind === "cache" && f.loot);

test("every cache and chest in the game opens with sane numbers", () => {
  for (const loot of [...caches.map((f) => f.loot!), ...Object.values(CACHES), []]) {
    const f = chestOpenFx(loot);
    for (const b of [f.burst, f.coins, ...f.gems].filter((x) => x !== null)) {
      assert.ok(Number.isInteger(b.n) && b.n > 0 && b.n <= 40, `count ${b.n}`);
      for (const v of [b.speed, b.life, b.size]) assert.ok(Number.isFinite(v) && v > 0);
      assert.ok(b.color >= 0 && b.color <= 0xffffff);
    }
    assert.ok(f.ring.radius > 1 && f.ring.radius < 3);
    assert.ok(f.shaft.seconds > 0 && f.shaft.seconds <= 2 && f.shaft.rate * f.shaft.seconds <= 60, "the shaft stays a few dozen motes");
  }
});

test("a fat purse throws more coins and opens louder than a trapper's box", () => {
  const poor = chestOpenFx([["cons_bandage", 2], ["coin_crown", 15]]);
  const rich = chestOpenFx([["gem_amethyst", 2], ["coin_crown", 90]]);
  assert.ok(rich.coins!.n > poor.coins!.n);
  assert.ok(rich.burst.n > poor.burst.n);
  assert.ok(rich.ring.radius > poor.ring.radius);
  assert.ok(chestRichness([["coin_crown", 500]]) <= 1);
});

test("no crowns, no coins; gems flash once per kind in their own colour", () => {
  assert.equal(chestOpenFx([["mat_wood", 1]]).coins, null);
  assert.equal(chestOpenFx([["mat_wood", 1]]).gems.length, 0);
  const g = chestOpenFx([["gem_ruby", 1], ["gem_sapphire", 2], ["gem_ruby", 1]]).gems;
  assert.equal(g.length, 2);
  assert.notEqual(g[0].color, g[1].color);
});
