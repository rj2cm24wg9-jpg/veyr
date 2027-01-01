// When the fire's own passes may be left out. node --experimental-strip-types --test src/game/vendor/patch-fire/index.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { FIRE_TYPES, FireLayer } from "./index.js";

const layer = () => new FireLayer({} as THREE.WebGLRenderer, { samples: 0, bloom: 0 });
function eye(x: number, z: number, atX: number, atZ: number) {
  const c = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 500);
  c.position.set(x, 1.6, z);
  c.lookAt(atX, 1.6, atZ);
  return c;
}

test("a fire is in view when looked at, and not when it is behind or put out", () => {
  const l = layer(), look = eye(0, 10, 0, 0), away = eye(0, 10, 0, 20);
  assert.equal(l.inView(look), false, "no fire at all");
  const fire = l.add({ type: "campfire", lights: false });
  assert.equal(l.inView(look), true);
  assert.equal(l.inView(away), false);
  fire.visible = false;
  l.update(0.016);
  assert.equal(l.inView(look), false);
});

test("everything a fire marches through is inside its reach, in a gale, roaring and just stoked", () => {
  const corner = new THREE.Vector3(), box = new THREE.Box3();
  for (const type of Object.keys(FIRE_TYPES)) for (const wind of [0, 1.2]) {
    const l = layer(), fire = l.add({ type, position: [40, 3, -7], intensity: 1.6, wind, lights: false });
    fire.stoke(2);
    for (let i = 0; i < 40; i++) {
      l.update(0.05);
      const { reach, parts } = fire as unknown as { reach: THREE.Sphere; parts: { proxy: THREE.Mesh }[] };
      for (const { proxy } of parts) {
        if (!proxy.visible) continue;
        proxy.updateMatrixWorld();
        // the corners of the box round the cylinder are further out than the cylinder is
        proxy.geometry.computeBoundingBox();
        box.copy(proxy.geometry.boundingBox!);
        for (const x of [box.min.x, box.max.x]) for (const y of [0, 1]) assert.ok(reach.containsPoint(corner.set(x, y, 0).applyMatrix4(proxy.matrixWorld)), `${type}, wind ${wind}`);
      }
    }
  }
});

test("with no fire in view the scene goes to the screen without the fire's passes", () => {
  const targets: unknown[] = [];
  const renderer = {
    getDrawingBufferSize: (v: THREE.Vector2) => v.set(320, 180), getClearColor: (c: THREE.Color) => c, getClearAlpha: () => 1,
    setClearColor() {}, clear() {}, autoClear: true, setRenderTarget: (t: unknown) => targets.push(t), render() {},
  };
  const l = new FireLayer(renderer as unknown as THREE.WebGLRenderer, { samples: 0, bloom: 0 });
  const own = l as unknown as { rtScene: THREE.WebGLRenderTarget; rtComposite: THREE.WebGLRenderTarget; finalMaterial: THREE.ShaderMaterial };
  l.add({ type: "campfire", lights: false });
  l.render(new THREE.Scene(), eye(0, 10, 0, 20));
  assert.deepEqual(targets, [own.rtScene, null]);
  assert.equal(own.finalMaterial.uniforms.tHdr!.value, own.rtScene.texture);
  l.render(new THREE.Scene(), eye(0, 10, 0, 0));
  assert.ok(targets.includes(own.rtComposite));
  assert.equal(own.finalMaterial.uniforms.tHdr!.value, own.rtComposite.texture);
});
