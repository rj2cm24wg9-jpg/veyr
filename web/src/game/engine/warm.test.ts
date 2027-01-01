import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createWarmer, texturesOf } from "./warm.ts";

function fake(compile: () => Promise<unknown>) {
  let target: THREE.WebGLRenderTarget | null = null;
  const seen: { colour: string | null; textures: number } = { colour: null, textures: 0 };
  const renderer = {
    getRenderTarget: () => target,
    setRenderTarget: (t: THREE.WebGLRenderTarget | null) => (target = t),
    initTexture: () => seen.textures++,
    compileAsync: () => {
      seen.colour = target ? target.texture.colorSpace || "linear" : "canvas";
      return compile();
    },
  } as unknown as THREE.WebGLRenderer;
  return { renderer, seen, target: () => target };
}

test("programs are built for a target, as the world is drawn, and the canvas is given back at once", async () => {
  let done = () => {};
  const f = fake(() => new Promise<void>((r) => (done = r)));
  const warm = createWarmer(f.renderer, new THREE.Scene(), new THREE.Camera()).programs(new THREE.Group());
  assert.equal(f.seen.colour, "linear");
  assert.equal(f.target(), null, "a frame drawn meanwhile must not land in the small target");
  done();
  await warm;
});

test("a driver that never answers or throws does not hold the game up", async () => {
  const slow = fake(() => new Promise(() => {}));
  await createWarmer(slow.renderer, new THREE.Scene(), new THREE.Camera()).programs(new THREE.Group(), 20);
  const warn = console.warn;
  console.warn = () => {};
  const bad = fake(() => { throw new Error("no"); });
  await createWarmer(bad.renderer, new THREE.Scene(), new THREE.Camera()).programs(new THREE.Group(), 20);
  console.warn = warn;
  assert.equal(bad.target(), null);
});

test("each picture is sent once, and one that has not arrived is left for later", async () => {
  const has = new THREE.DataTexture(new Uint8Array(4), 1, 1), none = new THREE.Texture();
  has.needsUpdate = true;
  const root = new THREE.Group();
  for (const map of [has, has, none]) root.add(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ map })));
  assert.equal(texturesOf(root).size, 2);
  const f = fake(async () => {});
  await createWarmer(f.renderer, new THREE.Scene(), new THREE.Camera()).all(root);
  assert.equal(f.seen.textures, 1);
});
