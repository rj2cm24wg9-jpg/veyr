import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import * as THREE from "three";

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (specifier.startsWith(".") && !/\.[^/]+$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
      throw error;
    }
  },
});

const { BONES, GATE, GATE_S, MARK, NOTICE, POST, ROAM, STAKES, STAND, STANDARD, WATCH, along, lineNear, signed } = await import("./warband-line.ts");
const { burn, flare, WARBAND_KIT } = await import("./warband-approach.ts");
const { PATH_CAMP, PATH_MAIN } = await import("./layout.ts");
const { distToPolyline } = await import("../engine/noise.ts");
const { MOB_SPAWNS } = await import("../data/world.ts");
const { QUESTS } = await import("../data/quests.ts");
const { readGlb } = await import("../engine/glbInfo.ts");
const { Gathered } = await import("../engine/kit.ts");

const mobs = readFileSync(new URL("../play/mobs.ts", import.meta.url), "utf8");

test("the line is drawn from the foes as they are: their own notice ranges and their own roaming", () => {
  for (const [kind, r] of Object.entries(NOTICE)) {
    const at = mobs.indexOf(`\n  ${kind}: {`);
    assert.ok(at > 0, kind);
    assert.equal(Number(/aggro: ([\d.]+)/.exec(mobs.slice(at))![1]), r, `${kind}'s aggro in play/mobs.ts`);
  }
  assert.ok(mobs.includes(`rng() * (this.kind === "deer" ? 8 : ${ROAM})`), "how far an idle foe strays from its spawn");
  assert.equal(WATCH.length, 5);
  assert.deepEqual(WATCH.map((w) => w.kind).sort(), ["goblin", "goblin", "goblin", "redcap", "warlord"]);
});

test("everything safe is outside the line and everything Warband is on it or in it", () => {
  assert.ok(Math.abs(signed(GATE.x, GATE.z)) < 0.2, "the gate stands on the line");
  for (const p of STAKES) assert.ok(Math.abs(signed(p.x, p.z)) < 0.6, "so do the stakes");
  for (const p of lineNear(22)) assert.ok(Math.abs(signed(p.x, p.z)) < 0.05);
  assert.ok(signed(STAND.x, STAND.z) < -4, "Edda's stand is well outside");
  assert.ok(signed(MARK.x, MARK.z) < -8);
  for (const p of [...BONES, STANDARD]) assert.ok(signed(p.x, p.z) > 1);
  // walking in, danger begins at the gate and does not let up
  for (let s = 0; s < GATE_S - 0.2; s += 0.5) assert.ok(signed(along(s).x, along(s).z) < 0, `safe at ${s}`);
  for (let s = GATE_S + 0.2; s < GATE_S + 14; s += 0.5) assert.ok(signed(along(s).x, along(s).z) > 0, `unsafe at ${s}`);
  // no other foe's reach touches the stand
  for (const [id, kind, x, z, zone] of MOB_SPAWNS) if (zone === "over" && !["deer", "rabbit"].includes(kind)) assert.ok(Math.hypot(x - STAND.x, z - STAND.z) > 18, id);
});

test("nothing solid stands in the path, on a spawn, or on the quest's own ground", () => {
  const solid = [MARK, STAND, STANDARD, ...STAKES, ...[-1, 1].map((u) => ({ x: GATE.x + Math.cos(GATE.yaw) * u * POST, z: GATE.z - Math.sin(GATE.yaw) * u * POST }))];
  for (const p of solid) {
    assert.ok(distToPolyline(p.x, p.z, PATH_CAMP) > 2.9, "clear of the camp path");
    assert.ok(distToPolyline(p.x, p.z, PATH_MAIN) > 3.6, "clear of the main path");
    for (const w of WATCH) assert.ok(Math.hypot(p.x - w.x, p.z - w.z) > 2.5, "clear of where they wake");
  }
  const reach = QUESTS.find((q) => q.id === "q_stilt_camp")!.steps[0];
  assert.ok(Math.hypot(GATE.x - reach.x!, GATE.z - reach.z!) > reach.r!, "the gate is met before the quest says you have arrived");
  for (let i = 0; i < STAKES.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(STAKES[i].x - STAKES[j].x, STAKES[i].z - STAKES[j].z) > 1.9, "room to run between stakes");
});

test("burning takes only what grows inside, and keeps the scatter's own thinning", () => {
  const world = new THREE.Group();
  const tuft = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), undefined, 8), tree = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 9, 1), undefined, 8);
  for (const m of [tuft, tree]) {
    m.userData.cat = "foliage";
    for (let i = 0; i < 8; i++) m.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i, 0, 0));
    world.add(m);
  }
  burn(world, (x) => x < 4);
  assert.equal(tree.count, 8);
  assert.equal(tuft.count, 4);
  const at = new THREE.Matrix4();
  assert.deepEqual([0, 1, 2, 3].map((i) => (tuft.getMatrixAt(i, at), at.elements[12])), [4, 5, 6, 7]);
  tuft.count = 2; // a quarter, set by Scatter.cull
  assert.equal(tuft.count, 1);
  tuft.count = 8;
  assert.equal(tuft.count, 4);
});

test("ferns gathered round the viewer on Low stay burnt as they are gathered again", () => {
  const plants = Array.from({ length: 8 }, (_, i) => new THREE.Matrix4().makeTranslation(i, 0, 0));
  const g = new Gathered({ geo: new THREE.PlaneGeometry(1, 1), mat: new THREE.MeshBasicMaterial() }, plants), world = new THREE.Group().add(g.mesh);
  g.mesh.userData.cat = "foliage";
  const at = new THREE.Matrix4(), stand = () => Array.from({ length: g.mesh.count }, (_, i) => (g.mesh.getMatrixAt(i, at), at.elements[12]));
  g.cull(0, 0, 100);
  burn(world, (x) => x < 4);
  assert.deepEqual(stand(), [4, 5, 6, 7]);
  for (const x of [3, 9]) { g.cull(x, 0, 100); assert.deepEqual(stand(), [4, 5, 6, 7], "after walking on"); }
});

test("the gate's fires are low from the fork and full at the gate", () => {
  assert.ok(flare(GATE_S) < 0.1);
  assert.equal(flare(6), 1);
});

test("the kit ships with every part the scene asks for, inside the hero-prop budget", () => {
  const path = new URL("../../../public" + WARBAND_KIT, import.meta.url);
  assert.ok(existsSync(path));
  const raw = readFileSync(path), json = JSON.parse(raw.subarray(20, 20 + raw.readUInt32LE(12)).toString());
  assert.deepEqual(json.nodes.map((n: { name: string }) => n.name).sort(), ["bones", "gate", "gate_cloth", "mark", "mark_cloth", "stakes", "stand", "standard", "standard_cloth"]);
  assert.ok(readGlb(path.pathname).tris <= 3000);
});
