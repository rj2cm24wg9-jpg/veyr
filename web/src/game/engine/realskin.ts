/**
 * Realistic player skin: a Meshy library humanoid (Mixamo-style skeleton) worn over the procedural
 * player rig. The procedural rig keeps doing everything it did (locomotion, attacks, dodge, death,
 * sockets, collision); each frame its bone rotations are retargeted onto the Meshy skeleton by
 * bone direction, and the procedural body is hidden. No new animation file: the GLB is the
 * already-registered MESHY-21 hero `shared_player_archer_a.glb` (CC BY 4.0, CREDITS.md) —
 * the low-poly archer, Blender-decimated to ~half its tris (see
 * web/scripts/optimize-meshy21-blender.mjs). Its own 11 Mixamo clips are NOT played here;
 * they drive remote players instead (poseMeshyPlayer, play/remote.ts).
 *
 * Retarget per mapped bone b, in the player group's space:
 *   align(b)   rotation taking the Meshy bone's rest direction onto the procedural one's
 *   rest'(b)   align(b) * meshyRest(b)       (the Meshy bone posed like the procedural rest)
 *   target(b)  procedural(b) * rest'(b)      (procedural rest rotations are identity)
 *
 * Equipment. Everything that hangs off a procedural bone (grip sockets and the weapon in them,
 * the back socket, the shield on the forearm) is moved into an anchor that sits on the matching
 * Meshy bone each frame, so it stays visible and follows the visible hand and arm. The procedural
 * body is hidden by drawing none of its triangles, not by hiding the mesh, because the bones and
 * everything on them are its children. Worn armour (`Rig.armour`) is re-made as one more skinned
 * mesh on the Meshy skeleton: each piece rides its bone, stretched along the bone to the Meshy
 * limb's length and set a little wider so it sits outside the Meshy clothes.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Rig } from "./rig.ts";

export const REAL_SKIN_URL = "/models/shared_player_archer_a.glb";

/**
 * procedural bone → Meshy (Mixamo) bone, with the child each direction is measured to. A bone with
 * no procedural child (hand, foot) names a `tip` instead: the procedural direction and length its
 * armour is built along, and the Meshy joint it should reach ("" = the bone's own +Y, as far as
 * the hero's vertices on it go — the hero has no finger bones).
 */
export const SKIN_MAP: { p: string; m: string; pc: string; mc: string; tip?: { m: string; pd: [number, number, number]; len: number } }[] = [
  { p: "hips", m: "mixamorig:Hips", pc: "spine", mc: "mixamorig:Spine" },
  { p: "spine", m: "mixamorig:Spine", pc: "chest", mc: "mixamorig:Spine2" },
  { p: "chest", m: "mixamorig:Spine2", pc: "neck", mc: "mixamorig:Neck" },
  { p: "neck", m: "mixamorig:Neck", pc: "head", mc: "mixamorig:Head" },
  { p: "head", m: "mixamorig:Head", pc: "", mc: "" },
  ...(["L", "R"] as const).flatMap((s) => {
    const side = s === "L" ? "Left" : "Right";
    return [
      { p: "arm" + s, m: `mixamorig:${side}Arm`, pc: "fore" + s, mc: `mixamorig:${side}ForeArm` },
      { p: "fore" + s, m: `mixamorig:${side}ForeArm`, pc: "hand" + s, mc: `mixamorig:${side}Hand` },
      { p: "hand" + s, m: `mixamorig:${side}Hand`, pc: "", mc: "", tip: { m: "", pd: [0, -1, 0] as [number, number, number], len: 0.12 } },
      { p: "thigh" + s, m: `mixamorig:${side}UpLeg`, pc: "shin" + s, mc: `mixamorig:${side}Leg` },
      { p: "shin" + s, m: `mixamorig:${side}Leg`, pc: "foot" + s, mc: `mixamorig:${side}Foot` },
      { p: "foot" + s, m: `mixamorig:${side}Foot`, pc: "", mc: "", tip: { m: `mixamorig:${side}ToeBase`, pd: [0, 0, 1] as [number, number, number], len: 0.12 } },
    ];
  }),
];

