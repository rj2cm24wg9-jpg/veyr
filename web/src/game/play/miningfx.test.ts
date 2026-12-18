import { test } from "node:test";
import assert from "node:assert/strict";
import { ORES, type Ore } from "../data/mining.ts";
import { mixHex, strikeFx } from "./miningfx.ts";

const all = Object.keys(ORES) as Ore[];

test("every ore has a strike and a final blow with sane numbers", () => {
  for (const ore of all) {
    for (const final of [false, true]) {
      const f = strikeFx(ore, final);
      for (const b of [f.dust, f.sparks, f.glint].filter((x) => x !== null)) {
        assert.ok(Number.isInteger(b.n) && b.n > 0 && b.n <= 40, `${ore} count ${b.n}`);
        for (const v of [b.speed, b.life, b.size]) assert.ok(Number.isFinite(v) && v > 0, `${ore} ${v}`);
        assert.ok(b.color >= 0 && b.color <= 0xffffff);
      }
      assert.ok(f.shake > 0 && f.shake < 0.4);
      assert.equal(f.ring !== null, final);
    }
  }
});

test("deeper ores strike brighter than shallow ones", () => {
  assert.ok(strikeFx("graveiron").sparks.n > strikeFx("copper").sparks.n);
  assert.ok(strikeFx("graveiron").arc.radius > strikeFx("stone").arc.radius);
  assert.ok(strikeFx("blackiron").shake > strikeFx("tin").shake);
});

test("the seam giving way throws more dust than a strike", () => {
  for (const ore of all) assert.ok(strikeFx(ore, true).dust.n > strikeFx(ore).dust.n);
});

test("gems and the deep metals glint; plain rock does not", () => {
  for (const ore of ["amethyst", "sapphire", "ruby", "silver", "gold", "graveiron"] as Ore[]) assert.ok(strikeFx(ore).glint, ore);
  for (const ore of ["stone", "copper", "tin", "coal"] as Ore[]) assert.equal(strikeFx(ore).glint, null, ore);
});

test("mixHex blends per channel and clamps", () => {
  assert.equal(mixHex(0x000000, 0xffffff, 0.5), 0x808080);
  assert.equal(mixHex(0x102030, 0xffffff, 0), 0x102030);
  assert.equal(mixHex(0x102030, 0xffffff, 2), 0xffffff);
});
