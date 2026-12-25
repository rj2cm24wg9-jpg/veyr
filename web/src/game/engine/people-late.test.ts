import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { MISSED, appear } from "./people.ts";
import { buildRealisticHuman } from "./rig.ts";
import { lookToHuman } from "../look.ts";
import { CAST } from "../cast.ts";

test("someone whose file is late, or never comes, is not missing for long: the rig's own figure stands in", async (t) => {
  // a host that never answers
  mock.method(globalThis, "fetch", () => new Promise<Response>(() => {}));
  t.after(() => mock.restoreAll());
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const rig = buildRealisticHuman(lookToHuman(CAST.edric)), bare = rig.mesh.skeleton.bones[0], seen = () => bare.visible && rig.mesh.layers.isEnabled(0);
  rig.mesh.layers.disable(0);   // as the game and the other players' code leave it before they ask
  void appear(rig, CAST.edric, "iiiii", true, () => true);
  t.mock.timers.tick(MISSED - 100);
  assert.equal(bare.visible, false, "a sword and a shield hang in the air with nobody there");
  t.mock.timers.tick(200);
  assert.equal(seen(), true, "still nobody there");
});
