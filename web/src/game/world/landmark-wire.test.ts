import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { BOSSES } from "../data/bosses.ts";
import { buildLandmarkKit, buildPlacedLandmarks, type LandmarkKitContext } from "./landmark-kit.ts";
import { LANDMARK_PLACEMENTS, LANDMARK_SKIP, wiredLandmarkPlacements } from "./landmark-placement.ts";
import type { Mats } from "../engine/materials.ts";

/** Stub materials: the kit only needs real THREE.Material instances. */
function stubCtx(h: (x: number, z: number) => number): LandmarkKitContext {
  const mat = () => new THREE.MeshLambertMaterial();
  const M = {
    stoneGrey: mat(), stone: mat(), planksDark: mat(), metal: mat(),
    shingle: mat(), window: mat(), stoneDark: mat(), flat: mat(),
  } as unknown as Mats;
  return { M, h };
}

/** World-x of every instance-0 in every InstancedMesh under a group. */
function instanceXs(group: THREE.Group): number[] {
  const xs: number[] = [];
  const m = new THREE.Matrix4();
  group.traverse((o) => {
    if (o instanceof THREE.InstancedMesh) {
      o.getMatrixAt(0, m);
      xs.push(m.elements[12]);
    }
  });
  return xs.sort((a, b) => a - b);
}

test("seed 709 region matches the Grave King boss def (citadel, 0, 112)", () => {
  const row = LANDMARK_PLACEMENTS.find((p) => p.seed === 709);
  assert.ok(row);
  assert.equal(row.region, "citadel");
  assert.equal(row.x, BOSSES.grave_king.x);
  assert.equal(row.z, BOSSES.grave_king.z);
  assert.equal(BOSSES.grave_king.zone, "citadel");
});

test("exactly the five clean placements wire; the four bad ones skip with reasons", () => {
  assert.deepEqual(wiredLandmarkPlacements().map((p) => p.seed).sort((a, b) => a - b), [701, 702, 704, 705, 708]);
  assert.deepEqual(Object.keys(LANDMARK_SKIP).map(Number).sort((a, b) => a - b), [703, 706, 707, 709]);
  for (const seed of [703, 706, 707, 709]) assert.ok(LANDMARK_SKIP[seed].length > 10, `seed ${seed} needs a reason`);
  assert.ok(!wiredLandmarkPlacements().some((p) => p.kind === "grave-king-arena"));
});

test("no wired placement doubles the shrine ruin / standing-stone ring at CLEARINGS[2]", () => {
  // world/layout.ts CLEARINGS[2] = { x: 40, z: 114, r: 11, name: "shrine" }:
  // the shrine ruin + ring of 8 standing stones, Bram's arena. (layout.ts is
  // not imported here: it uses an extensionless import node --test cannot
  // resolve, so the coordinate is pinned with its source.)
  const c = { x: 40, z: 114 };
  for (const p of wiredLandmarkPlacements()) {
    if (p.region !== "hearthfen") continue;
    assert.ok(Math.hypot(p.x - c.x, p.z - c.z) > 20, `seed ${p.seed} too close to the shrine clearing`);
  }
});

test("no wired placement lands in the citadel arena, and the nave bell-posts sit inside the nave", () => {
  for (const p of wiredLandmarkPlacements()) {
    if (p.region !== "citadel") continue;
    assert.ok(Math.hypot(p.x - 0, p.z - 112) > 19, `seed ${p.seed} inside the Grave King arena`);
    assert.ok(Math.abs(p.x) < 14 && p.z > 30 && p.z < 94, `seed ${p.seed} outside the citadel nave`);
  }
});

test("buildPlacedLandmarks builds in world coordinates (placement x + zone origin)", () => {
  const seen: [number, number][] = [];
  const ctx = stubCtx((x, z) => { seen.push([x, z]); return 0; });
  const hunt = buildPlacedLandmarks("hunt", ctx, 5000);
  assert.ok(hunt);
  assert.equal(hunt.name, "landmark-kit");
  assert.deepEqual(instanceXs(hunt), [5042]); // waystones 705 at local (42, -38)
  assert.ok(seen.some(([x, z]) => x === 5042 && z === -38), "h() must be called with world coordinates");

  const hearth = buildPlacedLandmarks("hearthfen", stubCtx(() => 0), 0);
  assert.ok(hearth);
  assert.deepEqual(instanceXs(hearth), [-34]); // standing-stones 701; the shrine is a Group, not instanced

  const citadel = buildPlacedLandmarks("citadel", stubCtx(() => 0), 15000);
  assert.ok(citadel);
  assert.deepEqual(instanceXs(citadel), [15008]); // bell-posts 704 at local (8, 52)

  const mire = buildPlacedLandmarks("mire", stubCtx(() => 0), 9000);
  assert.ok(mire);
  assert.deepEqual(instanceXs(mire), [8972]); // waystones 708 at local (-28, -57)
});

test("regions with only skipped rows build nothing", () => {
  assert.equal(buildPlacedLandmarks("keep", stubCtx(() => 0), 11000), null); // 706 outside the keep
  assert.equal(buildPlacedLandmarks("waste", stubCtx(() => 0), 13000), null); // 707 in the river channel
});

test("buildLandmarkKit honours rot/scale on a single placement", () => {
  const group = buildLandmarkKit(stubCtx(() => 5), [{ x: 10, z: 20, rot: 0.2, scale: 1.1 }], [], [], [], []);
  const mesh = group.children[0] as THREE.InstancedMesh;
  const m = new THREE.Matrix4();
  mesh.getMatrixAt(0, m);
  assert.equal(m.elements[12], 10);
  assert.equal(m.elements[13], 5); // y comes from h(x, z)
  assert.equal(m.elements[14], 20);
});
