import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { dyeArcher, dyeHero } from "./hero-dye.ts";
import { HEROES, PICKABLE } from "../heroes.ts";
import { HAIRS, SKINS, heroLook, lookToHuman } from "../look.ts";

const NAMES = ["hair", "skin_head", "skin_body", "cloak", "leather"];
const mats = NAMES.map((name) => Object.assign(new THREE.MeshStandardMaterial(), { name }));
const body = () => new THREE.Group().add(...mats.map((m) => new THREE.Mesh(new THREE.BufferGeometry(), m)));
const worn = (g: THREE.Object3D) => g.children.map((c) => (c as THREE.Mesh).material as THREE.MeshStandardMaterial);

test("a hero in their own colours keeps the painted materials", () => {
  const g = body();
  dyeHero(g, lookToHuman(heroLook(0)));
  assert.deepEqual(worn(g), mats);
});

test("each colour option changes its own part of a modelled hero and nothing else", () => {
  const l = heroLook(0);
  for (const [pick, parts] of [
    [{ skin: (l.skin + 1) % SKINS.length }, ["skin_head", "skin_body"]],
    [{ hairColor: (l.hairColor + 1) % HAIRS.length }, ["hair"]],
    [{ coat: 3 }, ["cloak"]],
  ] as const) {
    const g = body();
    dyeHero(g, lookToHuman({ ...l, ...pick }));
    const changed = worn(g).filter((m, i) => m !== mats[i]).map((m) => m.name);
    assert.deepEqual(changed.sort(), [...parts].sort());
    // a second player in the same colours shares the material; the source is never recoloured
    const again = body();
    dyeHero(again, lookToHuman({ ...l, ...pick }));
    assert.deepEqual(worn(again), worn(g));
    for (const m of mats) assert.equal(m.color.getHex(), 0xffffff);
  }
});

test("the picker offers only heroes with a finished body, and the player's own Unmarked", () => {
  assert.equal(PICKABLE[0], 0);
  assert.equal(PICKABLE[PICKABLE.length - 1], -1);
  for (const i of PICKABLE) if (i >= 0) assert.ok(HEROES[i].models, HEROES[i].id);
});

const cloth = Object.assign(new THREE.MeshPhysicalMaterial(), { name: "Material_1" });
const archer = () => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(9), 3));
  // one vertex on the head, one on the hips, one half and half
  g.setAttribute("skinIndex", new THREE.BufferAttribute(new Uint16Array([1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0]), 4));
  g.setAttribute("skinWeight", new THREE.BufferAttribute(new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 0.5, 0.5, 0, 0]), 4));
  const mesh = new THREE.SkinnedMesh(g, cloth);
  const bones = ["mixamorigHips", "mixamorigHead"].map((name) => Object.assign(new THREE.Bone(), { name }));
  mesh.add(...bones);
  mesh.bind(new THREE.Skeleton(bones));
  return mesh;
};

test("the Unmarked keeps the painted body on the first coat and default skin, so existing characters do not change", () => {
  const m = archer();
  dyeArcher(m, lookToHuman(heroLook(-1)));
  assert.equal(m.material, cloth);
});

test("a coat or skin choice reaches the Unmarked's body, in both its lit and its self-lit colour", () => {
  for (const pick of [{ coat: 2 }, { skin: 4 }]) {
    const m = archer(), again = archer();
    const look = lookToHuman({ ...heroLook(-1), ...pick });
    dyeArcher(m, look);
    dyeArcher(again, look);
    assert.notEqual(m.material, cloth);
    assert.equal(again.material, m.material, "shared by everyone who picks it");
    assert.deepEqual([...m.geometry.getAttribute("headW").array], [1, 0, 0.5]);
    const shader = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
    (m.material as THREE.Material).onBeforeCompile(shader as never, null as never);
    assert.match(shader.fragmentShader, /diffuseColor\.rgb = archerDye/);
    assert.match(shader.fragmentShader, /totalEmissiveRadiance = archerDye/);
    assert.match(shader.vertexShader, /vHeadW = headW/);
  }
});