const _m = new THREE.Matrix4();
const _inv = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _s = new THREE.Vector3();

type Pair = { p: THREE.Bone; m: THREE.Bone; rest: THREE.Quaternion; restLocal: THREE.Quaternion };

/** group-space quaternion and position of `o` (scale dropped) */
function inGroup(o: THREE.Object3D, groupInv: THREE.Matrix4, q: THREE.Quaternion, v?: THREE.Vector3) {
  _m.multiplyMatrices(groupInv, o.matrixWorld).decompose(v ?? _v2, q, _s);
}

export class RealSkin {
  readonly root: THREE.Group;
  private pairs: Pair[] = [];
  private others: { b: THREE.Bone; q: THREE.Quaternion }[] = [];
  private order: THREE.Bone[] = [];
  private hipsRest = new THREE.Vector3();
  private procHipsRest = new THREE.Vector3();
  private hipsK = 1;
  private anchors = new Map<string, { bone: THREE.Bone; anchor: THREE.Group; meshy: THREE.Bone }>();
  private drawCount = Infinity;
  private lod: THREE.LOD | null = null;
  /** the worn armour on the Meshy skeleton, when the rig wears any */
  armour: THREE.SkinnedMesh | null = null;

  /** `model`: a fresh clone of the Meshy scene, in its bind pose. */
  private rig: Rig;
  constructor(rig: Rig, model: THREE.Object3D) {
    this.rig = rig;
    const g = rig.group;
    this.root = new THREE.Group();
    this.root.name = "real-skin";
    g.add(this.root);
    // stand the model on the floor, as tall as the procedural body (group space is 1.8 m tall)
    this.root.add(model);
    g.updateMatrixWorld(true);
    _inv.copy(g.matrixWorld).invert();
    const box = new THREE.Box3();
    model.traverse((o) => {
      const sm = o as THREE.SkinnedMesh;
      if (sm.isSkinnedMesh) {
        sm.frustumCulled = false;
        sm.castShadow = true;
        // Fit from the SKINNED bind-pose box, not the raw geometry box.
        // Quantized exports (KHR_mesh_quantization) store positions
        // normalized, so the raw box is in the wrong units: the archer's raw
        // box is 0.02 m tall while its skeleton stands 1.71 m, and the old
        // fit scaled the model x90 — the hero rendered ~154 m tall with its
        // feet ~10 m up (and the previous skin floated ~0.9 m). The skinned
        // box is bone-driven, so it agrees with the skeleton; this is the
        // same measurement ModelActor.fit already uses for remote players.
        sm.skeleton.update();
        sm.computeBoundingBox();
        box.union(sm.boundingBox!.clone().applyMatrix4(_m.multiplyMatrices(_inv, sm.matrixWorld)));
      }
    });
    if (!box.isEmpty()) {
      const h = box.max.y - box.min.y || 1;
      const k = 1.8 / h;
      model.scale.multiplyScalar(k);
      model.position.y -= box.min.y * k;
    }
    g.updateMatrixWorld(true);
    _inv.copy(g.matrixWorld).invert();

    const byName = new Map<string, THREE.Bone>();
    model.traverse((o) => (o as THREE.Bone).isBone && byName.set(o.name.replace(/[.:]/g, ":"), o as THREE.Bone));
    const find = (n: string) => byName.get(n) ?? byName.get(n.replace("mixamorig:", "mixamorig")) ?? null;
    // procedural rest: identity rotations, so a bone's rest direction is its child's rest offset
    const restDir = (pc: string) => _v.copy(rig.rest[pc]).normalize();
    const fit = new Map<string, { d: THREE.Vector3; k: number; turn?: THREE.Quaternion; reach?: string }>();
    for (const e of SKIN_MAP) {
      const pb = rig.bones[e.p];
      const mb = find(e.m);
      if (!pb || !mb) continue;
      const mRest = new THREE.Quaternion();
      inGroup(mb, _inv, mRest);
      const rest = mRest.clone();
      const mc = e.mc ? find(e.mc) : null;
      if (e.pc && mc && rig.rest[e.pc] && rig.rest[e.pc].lengthSq() > 1e-8) {
        const a = new THREE.Vector3(), b = new THREE.Vector3();
        inGroup(mb, _inv, _q, a);
        inGroup(mc, _inv, _q, b);
        const len = b.distanceTo(a);
        const md = b.sub(a).normalize();
        const pd = restDir(e.pc).clone();
        rest.premultiply(new THREE.Quaternion().setFromUnitVectors(md, pd));
        fit.set(e.p, { d: pd, k: THREE.MathUtils.clamp(len / rig.rest[e.pc].length(), 0.6, 1.6) });
      } else if (e.tip) {
        // turn the armour (not the bone: the retarget above is unchanged) onto the Meshy direction
        const pd = new THREE.Vector3(...e.tip.pd).normalize();
        const tc = e.tip.m ? find(e.tip.m) : null;
        const a = new THREE.Vector3(), b = new THREE.Vector3();
        inGroup(mb, _inv, _q, a);
        let md = new THREE.Vector3(0, 1, 0).applyQuaternion(mRest), k = 1;
        if (tc) {
          inGroup(tc, _inv, _q, b);
          md = b.sub(a);
          k = THREE.MathUtils.clamp(md.length() / e.tip.len, 0.6, 1.8);
          md.normalize();
        }
        fit.set(e.p, { d: pd, k, turn: new THREE.Quaternion().setFromUnitVectors(pd, md), reach: tc ? undefined : e.tip.m === "" ? mb.name : undefined });
      }
      this.pairs.push({ p: pb, m: mb, rest, restLocal: mb.quaternion.clone() });
    }
    // every bone of the model, parents first, so world matrices can be rebuilt in one pass
    model.traverse((o) => (o as THREE.Bone).isBone && this.order.push(o as THREE.Bone));
    const mapped = new Set(this.pairs.map((p) => p.m));
    for (const b of this.order) if (!mapped.has(b)) this.others.push({ b, q: b.quaternion.clone() });
    const hips = this.pairs.find((p) => p.p === rig.bones.hips);
    if (hips) {
      inGroup(hips.m, _inv, _q, this.hipsRest);
      this.procHipsRest.copy(rig.rest.root ?? new THREE.Vector3()).add(rig.rest.hips);
      // GROUNDING-01: how much of the procedural hips' travel the skin
      // follows, measured for the MESHY-21 archer (REAL_SKIN_URL) with the
      // grounding probe after the fit was fixed to the skinned box (see
      // above). Sweep 0.85-1.05: 0.90 is best — walk sole -0.008..+0.012 m,
      // sprint -0.016..+0.012, idle -0.012 (the idle 1.2 cm is the boot's
      // shape against the procedural foot, not hips travel). The textbook
      // ratio (hipsRest / procHipsRest, 1.02 here) is close but slightly
      // high: at 1.0 the skin sinks 2.4 cm at a sprint. The old 0.40 was
      // calibrated on the exorcist model it replaced and floated the archer
      // up to 8.6 cm at a walk. Re-measure with the grounding probe if this
      // model (REAL_SKIN_URL) is ever replaced.
      this.hipsK = 0.9;
    }
    // whatever hangs off a procedural bone (sockets, held items) moves into an anchor on the Meshy bone
    for (const pr of this.pairs) {
      const anchor = new THREE.Group();
      anchor.name = "skin-anchor:" + pr.p.name;
      for (const c of [...pr.p.children]) if (!(c as THREE.Bone).isBone) anchor.add(c);
      pr.p.add(anchor);
      this.anchors.set(pr.p.name, { bone: pr.p, anchor, meshy: pr.m });
    }
    // worn armour, re-made on the Meshy skeleton
    const skinned = (() => {
      let found: THREE.SkinnedMesh | null = null;
      model.traverse((o) => { const sm = o as THREE.SkinnedMesh; if (!found && sm.isSkinnedMesh && sm.skeleton) found = sm; });
      return found as THREE.SkinnedMesh | null;
    })();
    if (skinned) for (const [p, f] of fit) if (f.reach) f.k = this.reach(skinned, f.reach, SKIN_MAP.find((e) => e.p === p)!.tip!.len);
    if (rig.armour?.length && skinned) this.armour = this.wear(rig.armour, skinned.skeleton, fit);
    // hide the procedural body: draw none of its triangles (its bones carry the equipment, so the
    // mesh itself stays visible), and hold the crowd LOD on that full-detail level
    const geo = rig.mesh.geometry;
    this.drawCount = geo.drawRange.count;
    geo.setDrawRange(0, 0);
    const lod = g.getObjectByName("human-lod") as THREE.LOD | undefined;
    if (lod?.isLOD) {
      this.lod = lod;
      lod.autoUpdate = false;
      lod.levels.forEach((l, i) => (l.object.visible = i === 0));
    }
  }

