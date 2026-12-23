import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { ShadowCache } from "./shadow-cache.ts";

// ---------------------------------------------------------------------------
// Helpers – minimal scene graph objects that satisfy ShadowCache's traversal
// ---------------------------------------------------------------------------

function makeSun(pos = new THREE.Vector3(10, 20, 10)): THREE.DirectionalLight {
  const sun = new THREE.DirectionalLight(0xffffff);
  sun.position.copy(pos);
  sun.castShadow = true;
  // Ensure shadow camera / matrices are initialised
  sun.shadow.camera.left = -50;
  sun.shadow.camera.right = 50;
  sun.shadow.camera.top = 50;
  sun.shadow.camera.bottom = -50;
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 200;
  sun.shadow.camera.updateProjectionMatrix();
  sun.target.position.set(0, 0, 0);
  sun.shadow.updateMatrices(sun);
  return sun;
}

function makeMesh(castShadow = true): THREE.Mesh {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshStandardMaterial();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = castShadow;
  mesh.updateMatrixWorld(true);
  return mesh;
}

function makeScene(...meshes: THREE.Object3D[]): THREE.Scene {
  const scene = new THREE.Scene();
  for (const m of meshes) scene.add(m);
  return scene;
}

function makeCamera(): THREE.Camera {
  const cam = new THREE.PerspectiveCamera(75, 1, 0.1, 1000);
  cam.layers.enableAll();
  return cam;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("ShadowCache", () => {
  let cache: ShadowCache;
  let sun: THREE.DirectionalLight;
  let camera: THREE.Camera;

  beforeEach(() => {
    cache = new ShadowCache();
    sun = makeSun();
    camera = makeCamera();
  });

  // -- Module exports -------------------------------------------------------

  describe("exports", () => {
    it("exports ShadowCache as a named export", () => {
      assert.equal(typeof ShadowCache, "function");
    });

    it("ShadowCache is constructable with no arguments", () => {
      const c = new ShadowCache();
      assert.ok(c instanceof ShadowCache);
    });

    it("instance has invalidate method", () => {
      assert.equal(typeof cache.invalidate, "function");
    });

    it("instance has needsUpdate method", () => {
      assert.equal(typeof cache.needsUpdate, "function");
    });

    it("invalidate returns undefined", () => {
      assert.equal(cache.invalidate(), undefined);
    });
  });

  // -- needsUpdate: first call always dirty ---------------------------------

  describe("needsUpdate – first call", () => {
    it("returns true on the very first call (empty scene)", () => {
      const scene = makeScene();
      // Even with no meshes the zone has never been set, so dirty
      assert.equal(cache.needsUpdate(scene, camera, sun, "zone-a"), true);
    });

    it("returns true on the very first call (scene with mesh)", () => {
      const scene = makeScene(makeMesh());
      assert.equal(cache.needsUpdate(scene, camera, sun, "zone-a"), true);
    });
  });

  // -- needsUpdate: stable scene => not dirty on second call ----------------

  describe("needsUpdate – stable scene", () => {
    it("returns false when nothing changed", () => {
      const mesh = makeMesh();
      const scene = makeScene(mesh);
      cache.needsUpdate(scene, camera, sun, "zone-a");
      assert.equal(cache.needsUpdate(scene, camera, sun, "zone-a"), false);
    });

    it("returns false across multiple consecutive stable calls", () => {
      const scene = makeScene(makeMesh());
      cache.needsUpdate(scene, camera, sun, "z");
      assert.equal(cache.needsUpdate(scene, camera, sun, "z"), false);
      assert.equal(cache.needsUpdate(scene, camera, sun, "z"), false);
    });
  });

  // -- needsUpdate: zone change triggers dirty ------------------------------

  describe("needsUpdate – zone change", () => {
    it("returns true when zone string changes", () => {
      const scene = makeScene(makeMesh());
      cache.needsUpdate(scene, camera, sun, "zone-a");
      assert.equal(cache.needsUpdate(scene, camera, sun, "zone-b"), true);
    });

    it("returns false again after zone stabilises", () => {
      const scene = makeScene(makeMesh());
      cache.needsUpdate(scene, camera, sun, "zone-a");
      cache.needsUpdate(scene, camera, sun, "zone-b");
      assert.equal(cache.needsUpdate(scene, camera, sun, "zone-b"), false);
    });
  });

  // -- needsUpdate: sun target movement triggers dirty ----------------------

  describe("needsUpdate – sun target movement", () => {
    it("returns true when sun target position changes", () => {
      const scene = makeScene(makeMesh());
      cache.needsUpdate(scene, camera, sun, "z");
      sun.target.position.set(5, 0, 5);
      sun.shadow.updateMatrices(sun);
      assert.equal(cache.needsUpdate(scene, camera, sun, "z"), true);
    });
  });

  // -- needsUpdate: sun direction change triggers dirty ---------------------

  describe("needsUpdate – sun direction change", () => {
    it("returns true when sun position (direction) changes significantly", () => {
      const scene = makeScene(makeMesh());
      cache.needsUpdate(scene, camera, sun, "z");
      sun.position.set(-20, 30, -20);
      sun.shadow.updateMatrices(sun);
      assert.equal(cache.needsUpdate(scene, camera, sun, "z"), true);
    });

    it("returns false when sun direction change is within epsilon", () => {
      const scene = makeScene(makeMesh());
      cache.needsUpdate(scene, camera, sun, "z");
      // Tiny nudge well within 0.0003 threshold
      sun.position.x += 0.000001;
      sun.shadow.updateMatrices(sun);
      assert.equal(cache.needsUpdate(scene, camera, sun, "z"), false);
    });
  });

  // -- needsUpdate: mesh transform change triggers dirty --------------------

  describe("needsUpdate – mesh transform change", () => {
    it("returns true when a mesh moves", () => {
      const mesh = makeMesh();
      const scene = makeScene(mesh);
      cache.needsUpdate(scene, camera, sun, "z");
      mesh.position.set(5, 5, 5);
      mesh.updateMatrixWorld(true);
      assert.equal(cache.needsUpdate(scene, camera, sun, "z"), true);
    });

    it("returns false after mesh stabilises at new position", () => {
      const mesh = makeMesh();
      const scene = makeScene(mesh);
      cache.needsUpdate(scene, camera, sun, "z");
      mesh.position.set(5, 5, 5);
      mesh.updateMatrixWorld(true);
      cache.needsUpdate(scene, camera, sun, "z");
      assert.equal(cache.needsUpdate(scene, camera, sun, "z"), false);
    });
  });

  // -- needsUpdate: material change triggers dirty --------------------------

  describe("needsUpdate – material change", () => {
    it("returns true when material version changes", () => {
      const mesh = makeMesh();
      const scene = makeScene(mesh);
      cache.needsUpdate(scene, camera, sun, "z");
      (mesh.material as THREE.MeshStandardMaterial).needsUpdate = true;
      assert.equal(cache.needsUpdate(scene, camera, sun, "z"), true);
    });

    it("returns true when material visibility changes", () => {
      const mesh = makeMesh();
      const scene = makeScene(mesh);
      cache.needsUpdate(scene, camera, sun, "z");
      (mesh.material as THREE.MeshStandardMaterial).visible = false;
      assert.equal(cache.needsUpdate(scene, camera, sun, "z"), true);
    });
  });

  // -- needsUpdate: adding / removing meshes triggers dirty -----------------

  describe("needsUpdate – scene membership change", () => {
    it("returns true when a new shadow-casting mesh is added", () => {
      const mesh1 = makeMesh();
      const scene = makeScene(mesh1);
      cache.needsUpdate(scene, camera, sun, "z");
      const mesh2 = makeMesh();
      scene.add(mesh2);
      assert.equal(cache.needsUpdate(scene, camera, sun, "z"), true);
    });

    it("returns true when a shadow-casting mesh is removed", () => {
      const mesh = makeMesh();
      const scene = makeScene(mesh);
      cache.needsUpdate(scene, camera, sun, "z");
      scene.remove(mesh);
      assert.equal(cache.needsUpdate(scene, camera, sun, "z"), true);
    });
  });

  // -- needsUpdate: non-shadow-casting meshes are ignored -------------------

  describe("needsUpdate – non-shadow-casting meshes ignored", () => {
    it("does not become dirty when a non-castShadow mesh moves", () => {
      const shadow = makeMesh(true);
      const noShadow = makeMesh(false);
      const scene = makeScene(shadow, noShadow);
      cache.needsUpdate(scene, camera, sun, "z");
      noShadow.position.set(99, 99, 99);
      noShadow.updateMatrixWorld(true);
      assert.equal(cache.needsUpdate(scene, camera, sun, "z"), false);
    });
  });

  // -- invalidate resets state ----------------------------------------------

  describe("invalidate", () => {
    it("causes needsUpdate to return true on next call after stable state", () => {
      const scene = makeScene(makeMesh());
      cache.needsUpdate(scene, camera, sun, "z");
      // Stable
      assert.equal(cache.needsUpdate(scene, camera, sun, "z"), false);
      cache.invalidate();
      assert.equal(cache.needsUpdate(scene, camera, sun, "z"), true);
    });

    it("can be called multiple times without error", () => {
      cache.invalidate();
      cache.invalidate();
      cache.invalidate();
      // Still triggers dirty on next needsUpdate
      const scene = makeScene();
      assert.equal(cache.needsUpdate(scene, camera, sun, "z"), true);
    });
  });

  // -- needsUpdate: geometry attribute version change -----------------------

  describe("needsUpdate – geometry attribute version", () => {
    it("returns true when position attribute version changes", () => {
      const mesh = makeMesh();
      const scene = makeScene(mesh);
      cache.needsUpdate(scene, camera, sun, "z");
      const pos = mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
      pos.needsUpdate = true; // increments version
      assert.equal(cache.needsUpdate(scene, camera, sun, "z"), true);
    });
  });

  // -- needsUpdate: InstancedMesh -------------------------------------------

  describe("needsUpdate – InstancedMesh", () => {
    it("returns true when instanced mesh count changes", () => {
      const geo = new THREE.BoxGeometry(1, 1, 1);
      const mat = new THREE.MeshStandardMaterial();
      const instanced = new THREE.InstancedMesh(geo, mat, 10);
      instanced.castShadow = true;
      instanced.count = 5;
      instanced.updateMatrixWorld(true);
      const scene = makeScene(instanced);
      cache.needsUpdate(scene, camera, sun, "z");
      instanced.count = 3;
      assert.equal(cache.needsUpdate(scene, camera, sun, "z"), true);
    });

    it("returns true when instanceMatrix version changes", () => {
      const geo = new THREE.BoxGeometry(1, 1, 1);
      const mat = new THREE.MeshStandardMaterial();
      const instanced = new THREE.InstancedMesh(geo, mat, 5);
      instanced.castShadow = true;
      instanced.updateMatrixWorld(true);
      const scene = makeScene(instanced);
      cache.needsUpdate(scene, camera, sun, "z");
      instanced.instanceMatrix.needsUpdate = true; // bumps version
      assert.equal(cache.needsUpdate(scene, camera, sun, "z"), true);
    });
  });

  // -- needsUpdate: customDepthMaterial always marks dirty ------------------

  describe("needsUpdate – customDepthMaterial", () => {
    it("returns true every call when mesh has customDepthMaterial", () => {
      const mesh = makeMesh();
      mesh.customDepthMaterial = new THREE.MeshDepthMaterial();
      const scene = makeScene(mesh);
      cache.needsUpdate(scene, camera, sun, "z");
      // Second call – nothing else changed but customDepthMaterial present
      assert.equal(cache.needsUpdate(scene, camera, sun, "z"), true);
    });
  });

  // -- needsUpdate: hidden meshes are skipped (traverseVisible) -------------

  describe("needsUpdate – visibility", () => {
    it("ignores meshes that are not visible", () => {
      const mesh = makeMesh();
      mesh.visible = false;
      const scene = makeScene(mesh);
      cache.needsUpdate(scene, camera, sun, "z");
      // Stable because the invisible mesh is never collected
      assert.equal(cache.needsUpdate(scene, camera, sun, "z"), false);
    });

    it("becomes dirty when a mesh becomes visible", () => {
      const mesh = makeMesh();
      mesh.visible = false;
      const scene = makeScene(mesh);
      cache.needsUpdate(scene, camera, sun, "z");
      mesh.visible = true;
      assert.equal(cache.needsUpdate(scene, camera, sun, "z"), true);
    });
  });

  // -- needsUpdate: empty scene stays clean after first call ----------------

  describe("needsUpdate – empty scene", () => {
    it("returns false on second call with empty scene", () => {
      const scene = makeScene();
      cache.needsUpdate(scene, camera, sun, "z");
      assert.equal(cache.needsUpdate(scene, camera, sun, "z"), false);
    });
  });

  // -- needsUpdate: morphTargetInfluences -----------------------------------

  describe("needsUpdate – morphTargetInfluences", () => {
    it("returns true when morphTargetInfluences change", () => {
      const mesh = makeMesh();
      mesh.morphTargetInfluences = [0, 0];
      mesh.updateMatrixWorld(true);
      const scene = makeScene(mesh);
      cache.needsUpdate(scene, camera, sun, "z");
      mesh.morphTargetInfluences[0] = 1;
      assert.equal(cache.needsUpdate(scene, camera, sun, "z"), true);
    });
  });
});
