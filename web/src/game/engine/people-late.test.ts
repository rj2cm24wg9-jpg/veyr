import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { MISSED, appear, missed, soFar, tried } from "./people.ts";
import { buildRealisticHuman } from "./rig.ts";
import { lookToHuman } from "../look.ts";
import { CAST, type PersonId } from "../cast.ts";
import { gobkitTries } from "../play/gobkit.ts";

/** Someone in the world whose file does not come, as the game and the other players' code leave them before they ask. */
function someone(who: PersonId, code: string) {
  const rig = buildRealisticHuman(lookToHuman(CAST[who])), bare = rig.mesh.skeleton.bones[0];
  rig.mesh.layers.disable(0);
  const person = appear(rig, CAST[who], code, true, () => true);
  person.catch(() => {});
  return { person, bare, seen: () => bare.visible && rig.mesh.layers.isEnabled(0) };
}
/** Everything that only waits for something else already settled. */
const settle = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };
function clock(t: { after(f: () => void): void; mock: { timers: { enable(o: { apis: "setTimeout"[] }): void; tick(ms: number): void } } }) {
  // a host that never answers
  mock.method(globalThis, "fetch", () => new Promise<Response>(() => {}));
  t.after(() => mock.restoreAll());
  t.mock.timers.enable({ apis: ["setTimeout"] });
  return async (ms: number) => { t.mock.timers.tick(ms); await settle(); };
}

test("someone whose file is late, or never comes, is not missing for long: the rig's own figure stands in", async (t) => {
  const wait = clock(t), edric = someone("edric", "iiiii");
  await wait(MISSED - 100);
  assert.equal(edric.bare.visible, false, "a sword and a shield hang in the air with nobody there");
  await wait(200);
  assert.equal(edric.seen(), true, "still nobody there");
  // other armour, another rig: the same file is still awaited, and has been for long enough
  const again = someone("edric", "lllll");
  await settle();
  assert.equal(again.seen(), true, "gone for another six seconds because they changed their armour");
});

test("a body the host has refused over and over is not waited for again", async (t) => {
  const wait = clock(t), corin = someone("corin", "-----");
  let left = false;
  corin.person.catch(() => (left = true));
  for (const ms of [4000, 8000, 16000, 30000, 60000]) await wait(ms);
  assert.equal(left, true, "the game is never told to fall back on the old body");
  const next = someone("corin", "iiiii");
  await assert.rejects(next.person, /does not arrive/);
  assert.equal(next.seen(), true, "a sword and a shield hang in the air while the old body is on its way");
  await settle();   // it is asked for all the same, on the clock of this test
});

test("the next in the queue waits until the host has answered, not until the file is here", async (t) => {
  const wait = clock(t);
  void someone("isolde", "-----");
  let next = false, plain = false;
  void tried(CAST.isolde, "-----", true).then(() => (next = true));
  void missed(CAST.isolde, "-----", true).then(() => (plain = true));
  await wait(1000);
  assert.deepEqual([next, plain], [false, false]);
  gobkitTries.itemError("/models/shared_player_isolde_a_lod1.glb");
  await settle();
  assert.deepEqual([next, plain], [true, false], "one refused file holds up everybody else");
  await wait(MISSED);
  assert.equal(plain, true);
  assert.equal(soFar(CAST.isolde, "-----", true), null);
});
