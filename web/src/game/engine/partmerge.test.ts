import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { ModelActor } from "./models.ts";
import { cullOutOfView, mergeSkinnedParts, paintVertices } from "./partmerge.ts";

function geometry(offset: number, quantized = false) {
  const position = [
    -0.3 + offset, 0, 0,
    0.3 + offset, 0, 0,
    offset, 0.7, 0,
  ];
  const normal = [0, 0, 1, 0, 0, 1, 0, 0, 1];
  const g = new THREE.BufferGeometry();
  if (quantized) {
    g.setAttribute("position", new THREE.Int16BufferAttribute(Int16Array.from(position.map((x) => Math.round(x * 32767))), 3, true));
    g.setAttribute("normal", new THREE.Int16BufferAttribute(Int16Array.from(normal.map((x) => Math.round(x * 32767))), 3, true));
  } else {
    g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  }
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
  g.setAttribute("skinIndex", new THREE.Uint8BufferAttribute([
    1, 0, 0, 0,
    1, 0, 0, 0,
    1, 0, 0, 0,
  ], 4));
  g.setAttribute("skinWeight", new THREE.Uint8BufferAttribute([
    255, 0, 0, 0,
    255, 0, 0, 0,
    255, 0, 0, 0,
  ], 4, true));
  return g;
}

function fixture() {
  const scene = new THREE.Group();
  const rootBone = new THREE.Bone();
  rootBone.name = "root_bone";
  rootBone.rotation.set(0.1, -0.15, 0.2);
  const jointA = new THREE.Bone();
  jointA.name = "joint_a";
  jointA.position.set(0, 0.8, 0);
  jointA.rotation.set(-0.25, 0.1, 0.05);
  const jointB = new THREE.Bone();
  jointB.name = "joint_b";
  jointB.position.set(0.2, 0.6, 0);
  jointB.rotation.set(0.15, -0.2, 0.1);
  rootBone.add(jointA);
  jointA.add(jointB);
  scene.add(rootBone);
  scene.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton([rootBone, jointA, jointB]);
  skeleton.calculateInverses();

  const materialA = new THREE.MeshStandardMaterial({ color: 0xffffff });
  const materialB = new THREE.MeshStandardMaterial({ color: 0x999999 });
  const parts: THREE.SkinnedMesh[] = [];
  const add = (name: string, mat: THREE.Material, offset: number, hidden = false, quantized = false) => {
    const mesh = new THREE.SkinnedMesh(geometry(offset, quantized), mat);
    mesh.name = name;
    mesh.visible = !hidden;
    mesh.bind(skeleton, new THREE.Matrix4());
    scene.add(mesh);
    parts.push(mesh);
  };
  add("visible_a0", materialA, 0);
  add("visible_a1", materialA, 0.15);
  add("visible_a2", materialA, -0.18, false, true);
  add("hidden_a", materialA, 0.35, true);
  add("visible_b", materialB, -0.35);

  const actor = new ModelActor({ scene, clips: new Map() }, 1);
  const actorParts = parts.map((part) => actor.root.getObjectByName(part.name) as THREE.SkinnedMesh);
  const positions = [
    new THREE.Vector3(0.15, 0.05, -0.1),
    new THREE.Vector3(-0.2, 0.1, 0.05),
    new THREE.Vector3(0.25, -0.05, 0.15),
    new THREE.Vector3(0.35, 0, 0),
    new THREE.Vector3(-0.35, 0, 0),
  ];
  const rotations = [
    new THREE.Euler(0.1, -0.2, 0.3),
    new THREE.Euler(-0.15, 0.25, -0.1),
    new THREE.Euler(0.2, 0.1, -0.25),
    new THREE.Euler(0, 0, 0),
    new THREE.Euler(0, 0, 0),
  ];
  actorParts.forEach((part, i) => {
    part.position.copy(positions[i]!);
    part.rotation.copy(rotations[i]!);
  });
  actor.root.updateMatrixWorld(true);
  actorParts.forEach((part) => {
    part.bindMatrix.copy(part.matrixWorld);
    part.bindMatrixInverse.copy(part.bindMatrix).invert();
  });
  return { actor, parts: actorParts };
}

