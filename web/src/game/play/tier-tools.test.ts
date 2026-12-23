import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { weaponModel } from "./weapons.ts";
import { TIER_TOOLS } from "./tier-tools.data.ts";
import { toolGeometry } from "./tier-tools.ts";
import { PLAY_ITEMS as ITEMS } from "../data/items.ts";

const LADDER = ["wpn_stone_pick", "wpn_copper_pick", "wpn_home_bronze_pick", "wpn_iron_pick", "wpn_home_steel_pick", "wpn_home_blackiron_pick"];

const held = (id: string) => {
  const meshes: THREE.Mesh[] = [];
  weaponModel(id).traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  const box = new THREE.Box3().setFromObject(weaponModel(id));
  return { meshes, box, size: box.getSize(new THREE.Vector3()) };
};

test("every shaped tool is a real item with its own shape, one draw, within a light budget", () => {
  const seen = new Set<string>();
  for (const id of Object.keys(TIER_TOOLS)) {
    assert.ok(ITEMS[id], id);
    const { meshes } = held(id);
    assert.equal(meshes.length, 1, `${id} is one mesh`);
    const g = meshes[0].geometry;
    const tris = (g.index ? g.index.count : g.getAttribute("position").count) / 3;
    assert.ok(tris <= 600, `${id} ${tris} triangles`);
    seen.add(JSON.stringify(TIER_TOOLS[id]));
  }
  assert.equal(seen.size, Object.keys(TIER_TOOLS).length);
});

test("an upgrade never looks smaller: the head and the haft grow with the ladder", () => {
  let width = 0, top = 0;
  for (const id of LADDER) {
    const { size, box } = held(id);
    assert.ok(size.x >= width, `${id} head ${size.x.toFixed(2)} against ${width.toFixed(2)}`);
    assert.ok(box.max.y >= top - 1e-6, `${id} reaches ${box.max.y.toFixed(2)} against ${top.toFixed(2)}`);
    width = size.x;
    top = box.max.y;
  }
});

test("the grip stays at the origin, so the hand holds the haft as before", () => {
  for (const id of LADDER) {
    const { box } = held(id);
    assert.ok(box.min.y < -0.08 && box.min.y > -0.2, `${id} butt at ${box.min.y}`);
  }
});

test("every face of every part looks outward", () => {
  const v = () => new THREE.Vector3();
  for (const [id, shapes] of Object.entries(TIER_TOOLS))
    for (const [i, s] of shapes.entries()) {
      const g = toolGeometry(s), p = g.getAttribute("position"), mid = v();
      for (let k = 0; k < p.count; k++) mid.add(v().fromBufferAttribute(p, k));
      mid.divideScalar(p.count);
      let volume = 0;
      for (let k = 0; k < p.count; k += 3) {
        const [a, b, c] = [0, 1, 2].map((o) => v().fromBufferAttribute(p, k + o).sub(mid));
        volume += a.dot(b.cross(c)) / 6;
      }
      assert.ok(volume > 0, `${id} part ${i}`);
    }
});

test("the stone hatchet is a short flint tool, not the long metal battle axe", () => {
  const { box, size } = held("wpn_stone_hatchet");
  assert.ok(box.max.y < 0.5, `short haft, reaches ${box.max.y.toFixed(2)}`);
  // every axe in the hand faces +z and is thin across x
  assert.ok(box.max.z > -box.min.z, "blade forward");
  assert.ok(size.z > size.x * 2, "flat across the swing");
});

test("axes with their own loaded or forged model are left alone (enemies hold the iron axe too)", () => {
  assert.equal(TIER_TOOLS.wpn_iron_axe, undefined);
});
