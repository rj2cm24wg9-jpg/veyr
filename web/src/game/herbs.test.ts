import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { HerbPatches, herbRegrown, isHerb, marigoldGeo, plantAt, rotcapGeo, wheatGeo, widowsveilGeo, type HerbKind, type HerbNode } from "./herbs.ts";

const tuft = () => new THREE.Group().add(new THREE.Mesh());
const node = (id: string, x: number, kind: HerbKind = "marigold"): HerbNode => ({ id, kind, x, y: 2, z: 0, max: 3, mesh: tuft() });
function garden(...nodes: HerbNode[]) {
  const left = new Map(nodes.map((n) => [n.id, 3])), count = (n: HerbNode) => left.get(n.id)!;
  let regrow = 75;
  const h = new HerbPatches();
  h.enter(nodes, count);
  const run = (s: number, x = 0) => { for (let t = 0; t < s; t += 1 / 30) h.update(1 / 30, count, () => regrow, 75, { x, y: 2, z: 0 }, (away) => (away < 50 ? 1 : 0)); };
  return { h, left, run, wait: (s: number) => void (regrow = s) };
}
const m = new THREE.Matrix4(), c = new THREE.Color();
/** how grown each plant that stands is, as the shader reads it */
const grown = (h: HerbPatches, kind: HerbKind = "marigold") => Array.from({ length: h.meshes[kind].count - h.picked.length }, (_, i) => {
  h.meshes[kind].getMatrixAt(i, m);
  const col = (k: number) => new THREE.Vector3().setFromMatrixColumn(m, k).length();
  return col(1) / col(0);
});
function bloom(h: HerbPatches) {
  const sh = { uniforms: {}, vertexShader: "#include <common>\n#include <begin_vertex>\n#include <project_vertex>", fragmentShader: "" };
  (h.meshes.marigold.material as THREE.Material).onBeforeCompile(sh as never, {} as never);
  const [, bud, b0, b1, flower, f0, f1] = sh.vertexShader.match(/1\.0 - ([\d.]+) \* smoothstep\(([\d.]+), ([\d.]+), grown\) - ([\d.]+) \* smoothstep\(([\d.]+), ([\d.]+), grown\)/)!.map(Number);
  return (g: number) => bud * THREE.MathUtils.smoothstep(g, b0, b1) + flower * THREE.MathUtils.smoothstep(g, f0, f1);
}

test("herbs: one plant is picked for each the realm counts, comes to hand, and the patch gives or takes none itself", () => {
  const n = node("a", 1), { h, left, run } = garden(n), open = bloom(h);
  run(0.1);
  assert.equal(h.meshes.marigold.count, 3);
  for (const now of [2, 1, 0]) {
    left.set("a", now);
    run(0.01);
    assert.equal(grown(h).filter((g) => open(g) > 0.99).length, now, "as many in flower as can be picked");
    assert.equal(h.picked.length, 1);
    const at = plantAt(n, now);
    assert.ok(Math.hypot(h.picked[0].x - at.x, h.picked[0].z - at.z) < 1e-6, "the one that comes is the one that is gone");
    run(1);
    assert.equal(h.picked.length, 0);
  }
  assert.equal(h.meshes.marigold.count, 3);
});

test("herbs: how far on a picked patch is can be told at a glance: gold stems, green shoots, buds, and flowers only when it is ripe", () => {
  const { h, left, run, wait } = garden(node("a", 1)), open = bloom(h);
  const look = () => { h.meshes.marigold.getColorAt(0, c); return { g: grown(h)[0], red: (c.r * 0.27) / (c.g * 0.36) }; };
  run(0.1);
  left.set("a", 0);
  const seen = [75, 55, 35, 15, 0].map((s) => { wait(s); run(0.6); return look(); });
  assert.ok(seen[0].red > 1.25, "gold");
  assert.ok(seen.slice(2).every((q) => q.red < 0.8), "green by half way");
  assert.ok(seen.every((q, i) => !i || q.g > seen[i - 1].g + 0.02), "taller at every look");
  assert.deepEqual([open(seen[0].g), open(seen[2].g)], [0, 0], "no flower by half way");
  assert.ok(open(seen[4].g) > 0.4 && open(seen[4].g) < 0.7, "buds at the last");
  left.set("a", 3);
  run(2);
  assert.ok(grown(h).every((g) => open(g) > 0.99));
  assert.ok(herbRegrown(0, 75) < 0.7);
});