function worldVertices(mesh: THREE.SkinnedMesh): THREE.Vector3[] {
  const positions = mesh.geometry.getAttribute("position");
  const vertices: THREE.Vector3[] = [];
  for (let i = 0; i < positions.count; i++) {
    const vertex = mesh.getVertexPosition(i, new THREE.Vector3());
    vertices.push(mesh.localToWorld(vertex));
  }
  return vertices;
}

test("mergeSkinnedParts preserves posed world vertices and actor-owned geometry", () => {
  const { actor, parts } = fixture();
  const mergeParts = parts.slice(0, 3);
  const hidden = parts[3]!;
  const material = mergeParts[0]!.material;
  const skeleton = mergeParts[0]!.skeleton;
  const templateGeometries = mergeParts.map((part) => part.geometry);
  const templateDisposals = templateGeometries.map(() => 0);
  templateGeometries.forEach((g, i) => g.addEventListener("dispose", () => templateDisposals[i]++));

  const joint = actor.root.getObjectByName("joint_a") as THREE.Bone;
  joint.rotation.x += 0.4;
  actor.root.updateMatrixWorld(true);
  for (const part of mergeParts) part.skeleton.update();
  const expected = mergeParts.flatMap(worldVertices);

  assert.equal(mergeSkinnedParts(actor), 2);
  actor.root.updateMatrixWorld(true);
  const merged = actor.root.getObjectByName("merged_parts") as THREE.SkinnedMesh;
  assert.ok(merged?.isSkinnedMesh);
  const visible = new Set<THREE.SkinnedMesh>();
  actor.root.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (mesh.isSkinnedMesh && mesh.visible) visible.add(mesh);
  });
  assert.equal(visible.size, 2);
  assert.equal(hidden.parent, actor.root);
  assert.equal(hidden.visible, false);
  assert.equal(merged.skeleton, skeleton);
  assert.equal(merged.material, material);
  assert.equal(merged.geometry.getAttribute("position").count, mergeParts.reduce((n, part) => n + part.geometry.getAttribute("position").count, 0));

  merged.skeleton.update();
  const actual = worldVertices(merged);
  assert.equal(actual.length, expected.length);
  actual.forEach((vertex, i) => assert.ok(vertex.distanceTo(expected[i]!) < 1e-4, `vertex ${i}: ${vertex.toArray()} != ${expected[i]!.toArray()}`));
  assert.equal(mergeSkinnedParts(actor), 0);

  let mergedDisposed = 0;
  merged.geometry.addEventListener("dispose", () => mergedDisposed++);
  actor.dispose();
  assert.equal(mergedDisposed, 1);
  assert.deepEqual(templateDisposals, [0, 0, 0]);
});

test("mergeSkinnedParts leaves material arrays and morph targets untouched", () => {
  const { actor, parts } = fixture();
  for (const part of parts) part.visible = false;
  const skeleton = parts[0]!.skeleton;
  const materialA = parts[0]!.material as THREE.Material;
  const materials = [new THREE.MeshStandardMaterial(), new THREE.MeshStandardMaterial()];
  const root = actor.root;
  const arrayParts = [0, 1].map((i) => {
    const mesh = new THREE.SkinnedMesh(geometry(i * 0.2), materials);
    mesh.name = `array_${i}`;
    mesh.bind(skeleton, new THREE.Matrix4());
    root.add(mesh);
    return mesh;
  });
  const morphParts = [0, 1].map((i) => {
    const g = geometry(i * -0.2);
    g.morphAttributes.position = [new THREE.Float32BufferAttribute([
      -0.3, 0.1, 0,
      0.3, 0.1, 0,
      0, 0.8, 0,
    ], 3)];
    const mesh = new THREE.SkinnedMesh(g, materialA);
    mesh.name = `morph_${i}`;
    mesh.bind(skeleton, new THREE.Matrix4());
    root.add(mesh);
    return mesh;
  });
  const originalGeometries = [...arrayParts, ...morphParts].map((part) => part.geometry);
  const originalParents = [...arrayParts, ...morphParts].map((part) => part.parent);

  assert.equal(mergeSkinnedParts(actor), 0);
  [...arrayParts, ...morphParts].forEach((part, i) => {
    assert.equal(part.parent, originalParents[i]);
    assert.equal(part.geometry, originalGeometries[i]);
  });
  actor.dispose();
  for (const material of materials) material.dispose();
});

