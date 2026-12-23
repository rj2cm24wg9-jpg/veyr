import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { BOSSES } from "../../data/bosses.ts";
import { ZONES } from "../../data/zones.ts";
import { Colliders } from "../../world/collide.ts";
import { BURN_W, Chains, LAND_CHAINED, LAND_LOOSE, POST_R, POSTS, segDist, STUN } from "./boe-chain.ts";

const src = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");
const at = (i: number, dx = 0) => [POSTS[i][0] + dx, POSTS[i][1]] as const;

test("BOE-05: the posts stand inside his den, clear of the way in, with room to walk round them", () => {
  const def = BOSSES.boe;
  for (const [x, z] of POSTS) {
    assert.ok(Math.hypot(x, z) + POST_R + 1.8 < def.r, "he can pass outside it");
    assert.ok(Math.abs(x) > 4.5, "the way from the gate to him is open");
  }
});

test("BOE-05: his charge at a player behind a post is stopped by the post before it reaches the player", () => {
  const ox = ZONES.kennel.ox + BOSSES.boe.x, oz = BOSSES.boe.z;
  const col = new Colliders();
  const c = new Chains();
  POSTS.forEach(([x, z], i) => col.circle(ox + x, oz + z, POST_R, () => c.up[i]));
  // boe.ts: 15 m/s, resolved at 0.9 m, and any push over 0.05 m ends the charge in "dizzy"
  let x = ox - 1, stopped = false;
  const z = oz + POSTS[1][1], you = ox + POSTS[1][0] + POST_R + 0.6;
  for (let i = 0; i < 120 && !stopped; i++) {
    const nx = x + 15 / 60, s = col.resolve(nx, z, 0.9);
    stopped = Math.abs(s.x - nx) + Math.abs(s.z - z) > 0.05;
    x = s.x;
  }
  assert.ok(stopped);
  assert.ok(you - x > 1.5, "outside his 1.5 m bite");
  assert.deepEqual(c.change("charge", "dizzy", x - ox, z - oz), { k: "shear", post: 1 });
  assert.equal(col.resolve(ox + POSTS[1][0], z, 0.9).x, ox + POSTS[1][0], "a broken post no longer blocks");
});

test("BOE-05: only a charge shears a post, only a standing one, and a wall is not a post", () => {
  const c = new Chains();
  assert.equal(c.change("nip", "dizzy", ...at(0, 1.2)), null, "a parry beside a post");
  assert.equal(c.change("charge", "recover", ...at(0, 1.2)), null, "a charge that ran its length");
  assert.equal(c.change("charge", "dizzy", 0, 13), null, "the den's wall");
  assert.deepEqual(c.change("charge", "dizzy", ...at(0, 1.2)), { k: "shear", post: 0 });
  assert.equal(c.change("charge", "dizzy", ...at(0, 1.2)), null, "it is already down");
  assert.equal(c.loose, false);
});

test("BOE-05: the second post sets him loose, once, and he turns to the whistle after the stun", () => {
  const c = new Chains();
  c.change("charge", "dizzy", ...at(0, 1.2));
  assert.equal(c.change("dizzy", "recover", 0, 0), null, "one chain still holds");
  c.change("charge", "dizzy", ...at(1, -1.2));
  assert.equal(c.loose, true);
  assert.deepEqual(c.change("dizzy", "recover", 0, 0), { k: "loose" });
  assert.equal(c.change("nip", "recover", 0, 0), null);
});

test("BOE-05: the chains decide how long a dive leaves him down, and the seal opens only once he is loose", () => {
  const c = new Chains();
  assert.deepEqual(c.change("dive", "land", 0, 0), { k: "land", t: LAND_CHAINED, open: false });
  assert.equal(c.open("land", 3), false);
  c.fell();
  assert.deepEqual(c.change("dive", "land", 0, 0), { k: "land", t: LAND_LOOSE, open: true });
  assert.equal(c.open("land", 3), true);
  for (const st of ["fly", "dive", "idle", "dizzy"]) assert.equal(c.open(st, 3), false, st);
  assert.equal(c.open("land", 2), false);
  // even chained, he is down long enough for a blow; the reward is worth the trouble
  assert.ok(LAND_CHAINED >= 1.2 && LAND_LOOSE > 2 * LAND_CHAINED && STUN > 1.6);
});

test("BOE-05: the pulse burns along a standing chain only, and there is ground between them", () => {
  const c = new Chains(), him = [0, 5] as const;
  const mid = [(POSTS[0][0] + him[0]) / 2, (POSTS[0][1] + him[1]) / 2] as const;
  assert.equal(c.burns(...mid, ...him), true);
  assert.equal(c.burns(0, -3, ...him), false, "between the chains");
  assert.equal(c.burns(mid[0], mid[1] + BURN_W * 2, ...him), false, "a step aside");
  c.change("charge", "dizzy", ...at(0, 1.2));
  assert.equal(c.burns(...mid, ...him), false, "that chain is gone");
  assert.equal(segDist(3, 4, 0, 0, 0, 0), 5);
});

test("BOE-05: the posts travel as one number; an older runner's snapshot changes nothing", () => {
  const run = new Chains(), show = new Chains();
  run.change("charge", "dizzy", ...at(1, -1.2));
  assert.deepEqual(show.apply(run.snap()), [1]);
  assert.deepEqual(show.apply(run.snap()), [], "told once");
  for (const junk of [undefined, null, "1", 0.5, NaN]) assert.deepEqual(show.apply(junk), []);
  assert.deepEqual(show.up, run.up);
  run.reset();
  show.apply(run.snap());
  assert.deepEqual(show.up, [true, true], "a new fight stands them up again");
});

test("BOE-05: the body fits the bones boe.ts poses, within the boss budget", () => {
  const shipped = new URL("../../../../public/models/kennel_boss_boe_a.glb", import.meta.url);
  const b = readFileSync(existsSync(shipped) ? shipped : new URL("../../../../../Docs/art/staged/kennel_boss_boe_a.glb", import.meta.url));
  const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString("utf8"));
  const names: string[] = j.skins[0].joints.map((i: number) => j.nodes[i].name);
  // the bones boe.ts builds, side by side
  const own = src("./boe.ts").match(/function buildBoe[\s\S]*?\/\/ torso/)![0];
  const built = [...own.matchAll(/b\.bone\("(\w+)"(,|( \+ s),)/g)].flatMap((m) => (m[3] ? [m[1] + "L", m[1] + "R"] : [m[1]]));
  assert.deepEqual([...names].sort(), [...new Set(built)].sort());
  for (const i of j.skins[0].joints) assert.equal(j.nodes[i].rotation, undefined, "bones rest unturned, as the poses expect");
  const p = j.meshes[0].primitives;
  assert.equal(p.length, 1, "one draw");
  assert.ok(j.accessors[p[0].indices].count / 3 < 15000, "triangles");
  assert.ok(b.length < 200_000, "bytes");
  assert.ok(!j.images, "painted on the vertices");
});
