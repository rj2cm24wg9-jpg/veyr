// The Keeper's body for the toll (make_keeper_toll.py takes it from here): the robed clerk the fight wears, standing as in
// one moment of his own walk, with his painted cloth sampled to each corner. Writes positions, colours and triangles as JSON.
//   node scripts/keeper-approach/pose_keeper.mjs <out.json> [seconds into the walk]
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

const root = new URL("../../", import.meta.url), glb = readFileSync(new URL("public/models/shared_npc_exorcist_silent.glb", root));
const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString()), bin = 20 + glb.readUInt32LE(12) + 8;
const view = json.bufferViews[json.images[0].bufferView], ktx = glb.subarray(bin + (view.byteOffset ?? 0), bin + (view.byteOffset ?? 0) + view.byteLength);

const require = createRequire(import.meta.url), basis = new URL("node_modules/three/examples/jsm/libs/basis/", root);
const mod = { exports: {} };
new Function("module", "exports", "require", "__dirname", "__filename", readFileSync(new URL("basis_transcoder.js", basis), "utf8"))(mod, mod.exports, require, basis.pathname, basis.pathname + "basis_transcoder.js");
const B = await mod.exports({ wasmBinary: readFileSync(new URL("basis_transcoder.wasm", basis)) });
B.initializeBasis();
const f = new B.KTX2File(new Uint8Array(ktx));
if (!f.isValid() || !f.startTranscoding()) throw new Error("the texture does not open");
const W = f.getWidth(), H = f.getHeight(), rgba = new Uint8Array(f.getImageTranscodedSizeInBytes(0, 0, 0, 13));
if (!f.transcodeImage(rgba, 0, 0, 0, 13, 0, -1, -1)) throw new Error("the texture does not decode");

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.setKTX2Loader({ load: (_u, ok) => ok(new THREE.DataTexture()), detectSupport() {} });
globalThis.self ??= globalThis;
const gltf = await new Promise((ok, no) => loader.parse(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), "", ok, no));
const mix = new THREE.AnimationMixer(gltf.scene);
mix.clipAction(gltf.animations.find((a) => a.name === "Walking")).play();
mix.setTime(Number(process.argv[3] ?? 0));
gltf.scene.updateMatrixWorld(true);
const pos = [], col = [], tri = [], v = new THREE.Vector3();
gltf.scene.traverse((m) => {
  if (!m.isSkinnedMesh) return;
  m.skeleton.update();
  const g = m.geometry, uv = g.getAttribute("uv"), n = pos.length / 3;
  for (let i = 0; i < uv.count; i++) {
    m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
    pos.push(v.x, v.y, v.z);
    const x = Math.min(W - 1, Math.max(0, Math.floor(uv.getX(i) * W))), y = Math.min(H - 1, Math.max(0, Math.floor(uv.getY(i) * H))), o = (y * W + x) * 4;
    for (let k = 0; k < 3; k++) col.push(((rgba[o + k] / 255) + 0.055) ** 2.4 / 1.055 ** 2.4);
  }
  tri.push(...Array.from(g.index.array, (i) => i + n));
});
const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
pos.forEach((q, i) => { lo[i % 3] = Math.min(lo[i % 3], q); hi[i % 3] = Math.max(hi[i % 3], q); });
writeFileSync(process.argv[2], JSON.stringify({ pos, col, tri }));
console.log("posed", pos.length / 3, "corners", tri.length / 3, "triangles", lo.map((q) => q.toFixed(2)), hi.map((q) => q.toFixed(2)), W + "x" + H);