test("herbs: arriving at a patch someone already picked shows it picked, and one picked far off sends nothing to this hand", () => {
  const n = node("a", 1), h = new HerbPatches();
  h.enter([n], () => 1);
  h.update(1 / 30, () => 1, () => 0, 75, { x: 0, y: 2, z: 0 }, () => 1);
  assert.equal(h.picked.length, 0);
  assert.equal(grown(h).filter((g) => g > 0.9).length, 1);
  h.update(1 / 30, () => 0, () => 75, 75, { x: 20, y: 2, z: 0 }, () => 1);
  assert.equal(h.picked.length, 0);
});

test("herbs: every patch of a kind in sight is one draw, none when there are none, and never more triangles than the tufts they replace", () => {
  const { h, run } = garden(node("a", 0), node("b", 20), node("c", 400), node("w", 10, "widowsveil"));
  run(0.1);
  assert.deepEqual([h.meshes.marigold.count, h.meshes.widowsveil.count], [6, 3]);
  for (const x of [0, 20]) assert.ok(h.meshes.marigold.boundingSphere!.containsPoint(new THREE.Vector3(x, 2.6, 0)));
  run(0.1, 200);
  assert.ok(!h.meshes.marigold.visible && !h.meshes.widowsveil.visible);
  // a tuft was 800; with a second patch behind the player in the same draw, two together still come to less
  for (const g of [marigoldGeo(), widowsveilGeo(), rotcapGeo()]) assert.ok((g.index!.count / 3) * 3 * 2 <= 800, `${g.index!.count / 3} triangles`);
  assert.ok(wheatGeo().index!.count / 3 * 3 <= 198, "a wheat tuft was 198");
});

test("herbs: petals fold on to the heart of their flower, plants stand clear of one another, and each on its own ground", () => {
  for (const g of [marigoldGeo(), widowsveilGeo(), wheatGeo(), rotcapGeo()]) {
    const at = g.getAttribute("position"), petal = g.getAttribute("aPetal"), hearts = new Set<string>();
    for (let i = 0; i < at.count; i++) if (Math.hypot(petal.getX(i), petal.getY(i), petal.getZ(i))) hearts.add([at.getX(i) - petal.getX(i), at.getY(i) - petal.getY(i), at.getZ(i) - petal.getZ(i)].map((v) => v.toFixed(3)).join());
    assert.ok(hearts.size >= 4 && hearts.size <= 6);
  }
  const n = { x: 3030, z: 60, max: 3 }, b = [0, 1, 2].map((i) => plantAt(n, i));
  for (const [i, j] of [[0, 1], [1, 2], [0, 2]]) assert.ok(Math.hypot(b[i].x - b[j].x, b[i].z - b[j].z) > 0.6);
  const h = new HerbPatches(), slope = node("a", 0);
  h.enter([slope], () => 3, (x) => x * 0.5);
  h.update(1 / 30, () => 3, () => 0, 75, { x: 0, y: 0, z: 0 }, () => 1);
  for (let i = 0; i < 3; i++) { h.meshes.marigold.getMatrixAt(i, m); assert.ok(Math.abs(m.elements[13] + 0.02 - m.elements[12] * 0.5) < 1e-5); }
});

test("herbs: a tuft that another layer has joined into one mesh is put out of sight as well", () => {
  const n = node("a", 1), { run } = garden(n);
  run(0.1);
  assert.equal(n.mesh.scale.x, 1, "its own tuft is hidden instead");
  n.mesh.clear();
  run(0.1);
  assert.ok(n.mesh.scale.x < 0.01);
});

