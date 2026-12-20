import assert from "node:assert/strict";
import test from "node:test";
import { MOB_LOOT } from "../data/world.ts";
import { STANDARD_BEARER_ATTACKS, standardBearerCanUse } from "./standardBearerRules.ts";

test("the Standard Bearer adds the banner plant at half of its active HP pool", () => {
  for (const max of [900, 1800]) {
    assert.deepEqual(STANDARD_BEARER_ATTACKS.filter((a) => standardBearerCanUse(a.name, max / 2 + 1, max)).map((a) => a.name), ["pike"]);
    assert.deepEqual(STANDARD_BEARER_ATTACKS.filter((a) => standardBearerCanUse(a.name, max / 2, max)).map((a) => a.name), ["plant", "pike"]);
  }
});

test("the amber pike is guardable and the red banner pulse must be dodged or exited", () => {
  const [plant, pike] = STANDARD_BEARER_ATTACKS;
  assert.equal(plant.unblockable, true);
  assert.equal("unblockable" in pike, false);
  assert.equal(pike.shape, 2);
  assert.equal(plant.shape, 0);
  assert.notEqual(pike.color, plant.color);
  assert.ok(plant.tell > pike.tell);
  assert.ok(plant.recover > pike.recover);
  assert.ok(STANDARD_BEARER_ATTACKS.every((a) => a.tell >= 1 && a.lunge === 0));
});

test("only the Standard Bearer drops the existing Ruined Banner and its drop is guaranteed", () => {
  const bannerDrops = Object.entries(MOB_LOOT).flatMap(([kind, loot]) =>
    loot.filter(([id]) => id === "mat_ruined_banner").map((drop) => [kind, ...drop]),
  );
  assert.deepEqual(bannerDrops, [["standard_bearer", "mat_ruined_banner", 1, 1]]);
});
