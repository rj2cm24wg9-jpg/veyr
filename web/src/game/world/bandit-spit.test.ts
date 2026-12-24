import assert from "node:assert/strict";
import { test } from "node:test";
import { Box3, BoxGeometry, Mesh, MeshBasicMaterial, Object3D, Vector3 } from "three";
import { buildBanditSpit } from "./bandit-spit.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";

const settle = () => new Promise((r) => setTimeout(r, 0));
function lay(roast: () => Promise<Object3D>) {
  const keys = new Set<string>(), ctx = { glows: [] } as unknown as Ctx;
  let tris = 0;
  const put = ((_c, key, g) => { keys.add(key); tris += (g.index?.count ?? g.getAttribute("position").count) / 3; }) as typeof Put;
  const frame = { at: (x: number, y: number, z: number) => new Vector3(3091.6 + x, 1 + y, -82 + z) } as Frame;
  return { keys, tris, root: new Object3D(), spit: buildBanditSpit(put, ctx, frame, new MeshBasicMaterial(), new Vector3(), roast) };
}
const joint = () => { const o = new Object3D(); o.add(new Mesh(new BoxGeometry(0.88, 0.4, 0.39), new MeshBasicMaterial())); return Promise.resolve(o); };

test("the forks, coals and log join the camp's meshes, and all that turns is one mesh", async () => {
  const { keys, tris, root, spit } = lay(joint);
  assert.deepEqual([...keys].sort(), ["bark", "ember", "flat"]);
  assert.ok(tris < 600, `${tris} triangles`);
  spit.turn(root, 0);
  await settle();
  spit.turn(root, 1);
  let meshes = 0;
  root.traverse((o) => void (meshes += (o as Mesh).isMesh ? 1 : 0));
  assert.equal(meshes, 1);
  const g = (spit.axle.children[0] as Mesh).geometry, box = new Box3().setFromBufferAttribute(g.getAttribute("position") as never);
  assert.ok(box.max.x > 0.25 && box.max.x < 0.6, "the joint is on the pole, clear of the coals");
});

test("it turns, and the hand's place goes round with the crank at the turner's end", () => {
  const { root, spit } = lay(() => new Promise(() => {}));
  const seen: Vector3[] = [];
  for (const t of [0, 1.4, 2.8, 4.2]) {
    spit.turn(root, t);
    root.updateMatrixWorld(true);
    const { hand, at } = spit.seat;
    // the same point, taken from the mesh itself
    const onMesh = (spit.axle.children[0] as Mesh).localToWorld(new Vector3(0, 0.13, -1.52));
    assert.ok(onMesh.distanceTo(hand) < 1e-6, `${onMesh.toArray()} and ${hand.toArray()}`);
    assert.ok(hand.z - at.z > 0.3 && hand.z - at.z < 0.6, "within reach of the log");
    seen.push(hand.clone());
  }
  assert.ok(seen[0].distanceTo(seen[2]) > 0.2);
});

test("if the joint does not load the spit still turns", async () => {
  const warn = console.warn;
  console.warn = () => {};
  const { root, spit } = lay(() => Promise.reject(new Error("offline")));
  spit.turn(root, 0);
  await settle();
  spit.turn(root, 1);
  console.warn = warn;
  assert.equal(spit.axle.parent, root);
});