  /** How far the hero's vertices on `bone` reach along its +Y, over `len` (the procedural length). */
  private reach(sm: THREE.SkinnedMesh, bone: string, len: number): number {
    const bi = sm.skeleton.bones.findIndex((b) => b.name === bone);
    if (bi < 0) return 1;
    const pos = sm.geometry.getAttribute("position"), si = sm.geometry.getAttribute("skinIndex"), sw = sm.geometry.getAttribute("skinWeight");
    const L = new THREE.Matrix4().multiplyMatrices(sm.skeleton.boneInverses[bi], sm.bindMatrix);
    const b = sm.skeleton.bones[bi];
    _m.multiplyMatrices(_inv, b.matrixWorld).decompose(_v2, _q, _s);
    let top = 0;
    for (let i = 0; i < pos.count; i++) {
      let w = 0, j = -1;
      for (let c = 0; c < 4; c++) if (sw.getComponent(i, c) > w) { w = sw.getComponent(i, c); j = si.getComponent(i, c); }
      if (j !== bi) continue;
      top = Math.max(top, _v.fromBufferAttribute(pos, i).applyMatrix4(L).y);
    }
    return top > 0 ? THREE.MathUtils.clamp((top * _s.y) / len, 0.6, 1.8) : 1;
  }

  /** The armour pieces as one skinned mesh bound to the Meshy skeleton. */
  private wear(parts: NonNullable<Rig["armour"]>, skel: THREE.Skeleton, fit: Map<string, { d: THREE.Vector3; k: number; turn?: THREE.Quaternion }>) {
    const g = this.rig.group;
    g.updateMatrixWorld(true);
    _inv.copy(g.matrixWorld).invert();
    const bind = this.root.matrixWorld.clone();
    const bindInv = bind.clone().invert();
    const geos: THREE.BufferGeometry[] = [];
    const pos = new THREE.Vector3(), rq = new THREE.Quaternion(), sc = new THREE.Vector3();
    for (const part of parts) {
      const pr = this.pairs.find((p) => p.p.name === part.bone);
      const bi = pr ? skel.bones.indexOf(pr.m) : -1;
      if (!pr || bi < 0) continue;
      _m.multiplyMatrices(_inv, pr.m.matrixWorld).decompose(pos, rq, sc);
      // across the bone a little wider than the procedural body; along it, to the Meshy limb's length
      const f = fit.get(part.bone);
      const wide = part.bone === "head" ? 1.06 : 1.12;
      const A = new THREE.Matrix4().makeScale(wide, wide, wide);
      if (f) {
        const d = f.d, t = f.k - wide;
        const e = A.elements;
        // A = wide*I + (k - wide) d d^T  (column-major)
        e[0] += t * d.x * d.x; e[4] += t * d.x * d.y; e[8] += t * d.x * d.z;
        e[1] += t * d.y * d.x; e[5] += t * d.y * d.y; e[9] += t * d.y * d.z;
        e[2] += t * d.z * d.x; e[6] += t * d.z * d.y; e[10] += t * d.z * d.z;
      }
      // bone-local L = S^-1 rest^-1 A v; the shader gives bone.matrixWorld * boneInverse * bind * v'
      const M = bindInv.clone()
        .multiply(skel.boneInverses[bi].clone().invert())
        .multiply(new THREE.Matrix4().makeScale(1 / sc.x, 1 / sc.y, 1 / sc.z))
        .multiply(new THREE.Matrix4().makeRotationFromQuaternion(pr.rest.clone().invert()))
        .multiply(f?.turn ? new THREE.Matrix4().makeRotationFromQuaternion(f.turn) : new THREE.Matrix4())
        .multiply(A);
      const geo = part.geo.clone();
      if (!geo.index) geo.setIndex([...Array(geo.getAttribute("position").count).keys()]);
      for (const k of Object.keys(geo.attributes)) if (k !== "position" && k !== "normal") geo.deleteAttribute(k);
      geo.applyMatrix4(M);
      const n = geo.getAttribute("position").count;
      const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        si[i * 4] = bi;
        sw[i * 4] = 1;
        col[i * 3] = part.color.r; col[i * 3 + 1] = part.color.g; col[i * 3 + 2] = part.color.b;
      }
      geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4));
      geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
      geos.push(geo);
    }
    if (!geos.length) return null;
    const merged = mergeGeometries(geos, false);
    for (const x of geos) x.dispose();
    if (!merged) return null;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 });
    const mesh = new THREE.SkinnedMesh(merged, mat);
    mesh.name = "real-skin-armour";
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    this.root.add(mesh);
    mesh.bind(skel, bind);
    return mesh;
  }

  /** Where to hang something on a procedural bone so it follows the skin (null when not mapped). */
  holder(bone: string): THREE.Object3D | null {
    return this.anchors.get(bone)?.anchor ?? null;
  }

  /** Bones the retarget drives (tests, diagnostics). */
  get mapped() { return this.pairs.length; }

  /** Call after the procedural pose for the frame is set. */
  sync() {
    const g = this.rig.group;
    g.updateMatrixWorld(true);
    _inv.copy(g.matrixWorld).invert();
    // group-space targets for the mapped bones, taken from the procedural pose
    const targets = new Map<THREE.Bone, THREE.Quaternion>();
    for (const pr of this.pairs) {
      inGroup(pr.p, _inv, _q);
      targets.set(pr.m, _q.clone().multiply(pr.rest));
    }
    // hips follow the procedural hips' travel (bob, dodge roll, the fall when dead)
    const hips = this.pairs[0];
    let hipsTarget: THREE.Vector3 | null = null;
    if (hips && hips.p === this.rig.bones.hips) {
      inGroup(hips.p, _inv, _q, _v);
      hipsTarget = _v.sub(this.procHipsRest).multiplyScalar(this.hipsK).add(this.hipsRest).clone();
    }
    for (const b of this.order) {
      const parent = b.parent!;
      _m.multiplyMatrices(_inv, parent.matrixWorld);
      const t = targets.get(b);
      if (t) {
        _m.decompose(_v2, _q2, _s);
        b.quaternion.copy(_q2.invert().multiply(t));
      }
      if (hipsTarget && b === hips.m) {
        b.position.copy(hipsTarget.applyMatrix4(_m.clone().invert()));
      }
      b.updateMatrix();
      b.matrixWorld.multiplyMatrices(parent.matrixWorld, b.matrix);
    }
    // anchors sit on the Meshy joints, keeping the procedural bones' rotation (the same direction)
    for (const a of this.anchors.values()) {
      _v.setFromMatrixPosition(a.meshy.matrixWorld);
      a.anchor.position.copy(a.bone.worldToLocal(_v));
      a.anchor.updateMatrixWorld(true);
    }
  }

  dispose() {
    this.root.parent?.remove(this.root);
    for (const a of this.anchors.values()) {
      for (const c of [...a.anchor.children]) a.bone.add(c);
      a.bone.remove(a.anchor);
    }
    this.anchors.clear();
    this.rig.mesh.geometry.setDrawRange(0, this.drawCount);
    if (this.lod) this.lod.autoUpdate = true;
    if (this.armour) {
      this.armour.geometry.dispose();
      (this.armour.material as THREE.Material).dispose();
      this.armour = null;
    }
  }
}

/** On unless the player chose the classic body (`veyrmarch.skin` = "classic"). */
export function realSkinOn(): boolean {
  try { return localStorage.getItem("veyrmarch.skin") !== "classic"; } catch { return true; }
}
