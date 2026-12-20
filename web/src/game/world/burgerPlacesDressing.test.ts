import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { distToPolyline } from "../engine/noise.ts";
import { Batch, boxUV } from "../engine/kit.ts";
import { Colliders } from "./collide.ts";
import type { Ctx } from "./props.ts";
import { addBurgerPlacesDressing, BURGER_DRESSING_FOOTPRINTS, BURGER_SPUR_PATH } from "./burgerPlacesDressing.ts";

test("the Kingsroad spur connects the turnout, return landing and Barley Arch", () => {
  assert.deepEqual(BURGER_SPUR_PATH[0], [-128, 0.8]);
  assert.deepEqual(BURGER_SPUR_PATH.at(-1), [-130, 65]);
  for (const z of [39, 59]) assert.equal(distToPolyline(-130, z, BURGER_SPUR_PATH), 0);
  for (const [x, z, radius] of BURGER_DRESSING_FOOTPRINTS) {
    assert.ok(distToPolyline(x, z, BURGER_SPUR_PATH) > radius + 1.5);
    assert.ok(Math.hypot(x + 130, z - 59) > radius + 1.5);
    assert.ok(Math.hypot(x + 130, z - 65) > radius + 8);
  }
});

test("dressing stays outside the walked corridor, is batched and emits no light or shadow", () => {
  const root = new THREE.Group();
  const col = new Colliders();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true });
  const ox = 3000;
  const props: [string, number, number][] = [];
  const ctx: Ctx = {
    batch: new Batch(), M: { flat: mat } as Ctx["M"], col,
    h: (x) => { assert.ok(x > 2800); return 2; }, glows: [], lamps: [], fires: [], smoke: [],
  };
  const stock = (name: string) => (dressing: Ctx, x: number, z: number) => {
    props.push([name, x, z]);
    dressing.batch.add("planks", mat, boxUV(0.2, 0.2, 0.2).translate(x, 2, z));
  };
  addBurgerPlacesDressing(root, ctx, ox, { bench: stock("bench"), crate: stock("crate") });
  assert.deepEqual(props.map(([name]) => name), ["bench", "crate"]);
  assert.equal(root.children.length, 2);
  for (const object of root.children) {
    assert.ok(object instanceof THREE.Mesh);
    assert.equal(object.castShadow, false);
    const pos = object.geometry.getAttribute("position");
    for (let i = 0; i < pos.count; i++) {
      assert.ok(distToPolyline(pos.getX(i) - ox, pos.getZ(i), BURGER_SPUR_PATH) > 1.5);
    }
    object.geometry.dispose();
  }
  for (const [x, z] of BURGER_SPUR_PATH) {
    for (const dx of [-1.5, 0, 1.5]) assert.equal(Boolean(col.hit(ox + x + dx, z)), false);
  }
  const [stoneX, stoneZ] = BURGER_DRESSING_FOOTPRINTS[0];
  assert.ok(col.hit(ox + stoneX, stoneZ));
  assert.deepEqual([ctx.glows, ctx.lamps, ctx.fires, ctx.smoke], [[], [], [], []]);
  mat.dispose();
});
