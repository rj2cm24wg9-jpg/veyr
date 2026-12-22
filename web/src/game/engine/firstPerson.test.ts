import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { FirstPerson } from "./firstPerson.ts";
import { lookToHuman } from "../look.ts";

const look = lookToHuman({ body: 1, skin: 2, hair: 0, hairColor: 0, coat: 1, beard: 0 }, { hands: "iron" });
const motion = { action: "light1" as const, at: .4, dur: 1, hitAt: .4, phase: .8,
  blocking: false, blockT: 0, holding: false, holdT: 0, sprint: false };
const world = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
const sun = new THREE.DirectionalLight(), sky = new THREE.HemisphereLight();

test("eye equipment borrows the fitted model, leaves sockets intact and follows late swaps", () => {
  const hands = new FirstPerson(look), grip = new THREE.Group(), source = new THREE.Group();
  const sword = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  sword.name = "sword";
  source.add(sword);
  grip.add(source);
  let disposed = false;
  sword.geometry.addEventListener("dispose", () => disposed = true);
  let overlay!: THREE.Scene, clears = 0;
  const draw = {
    autoClear: true, clearDepth() { clears++; },
    render(scene: THREE.Scene) {
      assert.equal(this.autoClear, false);
      overlay = scene;
      scene.updateMatrixWorld();
      scene.traverse(child => assert.ok(child.matrixWorld.elements.every(Number.isFinite)));
    },
  };
  const render = () => hands.draw(draw as unknown as THREE.WebGLRenderer, world, camera, sun, sky);
  for (const family of ["sword","axe","pick","dagger","staff","bow","fists"] as const) {
    hands.equip(family === "fists" ? null : source, null, family === "bow");
    hands.pose(motion, family, .05, 0, .46, .2, false, family === "pick");
    render();
    assert.equal(source.parent, grip);
    assert.equal(sword.parent, source);
    assert.equal(draw.autoClear, true);
    const visible = overlay.getObjectByName("sword") as THREE.Mesh | undefined;
    if (family === "fists") assert.equal(visible, undefined);
    else {
      assert.notEqual(visible, sword);
      assert.equal(visible?.geometry, sword.geometry);
    }
  }
  hands.equip(source, null, false);
  const swapped = sword.clone();
  swapped.name = "late";
  source.clear().add(swapped);
  hands.equip(source, null, false);
  render();
  assert.equal(clears, 8);
  assert.ok(overlay.getObjectByName("late"));
  assert.equal(overlay.getObjectByName("sword"), undefined);
  hands.dispose();
  assert.equal(disposed, false);
  sword.geometry.dispose();
  sword.material.dispose();
});

test("switching hands or rendering a failed pass cannot leave autoClear disabled", () => {
  const hands = new FirstPerson(look);
  const draw = { autoClear: true, clearDepth() {}, render() { throw Error("test"); } };
  assert.throws(() => hands.draw(draw as unknown as THREE.WebGLRenderer, world, camera, sun, sky), /test/);
  assert.equal(draw.autoClear,true);
  hands.dispose();
});

test("a resting blade clears the reticle in portrait and restores its landscape framing", () => {
  const hands = new FirstPerson(look);
  const model = new THREE.Group();
  model.name = "blade";
  hands.equip(model, null, false);
  const check = (aspect: number) => {
    hands.pose({ ...motion, action: "none" }, "sword", 1, 0, aspect, 0, true, false);
    let result = 0;
    const draw = { autoClear: true, clearDepth() {}, render(scene: THREE.Scene, lens: THREE.Camera) {
      scene.updateMatrixWorld();
      lens.updateMatrixWorld();
      // Project the blade's axis at the screen's horizontal midline.
      const held = scene.getObjectByName("blade")!;
      const base = held.localToWorld(new THREE.Vector3()).project(lens);
      const tip = held.localToWorld(new THREE.Vector3(0, 1, 0)).project(lens);
      assert.ok(base.y < 0 && tip.y > 0);
      result = base.lerp(tip, -base.y / (tip.y - base.y)).x;
    }};
    hands.draw(draw as unknown as THREE.WebGLRenderer, world, camera, sun, sky);
    return result;
  };
  const wide = check(16/9);
  assert.ok(check(390/844) > .25);
  assert.equal(check(16/9), wide);
  hands.dispose();
});
