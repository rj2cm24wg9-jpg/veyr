import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { InstancedMesh, MeshStandardMaterial, PerspectiveCamera } from "three";
import type { Mats } from "../engine/materials.ts";
import { distToPolyline, smoothPath } from "../engine/noise.ts";
import type { Colliders } from "./collide.ts";
import { buildPlacedLandmarks } from "./landmark-kit.ts";
import { WAYLIGHTS } from "./waylight-places.ts";
import { buildWaylights, nearWaylight, readWaylights } from "./waylights.ts";

const saved = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v) } });
beforeEach(() => { saved.clear(); saved.set("veyrmarch.char", "a"); });

const window = new MeshStandardMaterial();
function village() {
  const posts: number[][] = [];
  const col = { circle: (x: number, z: number, r: number) => posts.push([x, z, r]) } as unknown as Colliders;
  const root = buildWaylights({ M: { window } as unknown as Mats, col, h: () => 0 });
  /** the player stands `back` metres south of the spot; the third-person camera is 5 m behind, looking north */
  const look = (x: number, z: number, back = 2) => {
    const camera = new PerspectiveCamera();
    camera.position.set(x, 3, z - back - 5);
    camera.lookAt(x, 1.5, z);
    camera.updateMatrixWorld(true);
    (root.children[0] as InstancedMesh).onBeforeRender(null!, null!, camera, null!, null!, null!);
  };
  return { root, posts, look, state: () => root.userData.waylights() as { woken: string[]; flare: number[] } };
}

test("the posts line the first errands: beside the road, never on it, and one in sight of the next", () => {
  // layout.ts PATH_MAIN and CREEK as shipped (it cannot be imported here: extensionless import)
  const road = smoothPath([[1.5, -40], [1.5, -24], [0.5, -8], [1, 8], [0, 26], [3, 38], [5, 50], [-3, 64], [-7, 78], [-2, 92], [5, 106]]);
  const creek = smoothPath([[-112, 36], [-84, 41], [-60, 38], [-38, 44], [-18, 41], [0, 45], [18, 49], [40, 46]]);
  for (const w of WAYLIGHTS) {
    assert.ok(distToPolyline(w.x, w.z, road) > 2, `${w.id} stands on the road`);
    assert.ok(distToPolyline(w.x, w.z, creek) > 2.5, `${w.id} stands in the creek`);
    assert.ok(Math.hypot(w.x, w.z) > 30, `${w.id} is outside the palisade, where the village lamps stop`);
    assert.ok(WAYLIGHTS.some((o) => o !== w && Math.hypot(o.x - w.x, o.z - w.z) < 22), `${w.id} is out of sight of the rest`);
  }
  assert.equal(new Set(WAYLIGHTS.map((w) => w.id)).size, WAYLIGHTS.length);
});

test("a light wakes for the player who comes up to it, not from across the way", () => {
  const { x, z } = WAYLIGHTS[2];
  assert.equal(nearWaylight(x, z - 7, 0, 1), 2, "third person: camera behind the player");
  assert.equal(nearWaylight(x, z - 2, 0, -1), 2, "first person, even looking away");
  assert.equal(nearWaylight(x, z - 12, 0, 1), -1);
  assert.equal(nearWaylight(-22, -34, 22, 44), -1, "the title view wakes nothing");
});

test("woken lights are kept for that character, and a rebuilt world finds them lit", () => {
  const v = village();
  assert.equal(v.posts.length, WAYLIGHTS.length, "each post can be bumped into");
  v.look(100, 100);
  assert.deepEqual(v.state().woken, []);
  v.look(WAYLIGHTS[0].x, WAYLIGHTS[0].z);
  assert.deepEqual(v.state().woken, ["gate"]);
  const again = village();
  again.look(100, 100);
  assert.deepEqual(again.state().woken, ["gate"]);
  saved.set("veyrmarch.char", "b");
  const other = village();
  other.look(100, 100);
  assert.deepEqual(other.state().woken, [], "another character starts cold");
});

test("the last light sends a flare from the far end to the gate", () => {
  const v = village();
  for (const w of [...WAYLIGHTS].reverse()) v.look(w.x, w.z);
  const { woken, flare } = v.state();
  assert.equal(woken.length, WAYLIGHTS.length);
  const rest = flare.slice(1);
  assert.deepEqual([...rest].sort((a, b) => a - b), rest, "the farther light is due sooner");
  assert.ok(rest.every((f) => f < 0));
});

test("a damaged or foreign save reads as cold, and keeps only known lights", () => {
  for (const raw of [null, "", "{", "7", '{"gate":1}']) assert.equal(readWaylights(raw).size, 0);
  assert.deepEqual([...readWaylights('["ford","old_light","ford"]')], ["ford"]);
});

test("light is two draws and within a small triangle budget", () => {
  const { root } = village();
  const meshes = root.children as InstancedMesh[];
  assert.equal(meshes.length, 2);
  const tris = meshes.reduce((n, m) => n + (m.geometry.index?.count ?? m.geometry.getAttribute("position").count) / 3 * m.count, 0);
  assert.ok(tris < 2600, `${tris} triangles`);
});

test("Hearthfen's world gets the waylights, and no other land does", () => {
  const ctx = { M: { window } as unknown as Mats, col: { circle() {} } as unknown as Colliders, h: () => 0 };
  assert.ok(buildPlacedLandmarks("hearthfen", ctx, 0)!.getObjectByName("waylights"));
  assert.equal(buildPlacedLandmarks("mire", ctx, 9000)!.getObjectByName("waylights"), undefined);
});
