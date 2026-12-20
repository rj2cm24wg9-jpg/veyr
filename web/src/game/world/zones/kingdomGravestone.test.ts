import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as THREE from "three";
import { BROKEN_GRAVESTONE, placeBrokenGravestone } from "./kingdomGravestone.ts";

test("the Harrenvale marker ships as a registered CC0 GLB", () => {
  const file = readFileSync(new URL(`../../../../public${BROKEN_GRAVESTONE.url}`, import.meta.url));
  assert.equal(file.toString("ascii", 0, 4), "glTF");
  assert.equal(file.readUInt32LE(8), file.length);
  const register = readFileSync(new URL("../../../../../Docs/art/ASSET_REGISTER.csv", import.meta.url), "utf8");
  const rows = register.split("\n").filter((line) => line.startsWith(`${BROKEN_GRAVESTONE.url.slice(1)},`));
  assert.equal(rows.length, 1);
  assert.match(rows[0], /,CC0-1\.0,Kenney,/);
});

test("the marker stands at the first churchyard plot with zone-owned resources and no shadow draw", () => {
  const root = new THREE.Group();
  const source = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  source.add(mesh);
  mesh.castShadow = true;
  const heightAt = (x: number, z: number) => {
    assert.deepEqual([x, z], [3005.2, -27]);
    return 6;
  };

  assert.equal(placeBrokenGravestone(root, source, 3000, heightAt, 1.5), true);
  const [placed] = root.children;
  assert.deepEqual(placed.position.toArray(), [3005.2, 6, -27]);
  assert.equal(placed.rotation.y, 1.5);
  const [placedMesh] = placed.children as THREE.Mesh[];
  assert.equal(placedMesh.castShadow, false);
  assert.notEqual(placedMesh.geometry, mesh.geometry);
  assert.notEqual(placedMesh.material, mesh.material);
  assert.equal(mesh.castShadow, true);
});

test("missing or empty model leaves the plot available for its existing fallback", () => {
  const root = new THREE.Group();
  for (const source of [undefined, new THREE.Group()]) {
    assert.equal(placeBrokenGravestone(root, source, 3000, () => assert.fail("no asset to place"), 0), false);
  }
  assert.equal(root.children.length, 0);
});
