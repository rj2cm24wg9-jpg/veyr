import { test } from "node:test";
import assert from "node:assert/strict";
import { ADV, ADV_ANIMS, ADV_HEIGHT } from "./models.ts";
import { HUMAN_BASE_HEIGHT } from "./rig.ts";

test("adventurer clip source is the knight body and heights are sane", () => {
  assert.equal(ADV_ANIMS, ADV.knight, "shared clips come from the knight file");
  assert.ok(ADV_HEIGHT > 1.5 && ADV_HEIGHT < 2);
  assert.ok(HUMAN_BASE_HEIGHT >= ADV_HEIGHT, "hero stands at or above adventurer height");
  for (const url of Object.values(ADV)) assert.ok(url.startsWith("/models/adv_") && url.endsWith(".glb"));
});