test("adventurer dressing merges skinned parts only when lowTier() is enabled", () => {
  const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
  for (const path of ["./models.ts", "./npcdress.ts", "../play/mobs.ts"]) {
    const source = read(path);
    assert.ok(source.includes("mergeSkinnedParts("), `${path} calls mergeSkinnedParts`);
    assert.ok(source.includes("lowTier()"), `${path} gates merging on lowTier()`);
  }
});

test("a townsperson out of view is skipped, and one even partly in view never is", () => {
  const { actor, parts } = fixture();
  actor.root.scale.set(0.9, 1.1, 0.8);
  mergeSkinnedParts(actor);
  cullOutOfView(actor);
  const place = new THREE.Group();
  place.add(actor.root);
  const camera = new THREE.PerspectiveCamera(50, 390 / 844, 0.1, 200);
  camera.position.set(0, 2, 0);
  camera.updateMatrixWorld(true);
  const view = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const joint = actor.root.getObjectByName("joint_a") as THREE.Bone;
  let skipped = 0, drawn = 0;
  for (let i = 0; i < 360; i++) {
    const a = (i / 360) * Math.PI * 2;
    place.position.set(Math.sin(a) * 9, 0, -Math.cos(a) * 9);
    place.rotation.y = i;
    joint.rotation.set(Math.sin(i) * 1.5, 0, Math.cos(i) * 1.5);
    place.updateMatrixWorld(true);
    actor.root.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      const draws = !mesh.frustumCulled || view.intersectsObject(mesh);
      if (worldVertices(mesh).some((v) => view.containsPoint(v))) assert.ok(draws, `${mesh.name} in view at ${i} degrees`);
      if (draws) drawn++;
      else skipped++;
    });
  }
  assert.ok(drawn > 0 && skipped > drawn * 2, `${drawn} drawn, ${skipped} skipped`);
  assert.ok(parts.length > 0);
});

test("a body painted in several colours becomes one draw with every colour kept, at rest and when struck", () => {
  const { actor, parts } = fixture();
  const shown = parts.filter((p) => p.visible);
  const templates = shown.map((p) => p.geometry);
  shown.forEach((p, i) => ((p.material as THREE.MeshStandardMaterial).color.setRGB(0.1 + i * 0.05, 0.3, 0.6 - i * 0.1)));
  /** every colour the body shows, one per corner, in a fixed order */
  const seen = () => {
    const out: string[] = [];
    actor.root.updateMatrixWorld(true);
    actor.root.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh || !mesh.visible) return;
      const mat = mesh.material as THREE.MeshStandardMaterial, paint = mat.vertexColors ? mesh.geometry.getAttribute("color") : null;
      worldVertices(mesh).forEach((v, i) => {
        const c = mat.color.clone();
        if (paint) c.multiply(new THREE.Color(paint.getX(i), paint.getY(i), paint.getZ(i)));
        out.push([...v.toArray(), ...c.toArray()].map((n) => (Math.abs(n) < 5e-4 ? 0 : n).toFixed(3)).join());
      });
    });
    return out.sort();
  };
  const draws = () => { let n = 0; actor.root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh && o.visible) n++; }); return n; };
  const rest = seen();
  actor.flash(0.6, 0xffc890, 2);
  const struck = seen();
  actor.flash(0);
  paintVertices(actor);
  mergeSkinnedParts(actor);
  assert.equal(draws(), 1);
  assert.deepEqual(seen(), rest);
  actor.flash(0.6, 0xffc890, 2);
  assert.deepEqual(seen(), struck);
  assert.ok(templates.every((g) => !g.getAttribute("color")), "the shared template is untouched");
});
