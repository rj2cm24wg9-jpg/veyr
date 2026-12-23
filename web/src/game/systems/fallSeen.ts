import * as THREE from "three";
import { tagOf } from "../engine/tag.ts";
import type { Boss } from "../play/bossapi.ts";

/** Where a boss's body lies, for the view that turns to it, and what a screen really shows of it, for the checks. */

let probeDepth: THREE.MeshDepthMaterial | null = null;
/** The middle of a boss's body as it lies (its bones; a boss without any is where it stands), at most 2 from its feet. */
export function bodyMiddle(b: Boss) {
  let x = 0, z = 0, n = 0;
  const p = new THREE.Vector3();
  (b as { rig?: { group?: THREE.Object3D } }).rig?.group?.traverseVisible((o) => {
    if (!(o as THREE.Bone).isBone) return;
    p.setFromMatrixPosition(o.matrixWorld);
    x += p.x, z += p.z, n++;
  });
  if (!n) return { x: b.x, z: b.z };
  const dx = x / n - b.x, dz = z / n - b.z;
  const k = Math.min(1, 2 / Math.max(1e-6, Math.hypot(dx, dz)));
  return { x: b.x + dx * k, z: b.z + dz * k };
}

/** The middle of a boss's head, and half its size: the points of its skin that hang on the head bone (which itself is at the neck). */
export function headOf(b: Boss) {
  const box = new THREE.Box3(), p = new THREE.Vector3();
  (b as { rig?: { group?: THREE.Object3D } }).rig?.group?.traverseVisible((o) => {
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh) {
      const bone = m.skeleton.bones.findIndex((x) => /head$/i.test(x.name));
      const { skinIndex: ix, skinWeight: w, position } = m.geometry.attributes;
      if (bone < 0 || !ix || !w) return;
      for (let i = 0; i < position.count; i += Math.max(1, Math.floor(position.count / 1500)))
        for (let c = 0; c < 4; c++) if (ix.getComponent(i, c) === bone && w.getComponent(i, c) > 0.6) box.expandByPoint(m.getVertexPosition(i, p).applyMatrix4(m.matrixWorld));
    } else if (m.isMesh) {
      // a body built of parts: what is hung on the head joint
      for (let q: THREE.Object3D | null = m.parent; q; q = q.parent) if (/head$/i.test(q.name)) return void box.expandByObject(m);
    }
  });
  return box.isEmpty() ? null : { at: box.getCenter(new THREE.Vector3()), r: box.getSize(p).length() / 2 / Math.sqrt(3) };
}

type Eye = { camera: THREE.PerspectiveCamera; scene: THREE.Scene; renderer: THREE.WebGLRenderer; shot: boolean };

export function bossOnScreen(b: Boss, { camera, scene, renderer, shot }: Eye, ray: boolean) {
  const mid = bodyMiddle(b);
  const at = new THREE.Vector3(mid.x, b.y + 0.6, mid.z);
  let front: string | null = null;
  let met: number | null = null;
  let open: number | null = null;
  let head: number | null = null;
  let headAt: number[] | null = null;
  if (ray) {
    const d = at.distanceTo(camera.position);
    const cast = new THREE.Raycaster(camera.position.clone(), at.clone().sub(camera.position).normalize(), 0.1, Math.max(0.2, d - 1.8));
    cast.camera = camera;
    const shown = (o: THREE.Object3D | null): boolean => !o || (o.visible && shown(o.parent));
    const first = () => cast.intersectObject(scene, true).find((h) => (h.object as THREE.Mesh).isMesh && shown(h.object));
    const hit = first();
    // how near everything is, drawn small with its body and without it: what changes is what can be seen of it
    const own = b as { rig?: { group?: THREE.Object3D }; group?: THREE.Object3D };
    const body = own.rig?.group ?? own.group;
    if (body) {
      const w = 211, h = 98;
      const rt = new THREE.WebGLRenderTarget(w, h);
      const depth = (probeDepth ??= new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }));
      const draw = (on: boolean) => {
        const was = body.visible;
        body.visible = on;
        const px = new Uint8Array(w * h * 4);
        const old = renderer.getRenderTarget();
        const over = scene.overrideMaterial;
        scene.overrideMaterial = depth;
        renderer.setRenderTarget(rt);
        renderer.clear();
        renderer.render(scene, camera);
        scene.overrideMaterial = over;
        renderer.readRenderTargetPixels(rt, 0, 0, w, h, px);
        renderer.setRenderTarget(old);
        body.visible = was;
        return px;
      };
      const p0 = draw(false), p1 = draw(true);
      // and the body with only the ground, to tell how much of it something else covers
      const alone: THREE.Object3D[] = [];
      body.traverse((o) => alone.push(o));
      scene.traverseVisible((o) => {
        if ((o as THREE.Mesh).isMesh && tagOf(o).cat === "terrain") alone.push(o);
      });
      for (const o of alone) o.layers.enable(30);
      const seenBy = camera.layers.mask;
      camera.layers.set(30);
      const p2 = draw(true), p3 = draw(false);
      camera.layers.mask = seenBy;
      for (const o of alone) o.layers.disable(30);
      rt.dispose();
      // a frame with nothing at all in it is one the shader was not ready for, and says nothing
      if (p1.some((v, k) => k % 4 < 3 && v > 0)) {
        const differ = (a: Uint8Array, c: Uint8Array, k: number) => a[k] !== c[k] || a[k + 1] !== c[k + 1] || a[k + 2] !== c[k + 2];
        // where its head lies: from the boss, forward of the way it faced and to its left, and in the small picture
        const skull = headOf(b), to = skull?.at, reach = skull ? ((skull.r * camera.projectionMatrix.elements[5]) / to!.distanceTo(camera.position) / 2) * h : 0;
        if (to) headAt = [(to.x - b.x) * Math.sin(b.yaw) + (to.z - b.z) * Math.cos(b.yaw), (to.x - b.x) * Math.cos(b.yaw) - (to.z - b.z) * Math.sin(b.yaw)].map((v) => Math.round(v * 100) / 100);
        const px = to?.clone().project(camera);
        const hx = px ? ((px.x + 1) / 2) * w : -99, hy = px ? ((px.y + 1) / 2) * h : -99;
        let n = 0, all = 0, hn = 0, hall = 0;
        for (let k = 0; k < p0.length; k += 4) {
          const seen = differ(p0, p1, k), own = differ(p2, p3, k);
          const atHead = Math.hypot(((k / 4) % w) - hx, Math.floor(k / 4 / w) - hy) < reach;
          if (seen) n++, (hn += atHead ? 1 : 0);
          if (own) all++, (hall += atHead ? 1 : 0);
        }
        met = Math.round((10000 * n) / (w * h)) / 100;
        open = all ? Math.round((100 * n) / all) : 0;
        head = !to ? null : hall ? Math.round((100 * hn) / hall) : 0;
      }
    }
  }
  const v = at.project(camera);
  // where its head is on the screen (0..1 across and down) and how big, against the height of the picture
  const skull = headOf(b), top = skull?.at, away = top ? top.distanceTo(camera.position) : 1;
  top?.project(camera);
  const headOn = top && top.z < 1 ? { x: (top.x + 1) / 2, y: (1 - top.y) / 2, r: (skull!.r * camera.projectionMatrix.elements[5]) / away / 2 } : null;
  return v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 ? { x: (v.x + 1) / 2, y: (1 - v.y) / 2, shot, front, met, open, head, headAt, headOn } : null;
}