test("herbs: wheat comes up green in a gold field and turns gold only when it can be cut; rotcap goes from pale cut stalks to dark caps", () => {
  assert.deepEqual(["wheat", "rotcap", "marigold", "widowsveil", "stone", undefined].map(isHerb), [true, true, true, true, false, false]);
  for (const kind of ["wheat", "rotcap"] as const) {
    const { h, left, run, wait } = garden(node("a", 1, kind)), look = () => { h.meshes[kind].getColorAt(0, c); return [c.r, c.g, c.b] as const; };
    run(0.1);
    assert.deepEqual(look(), [1, 1, 1]);
    left.set("a", 0);
    const [cut, shoots, , late] = [75, 40, 20, 0].map((s) => { wait(s); run(0.6); return look(); });
    if (kind === "wheat") {
      const red = (q: readonly number[]) => (q[0] * 0.44) / (q[1] * 0.26);
      assert.ok(cut[0] < 0.6 && red(cut) > 1.4, "dark stubble");
      assert.ok(red(shoots) < 0.7 && red(late) < 0.9, "green right up to the last");
    } else assert.ok(cut[0] > 1.5 && cut[0] > shoots[0] && shoots[0] > late[0], "pale where it was cut, and darker as it grows");
    left.set("a", 3);
    run(2);
    assert.deepEqual(look(), [1, 1, 1]);
    assert.ok(grown(h, kind).every((g) => g > 0.99));
  }
});

test("herbs: each wheat patch has one wand, cut or ripe, on the plant picked last; what is picked and other herbs have none", () => {
  const { h, left, run } = garden(node("a", 1, "wheat"), node("b", 12, "wheat"), node("m", 6));
  const wands = (kind: HerbKind) => Array.from({ length: h.meshes[kind].count }, (_, i) => h.meshes[kind].geometry.getAttribute("aWand").getX(i));
  run(0.1);
  assert.deepEqual([wands("wheat"), wands("marigold")], [[1, 0, 0, 1, 0, 0], [0, 0, 0]]);
  left.set("a", 0);
  run(1 / 30);
  assert.deepEqual([h.picked.length > 0, wands("wheat").reduce((a, b) => a + b)], [true, 2]);
  const g = h.meshes.wheat.geometry, at = g.getAttribute("position"), on = g.getAttribute("aOnWand");
  let wand = 0, plant = 0;
  for (let i = 0; i < at.count; i++) if (on.getX(i)) wand = Math.max(wand, at.getY(i)); else plant = Math.max(plant, at.getY(i));
  assert.ok(wand > 2.3 && plant < 1.8, "the wand clears a field of 1.6 and the wheat stays wheat");
  assert.ok(h.meshes.wheat.boundingSphere!.containsPoint(new THREE.Vector3(1, wand, 0)), "it is not culled with its foot out of view");
});

test("herbs: cut wheat comes to hand as a sheaf, stalks drawn together, and the sprig on the wand is all that hangs when it is dead", () => {
  const { h, left, run } = garden(node("a", 1, "wheat"));
  run(0.1);
  left.set("a", 2);
  run(1 / 30);
  assert.equal(h.picked.length, 1);
  run(0.5);
  assert.equal(h.picked.length, 1, "slow enough to see");
  h.meshes.wheat.getMatrixAt(h.meshes.wheat.count - 1, m);
  const e = m.elements, wide = Math.hypot(e[0], e[1], e[2]), tall = Math.hypot(e[4], e[5], e[6]);
  assert.ok(Math.abs(wide / tall - 0.45) < 0.01, `${wide / tall}`);
  run(0.4);
  assert.equal(h.picked.length, 0);
  const g = h.meshes.wheat.geometry, at = g.getAttribute("position"), on = g.getAttribute("aOnWand");
  const sprig = Array.from({ length: at.count }, (_, i) => i).filter((i) => on.getX(i) === 2);
  assert.equal(sprig.length, 12, "three leaves");
  assert.ok(sprig.every((i) => at.getY(i) > 2.1));
});
