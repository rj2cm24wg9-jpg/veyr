import assert from "node:assert/strict";
import { test } from "node:test";
import { DodecahedronGeometry, Group, IcosahedronGeometry, Matrix4, Mesh, MeshStandardMaterial, OrthographicCamera, Vector3, type BufferGeometry } from "three";
import { prep, tint } from "../engine/kit.ts";
import { NodeBatch } from "./node-batch.ts";

const mat = new MeshStandardMaterial({ vertexColors: true });
function place(geo: BufferGeometry, x: number, z: number) {
  const holder = new Group(), mesh = new Mesh<BufferGeometry>(prep(tint(geo, 0x808080)), mat);
  holder.position.set(x, 2, z);
  holder.add(mesh);
  return { holder, mesh };
}
const world = (b: NodeBatch, i: number) => {
  const m = new Matrix4();
  b.getMatrixAt(i, m);
  b.updateMatrixWorld();
  m.premultiply(b.matrixWorld);
  return { at: new Vector3().setFromMatrixPosition(m).toArray(), size: +new Vector3().setFromMatrixScale(m).x.toFixed(4) };
};
/** draws once into nothing, as the renderer would ask it to */
function draw(b: NodeBatch, half: number) {
  const cam = new OrthographicCamera(-half, half, half, -half, 0.1, 100);
  cam.position.set(0, 2, 50);
  cam.updateMatrixWorld();
  b.updateMatrixWorld();
  b.onBeforeRender(null as never, null as never, cam, b.geometry, b.material as never);
  return (b as unknown as { _multiDrawCount: number })._multiDrawCount;
}

test("different stones share one mesh, each where its holder stands", () => {
  const a = place(new DodecahedronGeometry(1, 0), 3, 4), c = place(new IcosahedronGeometry(0.5, 0), -20, 6);
  const triangles = (a.mesh.geometry.index!.count + c.mesh.geometry.index!.count) / 3;
  const b = new NodeBatch([a.mesh, c.mesh], mat);
  assert.deepEqual([world(b, 0), world(b, 1)], [{ at: [3, 2, 4], size: 1 }, { at: [-20, 2, 6], size: 1 }]);
  assert.equal([0, 1].reduce((n, i) => n + b.getGeometryRangeAt(b.getGeometryIdAt(i))!.count / 3, 0), triangles, "no triangle lost or added");
  assert.equal(a.holder.children.length + c.holder.children.length, 0, "and is not drawn a second time");
});

test("a stone shrinks as it is gathered and grows back, and the others stay", () => {
  const a = place(new DodecahedronGeometry(1, 0), 3, 4), c = place(new DodecahedronGeometry(1, 0), -2, 6);
  const b = new NodeBatch([a.mesh, c.mesh], mat);
  a.holder.scale.setScalar(0.35);
  draw(b, 30);
  assert.deepEqual([world(b, 0), world(b, 1).size], [{ at: [3, 2, 4], size: 0.35 }, 1]);
  a.holder.scale.setScalar(1);
  draw(b, 30);
  assert.equal(world(b, 0).size, 1);
});

test("letting it go frees its textures as well as its shape", () => {
  const b = new NodeBatch([place(new DodecahedronGeometry(1, 0), 0, 0).mesh, place(new DodecahedronGeometry(1, 0), 5, 0).mesh], mat);
  let freed = 0;
  const { _matricesTexture: m, _indirectTexture: i } = b as unknown as Record<string, { addEventListener: (k: string, f: () => void) => void }>;
  for (const t of [m, i]) t.addEventListener("dispose", () => freed++);
  b.dispose();
  assert.equal(freed, 2);
});

test("what is out of view is still left out", () => {
  const b = new NodeBatch([place(new DodecahedronGeometry(1, 0), 0, 0).mesh, place(new DodecahedronGeometry(1, 0), 60, 0).mesh], mat);
  assert.equal(draw(b, 10), 1);
  assert.equal(draw(b, 90), 2);
});
