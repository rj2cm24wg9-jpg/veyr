import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { lightByTheWorld } from "./selflit.ts";

test("a model that glows with its own colour becomes something the world lights", () => {
  const paint = new THREE.Texture(), lamp = new THREE.Texture(); // two pictures
  paint.source = new THREE.Source({ width: 1, height: 1 });
  lamp.source = new THREE.Source({ width: 1, height: 1 });
  const fur = new THREE.MeshPhysicalMaterial({ map: paint, emissiveMap: paint.clone(), emissive: 0xffffff, metalness: 1, roughness: 1, specularColor: new THREE.Color(2, 2, 2) });
  const lantern = new THREE.MeshStandardMaterial({ map: paint, emissiveMap: lamp, emissive: 0xffaa55, metalness: 0.4 });
  const root = new THREE.Group();
  root.add(new THREE.Mesh(new THREE.BoxGeometry(), fur), new THREE.Mesh(new THREE.BoxGeometry(), [fur, lantern]));
  assert.equal(lightByTheWorld(root), 1);
  assert.equal(fur.metalness, 0);
  assert.equal(fur.emissiveMap, null);
  assert.equal(fur.emissive.getHex(), 0);
  assert.equal(fur.specularColor.r, 1);
  assert.ok(fur.roughness > 0.7 && fur.roughness < 1);
  assert.equal(lantern.emissiveMap, lamp, "a real lamp keeps its light");
  assert.equal(lantern.metalness, 0.4);
  assert.equal(lightByTheWorld(root), 0, "twice does nothing more");
});

test("both loaders do it", () => {
  for (const f of ["../engine/models.ts", "../play/gobkit.ts"]) assert.match(readFileSync(new URL(f, import.meta.url), "utf8"), /lightByTheWorld\(g\.scene\);/);
});
