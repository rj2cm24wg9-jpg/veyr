import { test } from "node:test";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
test("stance", async () => {
  for (const f of ["forger","mouser","miner","lumber","outrider"]) {
    const buf = readFileSync(`/tmp/npc02/${f}.glb`);
    const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder); l.register(() => ({ name: "KHR_texture_basisu", loadTexture: async () => new THREE.DataTexture(new Uint8Array([255,255,255,255]),1,1) } as any));
    const g: any = await l.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, "");
    const sc = g.scene; sc.updateMatrixWorld(true);
    const box = new THREE.Box3(); sc.traverse((o: any) => { if (o.isSkinnedMesh) { o.skeleton.update(); o.computeBoundingBox(); box.union(o.boundingBox.clone().applyMatrix4(o.matrixWorld)); } });
    const H = box.max.y - box.min.y;
    const mixer = new THREE.AnimationMixer(sc);
    const out = [`${f}: H=${H.toFixed(3)}`];
    for (const name of ["Walking","Running"]) {
      const c = g.animations.find((a: any) => a.name === name);
      mixer.stopAllAction(); mixer.clipAction(c).reset().play();
      const feet = ["mixamorigLeftFoot","mixamorigRightFoot"].map((n) => sc.getObjectByName(n));
      const N = 240, dt = c.duration / N, P: THREE.Vector3[][] = [[], []];
      for (let i = 0; i <= N; i++) { mixer.setTime(i * dt); sc.updateMatrixWorld(true); feet.forEach((o: any, k) => P[k].push(o.getWorldPosition(new THREE.Vector3()))); }
      const vs: number[] = [];
      for (let k = 0; k < 2; k++) { const ymin = Math.min(...P[k].map((p) => p.y)); for (let i = 0; i < N; i++) { const lowest = P[k][i].y <= Math.min(P[0][i].y, P[1][i].y) + 1e-9; if (lowest && P[k][i].y < ymin + 0.03 * H) vs.push(-(P[k][i + 1].z - P[k][i].z) / dt); } }
      vs.sort((a, b) => a - b); const med = vs[vs.length >> 1];
      out.push(`  ${name}: stance v=${(med / H).toFixed(3)} H/s (n=${vs.length}, p25=${(vs[vs.length >> 2] / H).toFixed(3)} p75=${(vs[(3 * vs.length) >> 2] / H).toFixed(3)})`);
    }
    console.log(out.join("\n"));
  }
});
