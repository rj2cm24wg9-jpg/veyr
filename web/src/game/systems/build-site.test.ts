import assert from "node:assert/strict";
import test from "node:test";
import { PATH_MAIN, CASTLE_DOOR, SPAWN } from "../world/layout.ts";
import { Colliders } from "../world/collide.ts";
import { facingTurn, footprintPoints, groundAlongRay } from "./build-site.ts";
import { siteIssue } from "./site-issue.ts";
import { snapPiece } from "./homestead.ts";

const flat = () => 0;

test("roads, the castle door and the waking place refuse a piece; open ground and the old plot do not", () => {
  const [x, z] = PATH_MAIN[Math.floor(PATH_MAIN.length / 2)];
  assert.ok(siteIssue(snapPiece("wall", x, z, 0), flat));
  assert.equal(siteIssue(snapPiece("floor", CASTLE_DOOR.x, CASTLE_DOOR.z, 0), flat), "This place is protected.");
  assert.ok(siteIssue(snapPiece("floor", SPAWN.x, SPAWN.z, 0), flat));
  assert.equal(siteIssue(snapPiece("floor", 40, -50, 0), flat), null);
  for (let px = 7; px < 26; px += 2) for (let pz = -52; pz < -33; pz += 2)
    assert.equal(siteIssue(snapPiece("floor", px, pz, 0), flat), null, `old plot ${px},${pz}`);
});

test("a wall's footprint finds a trunk at its end, but not the wall next door", () => {
  const col = new Colliders();
  const wall = snapPiece("wall", 41, -51, 0); // spans x 40..42 at z -51
  const blocked = () => footprintPoints(wall).some((p) => col.hit(p.x, p.z, 0.05, "homestead"));
  col.scoped("homestead").box(42, -50, 0.17, 2);
  assert.equal(blocked(), false);
  col.circle(41.85, wall.z!, 0.25);
  assert.equal(col.hit(41, wall.z!, 0.3), false, "the centre alone misses it");
  assert.equal(blocked(), true);
});

test("the sight line lands on raised ground, not on the plane under it", () => {
  const hill = (x: number) => 4 + x * 0.1;
  const eye = { x: 0, y: 5.6, z: 0 };
  const s = Math.SQRT1_2;
  const at = groundAlongRay(eye, { x: s, y: -s, z: 0 }, 40, hill)!;
  assert.ok(Math.abs(at.y - hill(at.x)) < 0.01);
  assert.ok(Math.abs(at.x - 1.6 / 1.1) < 0.02, String(at.x));
  assert.equal(groundAlongRay(eye, { x: 0.98, y: 0.2, z: 0 }, 40, hill), null);
});

test("a piece starts out facing the player", () => {
  // piece front is +z at turn 0 and +x at turn 1; looking along -z sees a turn-0 front
  assert.equal(facingTurn(Math.PI), 0);
  assert.equal(facingTurn(0), 2);
  assert.equal(facingTurn(-Math.PI / 2), 1);
  assert.equal(facingTurn(Math.PI / 2), 3);
});
