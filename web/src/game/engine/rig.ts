import * as THREE from "three";
import { steelParts } from "./steel-armour.ts";
import { surface } from "./surface.ts";
import { tag } from "./tag.ts";
import { swingKeys } from "./procedural-locomotion.ts";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Stagger } from "../combat/stagger.ts";

/**
 * Procedural characters. Each body is one SkinnedMesh: parts are modelled in bone space,
 * rigidly weighted to their bone, merged, and bound. One draw call per character, and
 * every pose is computed in code, so there are no animation files to load.
 */

/** Height the procedural body is modelled at, in metres. Looks scale the group from this. */
export const HUMAN_BASE_HEIGHT = 1.8;

export type Rig = {
  group: THREE.Group;
  mesh: THREE.SkinnedMesh;
  bones: Record<string, THREE.Bone>;
  rest: Record<string, THREE.Vector3>;
  sockets: Record<string, THREE.Object3D>;
  height: number;
  /** the worn armour pieces in bone space, kept only when the look asks (`keepArmour`) */
  armour?: { bone: string; geo: THREE.BufferGeometry; color: THREE.Color; metal: boolean }[];
  armourCode?: string;
};

type PartDef = { bone: string; geo: THREE.BufferGeometry; color: THREE.Color; metal: boolean };

class RigBuilder {
  bones: Record<string, THREE.Bone> = {};
  list: THREE.Bone[] = [];
  parts: PartDef[] = [];
  bone(name: string, parent: string | null, x: number, y: number, z: number) {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, z);
    if (parent) this.bones[parent].add(b);
    this.bones[name] = b;
    this.list.push(b);
    return b;
  }
  part(bone: string, geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, metal = false) {
    this.parts.push({ bone, geo, color: new THREE.Color(color), metal });
  }
  build(mat: THREE.Material, height: number): Rig {
    const root = this.list[0];
    root.updateMatrixWorld(true);
    const geos: THREE.BufferGeometry[] = [];
    for (const p of this.parts) {
      let g = p.geo;
      if (!g.index) {
        const n = g.getAttribute("position").count;
        g.setIndex([...Array(n).keys()]);
      }
      for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal") g.deleteAttribute(k);
      g = g.applyMatrix4(this.bones[p.bone].matrixWorld);
      const n = g.getAttribute("position").count;
      const bi = this.list.indexOf(this.bones[p.bone]);
      const si = new Uint16Array(n * 4);
      const sw = new Float32Array(n * 4);
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        si[i * 4] = bi;
        sw[i * 4] = 1;
        col[i * 3] = p.color.r;
        col[i * 3 + 1] = p.color.g;
        col[i * 3 + 2] = p.color.b;
      }
      g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4));
      g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
      g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
      geos.push(g);
    }
    const geo = mergeGeometries(geos, false)!;
    const mesh = new THREE.SkinnedMesh(geo, mat);
    mesh.add(root);
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(this.list));
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    const group = tag(new THREE.Group(), "actor");
    group.add(mesh);
    const rest: Record<string, THREE.Vector3> = {};
    for (const b of this.list) rest[b.name] = b.position.clone();
    return { group, mesh, bones: this.bones, rest, sockets: {}, height };
  }
}

// ------------------------------------------------------------ part shapes (bone space)

const ell = (rx: number, ry: number, rz: number, x = 0, y = 0, z = 0, seg = 10) => {
  const g = new THREE.SphereGeometry(1, seg, Math.max(6, Math.floor(seg * 0.75)));
  g.scale(rx, ry, rz);
  g.translate(x, y, z);
  return g;
};
const cap = (r: number, len: number, x = 0, y = 0, z = 0, seg = 8) => {
  const g = new THREE.CapsuleGeometry(r, len, 3, seg);
  g.translate(x, y, z);
  return g;
};
const cyl = (r0: number, r1: number, h: number, x = 0, y = 0, z = 0, seg = 10, open = false) => {
  const g = new THREE.CylinderGeometry(r1, r0, h, seg, 1, open);
  g.translate(x, y, z);
  return g;
};
const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
};
const cone = (r: number, h: number, x = 0, y = 0, z = 0, seg = 8) => {
  const g = new THREE.ConeGeometry(r, h, seg);
  g.translate(x, y, z);
  return g;
};
const rot = (g: THREE.BufferGeometry, rx: number, ry: number, rz: number) => {
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  return g;
};
const at = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z);

function closedLathe(profile: readonly (readonly [number, number])[], segments = 12, zScale = 1) {
  let area = 0;
  for (let i = 0; i < profile.length; i++) {
    const a = profile[i], b = profile[(i + 1) % profile.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  const points = profile.map(([r, y]) => new THREE.Vector2(r, y));
  if (area < 0) points.reverse();
  const geo = new THREE.LatheGeometry(points, segments);
  // where the profile touches the axis, a lathe emits one zero-area triangle per segment: they draw nothing
  // and only cost triangles, so they are dropped (the shape stays closed: its edges still meet in pairs)
  const pos = geo.getAttribute("position"), index = geo.getIndex()!;
  const same = (i: number, j: number) => Math.abs(pos.getX(i) - pos.getX(j)) + Math.abs(pos.getY(i) - pos.getY(j)) + Math.abs(pos.getZ(i) - pos.getZ(j)) < 1e-7;
  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const [u, v, w] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (!same(u, v) && !same(v, w) && !same(w, u)) kept.push(u, v, w);
  }
  geo.setIndex(kept);
  geo.scale(1, 1, zScale);
  geo.computeVertexNormals();
  return geo;
}

function curvedPlate(outline: readonly (readonly [number, number])[], thickness: number, z: number, bow = 0.006) {
  const points = [...outline];
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  if (area < 0) points.reverse();
  const n = points.length;
  const cx = points.reduce((sum, p) => sum + p[0], 0) / n;
  const cy = points.reduce((sum, p) => sum + p[1], 0) / n;
  const halfWidth = Math.max(...points.map((p) => Math.abs(p[0] - cx)), 1e-5);
  const vertices: number[] = [];
  for (const [x, y] of points) vertices.push(x, y, z + bow * (1 - ((x - cx) / halfWidth) ** 2));
  vertices.push(cx, cy, z + bow);
  const back = vertices.length / 3;
  for (const [x, y] of points) vertices.push(x, y, z + bow * (1 - ((x - cx) / halfWidth) ** 2) - thickness);
  vertices.push(cx, cy, z + bow - thickness);
  const indices: number[] = [];
  const backCenter = back + n;
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    indices.push(n, i, next, backCenter, back + next, back + i);
    indices.push(i, back + i, back + next, i, back + next, next);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

type ShellRing = { y: number; rx: number; rz: number };

function arcShell(profile: readonly ShellRing[], start: number, length: number, segments: number, thickness: number, zCenter = 0) {
  const columns = segments + 1;
  const surfaceSize = profile.length * columns;
  const vertices: number[] = [];
  const point = (ring: ShellRing, j: number, inner: boolean) => {
    const theta = start + length * j / segments;
    const rx = inner ? Math.max(0, ring.rx - thickness) : ring.rx;
    const rz = inner ? Math.max(0, ring.rz - thickness) : ring.rz;
    return [rx * Math.sin(theta), ring.y, zCenter + rz * Math.cos(theta)];
  };
  for (const inner of [false, true]) for (const ring of profile) {
    for (let j = 0; j < columns; j++) vertices.push(...point(ring, j, inner));
  }
  const indices: number[] = [];
  const outer = (i: number, j: number) => i * columns + j;
  const inner = (i: number, j: number) => surfaceSize + i * columns + j;
  const quad = (a: number, b: number, c: number, d: number) => indices.push(a, b, c, a, c, d);
  for (let i = 0; i < profile.length - 1; i++) for (let j = 0; j < segments; j++) {
    quad(outer(i, j), outer(i, j + 1), outer(i + 1, j + 1), outer(i + 1, j));
    quad(inner(i, j + 1), inner(i, j), inner(i + 1, j), inner(i + 1, j + 1));
  }
  const last = profile.length - 1;
  for (let j = 0; j < segments; j++) {
    quad(outer(0, j + 1), outer(0, j), inner(0, j), inner(0, j + 1));
    quad(outer(last, j), outer(last, j + 1), inner(last, j + 1), inner(last, j));
  }
  for (let i = 0; i < last; i++) {
    quad(outer(i, 0), outer(i + 1, 0), inner(i + 1, 0), inner(i, 0));
    quad(outer(i, segments), outer(i + 1, segments), inner(i + 1, segments), inner(i, segments));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Sky-coloured rim light for anything alive, so figures lift off the ground behind them. */
export const rim = { color: { value: new THREE.Color(0xbfd4ee) }, power: { value: 0.55 } };
const charMat = surface({ vertexColors: true, roughness: 0.82 });
/** Give any Lambert material the figures' rim light (bosses in black plate and fur need it most). */
export function rimmed<T extends THREE.Material>(mat: T): T {
  mat.onBeforeCompile = rimPatch;
  return mat;
}
const rimPatch = (sh: THREE.WebGLProgramParametersWithUniforms) => {
  sh.uniforms.uRim = rim.color;
  sh.uniforms.uRimK = rim.power;
  sh.fragmentShader = sh.fragmentShader
    .replace("#include <common>", "#include <common>\nuniform vec3 uRim; uniform float uRimK;")
    .replace(
      "#include <opaque_fragment>",
      `float rimF = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.6);
       float rimUp = 0.35 + 0.65 * saturate(normal.y * 0.5 + 0.6);
       outgoingLight += uRim * rimF * rimUp * uRimK * (0.35 + diffuseColor.rgb);
       // soft cloth shading: a touch of colour back into the shade side
       outgoingLight += diffuseColor.rgb * 0.06;
       #include <opaque_fragment>`,
    );
};
charMat.onBeforeCompile = rimPatch;
export const characterMaterial = charMat;

// ------------------------------------------------------------ humanoids

/** Armour sets with a look of their own (the item's `set`). */
export type ArmourStyle = "leather" | "iron" | "steel" | "hound" | "bk" | "grave";
export type ArmourLook = Partial<Record<"head" | "chest" | "hands" | "legs" | "feet", ArmourStyle>>;
export const ARMOUR_STYLES: ArmourStyle[] = ["leather", "iron", "steel", "hound", "bk", "grave"];
export const ARM_COL: Record<ArmourStyle, { base: number; trim: number; accent: number }> = {
  leather: { base: 0x6e4c2e, trim: 0x3e2a1a, accent: 0x9a8458 },
  iron: { base: 0x868f9e, trim: 0x585f6c, accent: 0x9a8458 },
  steel: { base: 0xb4b9c2, trim: 0x707682, accent: 0xb08a3e },
  hound: { base: 0x221e1b, trim: 0x8a2420, accent: 0x3e352e },
  bk: { base: 0x45434e, trim: 0x696775, accent: 0xb89244 },
  // grave iron: moss-cold iron, bone, and verdigris where the metal has wept
  grave: { base: 0x536a5c, trim: 0xc2b79c, accent: 0x5fa88c },
};

export type HumanLook = {
  skin: number;
  hair: number;
  hairStyle: "tied" | "short" | "long" | "bald" | "hood";
  shirt: number;
  coat: number;
  coatLong?: boolean;
  trousers: number;
  boots: number;
  belt?: number;
  frame?: number;
  height?: number;
  beard?: boolean;
  apron?: number;
  pin?: boolean;
  cape?: number;
  ears?: "goblin";
  headScale?: number;
  hat?: "bearskin" | "redcap" | "straw";
  face?: "toy" | "skull" | "dead";
  /** eye colour for the dead and the uncanny; reads as a glow */
  eyeGlow?: number;
  /** a traveller's outfit: mantle, satchel strap, pouches, bracers and wraps */
  kit?: boolean;
  /** worn armour, drawn as part of the body */
  armour?: ArmourLook;
  /** GX-D04: an issue kit on top of the armour (tabard, gorget, quiver, shield, plume), drawn as body parts */
  soldier?: SoldierKind;
  /** keep a copy of the armour pieces on the rig (`Rig.armour`), so another body can wear them */
  keepArmour?: boolean;
};

/** The three soldier families of GX-D04. Looks live in `soldiers.ts`. */
export type SoldierKind = "footman" | "archer" | "knight";

export function buildHuman(look: HumanLook): Rig {
  const b = new RigBuilder();
  const f = look.frame ?? 1;
  const hs = look.headScale ?? 1;
  b.bone("root", null, 0, 0, 0);
  b.bone("hips", "root", 0, 0.98, 0);
  b.bone("spine", "hips", 0, 0.12, 0);
  b.bone("chest", "spine", 0, 0.2, 0);
  b.bone("neck", "chest", 0, 0.2, 0);
  b.bone("head", "neck", 0, 0.08, 0);
  for (const [s, sx] of [["L", 1], ["R", -1]] as const) {
    b.bone("shoulder" + s, "chest", sx * 0.19 * f, 0.13, 0);
    b.bone("arm" + s, "shoulder" + s, 0, 0, 0);
    b.bone("fore" + s, "arm" + s, 0, -0.29, 0);
    b.bone("hand" + s, "fore" + s, 0, -0.26, 0);
    b.bone("thigh" + s, "hips", sx * 0.1 * f, -0.04, 0);
    b.bone("shin" + s, "thigh" + s, 0, -0.44, 0);
    // GROUNDING-01: the shin segment reaches the ground — hips 0.98, thigh
    // joint -0.04, shin -0.44, foot -0.443 puts the foot bone 0.051 above
    // the ground, exactly the boot sole below it. The old -0.42 left the
    // whole figure floating 0.025 m at rest (leg chain 0.029 short).
    b.bone("foot" + s, "shin" + s, 0, -0.443, 0);
  }
  const coat = look.coat;
  const toy = look.face === "toy";
  // torso
  b.part("hips", ell(0.17 * f, 0.13, 0.12, 0, 0.02, 0), look.trousers);
  b.part("spine", ell(0.165 * f, 0.15, 0.115, 0, 0.08, 0.005), look.shirt);
  b.part("chest", ell(0.205 * f, 0.18, 0.13, 0, 0.06, 0), coat);
  b.part("chest", ell(0.11 * f, 0.07, 0.09, 0.12 * f, 0.13, 0), coat);
  b.part("chest", ell(0.11 * f, 0.07, 0.09, -0.12 * f, 0.13, 0), coat);
  b.part("hips", cyl(look.coatLong ? 0.3 * f : 0.25 * f, 0.19 * f, look.coatLong ? 0.62 : 0.34, 0, look.coatLong ? -0.22 : -0.1, 0, 12, true), coat);
  b.part("spine", cyl(0.17 * f, 0.19 * f, 0.24, 0, 0.05, 0, 12, true), coat);
  b.part("hips", cyl(0.18 * f, 0.18 * f, 0.06, 0, 0.08, 0, 12), look.belt ?? 0x3c2a1c);
  b.part("hips", box(0.06, 0.05, 0.03, 0, 0.08, 0.18 * f), 0x9a8a6a);
  if (look.apron != null) {
    b.part("chest", box(0.3 * f, 0.3, 0.03, 0, 0.0, 0.135), look.apron);
    b.part("hips", box(0.32 * f, 0.5, 0.03, 0, -0.18, 0.19 * f), look.apron);
  }
  // collar, lapel line and hem trim give the coat a cut
  const trim = new THREE.Color(coat).multiplyScalar(0.62).getHex();
  b.part("chest", cyl(0.075, 0.095, 0.05, 0, 0.21, 0.005, 10, true), trim);
  b.part("chest", rot(box(0.018, 0.3, 0.012, 0, 0, 0), 0, 0, 0).translate(0, 0.04, 0.132), trim);
  b.part("hips", cyl((look.coatLong ? 0.305 : 0.255) * f, (look.coatLong ? 0.3 : 0.25) * f, 0.03, 0, look.coatLong ? -0.52 : -0.26, 0, 12, true), trim);
  if (look.pin) b.part("chest", ell(0.022, 0.022, 0.012, 0.09, 0.12, 0.13), 0xb87333);
  if (look.cape != null) b.part("chest", rot(box(0.42 * f, 0.9, 0.03, 0, -0.38, -0.15), 0.08, 0, 0), look.cape);
  // neck and head
  b.part("neck", cyl(0.05, 0.055, 0.12, 0, 0.04, 0, 8), look.skin);
  const H = 0.118 * hs;
  b.part("head", ell(H, H * 1.12, H * 1.05, 0, 0.11 * hs, 0.005), look.skin);
  b.part("head", ell(H * 0.75, H * 0.45, H * 0.7, 0, 0.03 * hs, 0.03), look.skin);
  if (!toy && look.face !== "skull") b.part("head", at(rot(cone(0.022 * hs, 0.06 * hs, 0, 0, 0, 5), Math.PI / 2, 0, 0), 0, 0.095 * hs, 0.125 * hs), look.skin);
  const eye = toy ? 0x1c1916 : 0x231d18;
  if (toy) {
    b.part("head", ell(0.017 * hs, 0.019 * hs, 0.01, 0.042 * hs, 0.125 * hs, 0.112 * hs, 6), eye);
    b.part("head", ell(0.017 * hs, 0.019 * hs, 0.01, -0.042 * hs, 0.125 * hs, 0.112 * hs, 6), eye);
  } else if (look.face === "skull" || look.face === "dead") {
    const skull = look.face === "skull";
    const pit = skull ? 0x0c0a09 : new THREE.Color(look.skin).multiplyScalar(0.3).getHex();
    const glow = look.eyeGlow ?? (skull ? 0x7dffd0 : 0xd8e8c0);
    for (const sx of [1, -1]) {
      // a deep socket with a small light far back in it
      b.part("head", ell(0.027 * hs, 0.024 * hs, 0.01, sx * 0.045 * hs, 0.128 * hs, 0.106 * hs, 8), pit);
      b.part("head", ell(0.0085 * hs, 0.0085 * hs, 0.006, sx * 0.044 * hs, 0.126 * hs, 0.114 * hs, 8), glow);
      // heavy brow ridge
      b.part("head", rot(box(0.052 * hs, 0.012 * hs, 0.02, 0, 0, 0), 0, 0, sx * 0.2).translate(sx * 0.046 * hs, 0.157 * hs, 0.108 * hs), look.skin);
      // hollow cheek
      b.part("head", ell(0.016 * hs, 0.028 * hs, 0.006, sx * 0.072 * hs, 0.07 * hs, 0.082 * hs, 8), new THREE.Color(look.skin).multiplyScalar(0.55).getHex());
    }
    if (skull) {
      // nose cavity and a row of teeth
      b.part("head", ell(0.011 * hs, 0.017 * hs, 0.02, 0, 0.09 * hs, 0.12 * hs, 6), 0x0c0a09);
      b.part("head", box(0.062 * hs, 0.02 * hs, 0.012, 0, 0.045 * hs, 0.106 * hs), 0xf2ecd8);
      for (let i = -2; i <= 2; i++) b.part("head", box(0.003 * hs, 0.022 * hs, 0.014, i * 0.012 * hs, 0.045 * hs, 0.107 * hs), 0x2a241c);
      b.part("head", box(0.066 * hs, 0.004 * hs, 0.014, 0, 0.045 * hs, 0.107 * hs), 0x2a241c);
    } else {
      b.part("head", ell(0.03 * hs, 0.011 * hs, 0.008, 0, 0.05 * hs, 0.106 * hs, 8), 0x1a1210);
    }
    b.part("head", ell(0.05 * hs, 0.03 * hs, 0.04, 0, 0.02 * hs, 0.07 * hs, 8), look.skin);
  } else {
    const shade = new THREE.Color(look.skin).multiplyScalar(0.72).getHex();
    const lip = new THREE.Color(look.skin).lerp(new THREE.Color(0x8a3a34), 0.45).getHex();
    for (const sx of [1, -1]) {
      // socket, white, iris, lid and brow
      b.part("head", ell(0.022 * hs, 0.014 * hs, 0.006, sx * 0.043 * hs, 0.128 * hs, 0.109 * hs, 8), shade);
      b.part("head", ell(0.019 * hs, 0.012 * hs, 0.008, sx * 0.043 * hs, 0.126 * hs, 0.112 * hs, 8), 0xe9e2d4);
      b.part("head", ell(0.0095 * hs, 0.0105 * hs, 0.006, sx * 0.041 * hs, 0.126 * hs, 0.117 * hs, 8), eye);
      b.part("head", rot(box(0.044 * hs, 0.008 * hs, 0.012, 0, 0, 0), 0, 0, sx * -0.12).translate(sx * 0.044 * hs, 0.15 * hs, 0.113 * hs), look.hair);
      b.part("head", ell(0.022 * hs, 0.016 * hs, 0.006, sx * 0.064 * hs, 0.085 * hs, 0.094 * hs, 8), new THREE.Color(look.skin).lerp(new THREE.Color(0xc0604a), 0.14).getHex());
    }
    b.part("head", ell(0.027 * hs, 0.0065 * hs, 0.008, 0, 0.055 * hs, 0.108 * hs, 8), lip);
    b.part("head", ell(0.05 * hs, 0.03 * hs, 0.04, 0, 0.02 * hs, 0.07 * hs, 8), look.skin);
  }
  if (toy) {
    b.part("head", ell(0.025, 0.018, 0.01, 0.06, 0.085, 0.105, 6), 0xb05a50);
    b.part("head", ell(0.025, 0.018, 0.01, -0.06, 0.085, 0.105, 6), 0xb05a50);
  }
  if (look.ears === "goblin") {
    const dark = new THREE.Color(look.skin).multiplyScalar(0.6).getHex();
    for (const sx of [1, -1]) {
      // lamp-yellow eyes under a jutting brow, and a tusk from the lower jaw
      b.part("head", ell(0.024 * hs, 0.017 * hs, 0.008, sx * 0.047 * hs, 0.128 * hs, 0.112 * hs, 8), 0xe8c83a);
      b.part("head", ell(0.006 * hs, 0.015 * hs, 0.006, sx * 0.047 * hs, 0.128 * hs, 0.118 * hs, 6), 0x14100c);
      b.part("head", rot(box(0.06 * hs, 0.018 * hs, 0.03, 0, 0, 0), 0, 0, sx * -0.38).translate(sx * 0.048 * hs, 0.152 * hs, 0.108 * hs), dark);
      b.part("head", at(cone(0.011 * hs, 0.045 * hs, 0, 0, 0, 5), sx * 0.03 * hs, 0.062 * hs, 0.108 * hs), 0xeee4c8);
    }
    b.part("head", at(rot(cone(0.03 * hs, 0.085 * hs, 0, 0, 0, 5), 1.9, 0, 0), 0, 0.095 * hs, 0.135 * hs), dark);
    b.part("head", at(rot(cone(0.04 * hs, 0.2 * hs, 0, 0, 0, 5), 0, 0, -1.25), 0.15 * hs, 0.13 * hs, -0.01), look.skin);
    b.part("head", at(rot(cone(0.04 * hs, 0.2 * hs, 0, 0, 0, 5), 0, 0, 1.25), -0.15 * hs, 0.13 * hs, -0.01), look.skin);
  } else if (!toy) {
    b.part("head", ell(0.018, 0.03, 0.015, 0.118 * hs, 0.11 * hs, 0), look.skin);
    b.part("head", ell(0.018, 0.03, 0.015, -0.118 * hs, 0.11 * hs, 0), look.skin);
  }
  const capG = (r: number) => {
    const g = new THREE.SphereGeometry(r, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
    return g;
  };
  if (look.hat === "bearskin") {
    b.part("head", cyl(0.13, 0.12, 0.34, 0, 0.32, -0.01, 10), 0x1a1816);
    b.part("head", box(0.2, 0.025, 0.02, 0, 0.06, 0.11), 0xd7a441);
  } else if (look.hat === "redcap") {
    b.part("head", at(cone(0.14 * hs, 0.32 * hs, 0, 0, 0, 9), 0, 0.3 * hs, -0.04), 0x6e2420);
  } else if (look.hat === "straw") {
    b.part("head", cyl(0.25, 0.25, 0.02, 0, 0.2, 0, 14), 0xb59a55);
    b.part("head", cyl(0.13, 0.11, 0.1, 0, 0.25, 0, 12), 0xb59a55);
  } else if (look.hairStyle !== "bald" && look.armour?.head !== "bk" && look.armour?.head !== "grave") {
    const hairCap = capG(H * 1.1);
    hairCap.scale(1, 1.08, 1.1);
    hairCap.translate(0, 0.12 * hs, -0.012);
    if (!look.armour?.head) b.part("head", hairCap, look.hair);
    if (look.hairStyle === "tied") {
      b.part("head", ell(0.05, 0.05, 0.05, 0, 0.12 * hs, -0.13), look.hair);
      b.part("head", at(rot(cap(0.035, 0.18, 0, 0, 0, 6), 0.3, 0, 0), 0, 0.0, -0.16), look.hair);
    } else if (look.hairStyle === "long") {
      b.part("head", box(0.22, 0.3, 0.06, 0, -0.02, -0.1), look.hair);
    } else if (look.hairStyle === "hood") {
      b.part("head", ell(0.15, 0.16, 0.16, 0, 0.12, -0.03), look.hair);
      b.part("chest", ell(0.22 * f, 0.08, 0.16, 0, 0.2, -0.02), look.hair);
    }
  }
  if (look.beard) b.part("head", ell(0.08, 0.07, 0.06, 0, 0.03, 0.085), look.hair);
  // limbs
  for (const s of ["L", "R"]) {
    b.part("arm" + s, cap(0.058 * f, 0.2, 0, -0.14, 0), coat);
    b.part("fore" + s, cap(0.047 * f, 0.18, 0, -0.13, 0), toy ? coat : look.shirt);
    b.part("fore" + s, cyl(0.056 * f, 0.056 * f, 0.05, 0, -0.03, 0, 8), coat);
    b.part("hand" + s, ell(0.042, 0.05, 0.03, 0, -0.04, 0.01, 8), toy ? 0xe4d7c3 : look.skin);
    b.part("hand" + s, ell(0.036, 0.034, 0.026, 0, -0.085, 0.014, 8), toy ? 0xe4d7c3 : look.skin);
    b.part("hand" + s, rot(cap(0.013, 0.04, 0, 0, 0, 5), 0, 0, s === "L" ? -0.7 : 0.7).translate(s === "L" ? -0.04 : 0.04, -0.045, 0.02), toy ? 0xe4d7c3 : look.skin);
    b.part("shin" + s, cyl(0.074 * f, 0.07 * f, 0.035, 0, -0.185, 0, 10), new THREE.Color(look.boots).multiplyScalar(1.35).getHex());
    b.part("foot" + s, box(0.1, 0.022, 0.23, 0, -0.04, 0.05), new THREE.Color(look.boots).multiplyScalar(0.55).getHex());
    b.part("thigh" + s, cap(0.078 * f, 0.3, 0, -0.22, 0), look.trousers);
    b.part("shin" + s, cap(0.06 * f, 0.18, 0, -0.14, 0), look.trousers);
    b.part("shin" + s, cyl(0.065 * f, 0.07 * f, 0.24, 0, -0.3, 0, 10), look.boots);
    b.part("foot" + s, ell(0.055, 0.045, 0.12, 0, 0.0, 0.05, 8), look.boots);
  }
  if (look.kit) {
    const ar = look.armour ?? {};
    const leather = 0x4a3020;
    const dark = 0x2e1e14;
    const brass = 0xb08a4a;
    const cloth = new THREE.Color(coat).multiplyScalar(0.78).getHex();
    if (!ar.chest) {
      // a short shoulder mantle with a rolled collar and a clasp
      b.part("chest", cyl(0.13 * f, 0.26 * f, 0.15, 0, 0.115, -0.005, 12, true), cloth);
      b.part("chest", ell(0.12 * f, 0.045, 0.1, 0, 0.2, -0.02), cloth);
      b.part("chest", ell(0.02, 0.02, 0.012, 0, 0.165, 0.135), brass);
      // satchel strap across the chest, the satchel on the hip
      b.part("chest", rot(box(0.035, 0.52, 0.016, 0, 0, 0), 0, 0, 0.72).translate(0, 0.0, 0.132), leather);
      b.part("chest", rot(box(0.035, 0.52, 0.016, 0, 0, 0), 0, 0, -0.72).translate(0, 0.0, -0.132), leather);
      b.part("chest", box(0.04, 0.03, 0.02, -0.06, -0.06, 0.14), brass);
    }
    b.part("hips", box(0.13, 0.15, 0.07, 0.2 * f, -0.02, -0.03), leather);
    b.part("hips", box(0.135, 0.06, 0.075, 0.2 * f, 0.04, -0.03), dark);
    b.part("hips", box(0.02, 0.03, 0.01, 0.2 * f, 0.02, 0.012), brass);
    // belt pouch, a rolled blanket across the small of the back, a wider buckle
    b.part("hips", box(0.07, 0.08, 0.05, -0.13 * f, 0.02, 0.13), leather);
    b.part("hips", box(0.075, 0.03, 0.055, -0.13 * f, 0.055, 0.13), dark);
    b.part("hips", rot(cyl(0.05, 0.05, 0.32 * f, 0, 0, 0, 8), 0, 0, Math.PI / 2).translate(0, 0.1, -0.17), 0x6a5a40);
    for (const sx of [1, -1]) b.part("hips", rot(cyl(0.053, 0.053, 0.02, 0, 0, 0, 8), 0, 0, Math.PI / 2).translate(sx * 0.1 * f, 0.1, -0.17), dark);
    b.part("hips", box(0.075, 0.06, 0.02, 0, 0.08, 0.183 * f), brass);
    for (const sd of ["L", "R"]) {
      if (!ar.hands) {
        // laced bracers
        b.part("fore" + sd, cyl(0.055 * f, 0.049 * f, 0.13, 0, -0.16, 0, 8), leather);
        b.part("fore" + sd, cyl(0.058 * f, 0.058 * f, 0.016, 0, -0.105, 0, 8), dark);
        b.part("fore" + sd, cyl(0.052 * f, 0.052 * f, 0.016, 0, -0.215, 0, 8), dark);
      }
      if (!ar.legs) {
        // knee wraps and a thigh strap
        b.part("shin" + sd, cyl(0.07 * f, 0.066 * f, 0.07, 0, -0.03, 0, 8), 0x5a4a38);
        b.part("thigh" + sd, cyl(0.082 * f, 0.08 * f, 0.022, 0, -0.2, 0, 8), dark);
      }
      if (!ar.feet) {
        // turned boot cuffs and a strap over the instep
        b.part("shin" + sd, cyl(0.079 * f, 0.073 * f, 0.05, 0, -0.2, 0, 10), 0x4a3828);
        b.part("foot" + sd, box(0.115, 0.02, 0.03, 0, 0.02, 0.03), dark);
      }
    }
  }
  const a0 = b.parts.length;
  if (look.armour) armourParts(b, look.armour, f);
  if (look.soldier) soldierParts(b, look.soldier, f, hs, look);
  // build() bakes the parts in place, so the kept copy is taken first
  let kept = look.keepArmour ? b.parts.slice(a0).map((p) => ({ bone: p.bone, geo: p.geo.clone(), color: p.color.clone(), metal: p.metal })) : undefined;
  if (kept && look.armour && !look.soldier) kept = fitSteel(look.armour, f) ?? kept;
  const height = (look.height ?? HUMAN_BASE_HEIGHT) / HUMAN_BASE_HEIGHT;
  const rig = b.build(charMat, HUMAN_BASE_HEIGHT * height);
  if (kept) {
    rig.armour = kept;
    rig.armourCode = JSON.stringify({
      armour: look.armour ?? null,
      frame: f,
      headScale: hs,
      height: look.height ?? HUMAN_BASE_HEIGHT,
    });
  }
  rig.group.scale.setScalar(height);
  for (const s of ["L", "R"]) {
    const grip = new THREE.Group();
    grip.position.set(0, -0.06, 0.01);
    grip.rotation.x = Math.PI / 2;
    rig.bones["hand" + s].add(grip);
    rig.sockets["grip" + s] = grip;
  }
  const back = new THREE.Group();
  back.position.set(0, 0.05, -0.16);
  rig.bones.chest.add(back);
  rig.sockets.back = back;
  return rig;
}

/**
 * Phase 1's grounded human base. It keeps the existing socket and bone names so
 * mobs, weapons, remotes and combat poses remain compatible, while using a
 * smaller head, longer lower body and a cheap distant proxy for crowd safety.
 */
export function buildRealisticHuman(look: HumanLook): Rig {
  const rig = buildHuman({
    ...look,
    headScale: Math.min(look.headScale ?? 1, 0.92),
    frame: look.frame ?? 1,
    height: look.height ?? HUMAN_BASE_HEIGHT,
    face: look.face === "toy" ? undefined : look.face,
  });
  const high = rig.mesh;
  const lod = new THREE.LOD();
  high.parent?.remove(high);
  lod.addLevel(high, 0);
  const low = new THREE.Group();
  const lowMat = surface({ color: 0x777064 });
  const lowParts = [
    [new THREE.CapsuleGeometry(0.22, 0.58, 2, 6), 0, 0.92, 0],
    [new THREE.SphereGeometry(0.14, 6, 4), 0, 1.62, 0],
    // legs stand on the ground: capsule half-height is 0.62/2 + 0.07 = 0.38,
    // so the centre sits at 0.38 (was 0.48, floating 0.10 at 12 m+)
    [new THREE.CapsuleGeometry(0.07, 0.62, 2, 5), 0.12, 0.38, 0],
    [new THREE.CapsuleGeometry(0.07, 0.62, 2, 5), -0.12, 0.38, 0],
  ] as const;
  for (const [geo, x, y, z] of lowParts) {
    const part = new THREE.Mesh(geo, lowMat);
    part.position.set(x, y, z);
    part.castShadow = true;
    low.add(part);
  }
  lod.addLevel(low, 12);
  // far proxy: a 1.7 m box centred on the ground, not on the group origin
  // (was centred at 0, sinking 0.85 into the terrain at 28 m+)
  const far = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.7, 0.25), lowMat);
  far.position.y = 0.85;
  lod.addLevel(far, 28);
  lod.name = "human-lod";
  rig.group.add(lod);
  return rig;
}

/** The sole is a plate SOLE_THICK deep under the shoe, in the boot's colour darkened to SOLE_SHADE. */
export const SOLE_THICK = 0.012, SOLE_SHADE = 0.45;
/** The sole's footprint, heel to toe along the foot bone: [across, along]. */
const SOLE_OUTLINE = [[-0.034, -0.021], [0.034, -0.021], [0.047, 0.06], [0.028, 0.146], [-0.028, 0.146], [-0.047, 0.06]] as const;

/**
 * The kept copy for the skinned hero (and other players in that skin) when they wear steel: those slots are plate
 * fitted to that body. This rig's own body is built wider and square, so it keeps the shapes below.
 */
function fitSteel(a: ArmourLook, f: number): Rig["armour"] {
  const slots = (Object.keys(a) as (keyof ArmourLook)[]).filter((slot) => a[slot] === "steel");
  if (!slots.length) return undefined;
  const rest = { ...a };
  const parts: NonNullable<Rig["armour"]> = [];
  const put: Pick<RigBuilder, "part"> = { part: (bone, geo, color, metal = false) => void parts.push({ bone, geo, color: new THREE.Color(color), metal }) };
  for (const slot of slots) {
    delete rest[slot];
    for (const p of steelParts(slot)) put.part(p.bone, p.geo, p.color, p.metal);
  }
  armourParts(put, rest, f);
  return parts;
}

/** Armour as rigid parts of the body mesh: each piece sits just outside what it covers. */
function armourParts(b: Pick<RigBuilder, "part">, a: ArmourLook, f: number) {
  // iron is left matte: fully metallic with nothing to reflect, it rendered near black. Steel is the shiny step up.
  const metalFor = (style: ArmourStyle) => style === "steel" || style === "bk" || style === "grave";
  // the two late plate sets share their greaves, gauntlets and sabatons
  const heavy = (style: ArmourStyle) => style === "bk" || style === "grave";
  const CLOTH = 0x1e1b1c; // the black cloth under grave iron
  const spike = (bone: string, r: number, h: number, color: number, x: number, y: number, z: number, roll: number) =>
    add(bone, closedLathe([[0, 0], [r, 0], [r * 0.6, h * 0.45], [0, h], [0, 0]], 5).rotateZ(roll).translate(x, y, z), color, false);
  const add = (bone: string, geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, metal = false) => b.part(bone, geo, color, metal);
  const band = (bone: string, bottom: number, top: number, height: number, y: number, zScale: number, color: number, metal: boolean, segments = 10) => {
    const lo = y - height / 2, hi = y + height / 2;
    add(bone, closedLathe([[0, lo], [bottom, lo], [top, hi], [0, hi], [0, lo]], segments, zScale), color, metal);
  };
  const panel = (
    bone: string,
    outline: readonly (readonly [number, number])[],
    color: number,
    metal: boolean,
    x: number,
    y: number,
    z: number,
    thickness = 0.006,
    bow = 0.008,
    yaw = 0,
    roll = 0,
  ) => {
    const geo = curvedPlate(outline, thickness, 0, bow);
    geo.rotateZ(roll).rotateY(yaw).translate(x, y, z);
    add(bone, geo, color, metal);
  };
  const headZ = -0.033;
  const openArc = { start: Math.PI * 0.36, length: Math.PI * 2 - Math.PI * 0.72 };
  const crownProfile: [number, number][] = [
    [0, 0.183], [0.024, 0.18], [0.05, 0.168], [0.075, 0.155], [0.098, 0.144],
    [0.102, 0.14], [0.098, 0.147], [0.08, 0.157], [0.055, 0.171], [0.027, 0.18],
    [0, 0.183],
  ];
  const sideProfile: ShellRing[] = [
    { y: -0.012, rx: 0.102, rz: 0.118 },
    { y: 0.025, rx: 0.102, rz: 0.118 },
    { y: 0.075, rx: 0.102, rz: 0.118 },
    { y: 0.12, rx: 0.097, rz: 0.11 },
    { y: 0.145, rx: 0.075, rz: 0.086 },
    { y: 0.17, rx: 0.045, rz: 0.05 },
    { y: 0.183, rx: 0, rz: 0 },
  ];
  const openCap = (segments: number, color: number, metal: boolean) => {
    const capGeo = closedLathe(crownProfile, segments, 1.15).translate(0, 0, headZ);
    add("head", capGeo, color, metal);
    const sides = arcShell(sideProfile, openArc.start, openArc.length, 10, 0.006, headZ);
    add("head", sides, color, metal);
  };
  if (a.head) {
    const c = ARM_COL[a.head], metal = metalFor(a.head);
    switch (a.head) {
      case "leather":
        openCap(24, c.base, metal);
        break;
      case "iron":
        openCap(14, c.base, metal);
        panel("head", [[-0.096, -0.006], [-0.09, 0.006], [0.09, 0.006], [0.096, -0.006], [0.082, -0.012], [-0.082, -0.012]], c.trim, metal, 0, 0.14, 0.082, 0.006, 0.008);
        panel("head", [[-0.014, 0.13], [0.014, 0.13], [0.01, 0.045], [0, 0.015], [-0.01, 0.045]], c.trim, metal, 0, 0, 0.095, 0.007, 0.008);
        break;
      case "steel":
        openCap(14, c.base, metal);
        for (const side of [-1, 1]) {
          panel("head", [[-0.026, -0.052], [-0.018, -0.08], [0.015, -0.088], [0.032, -0.048], [0.026, 0.025], [0, 0.05], [-0.025, 0.025]], c.base, metal, side * 0.079, 0.065, 0.045, 0.006, 0.008, side * -0.28);
        }
        panel("head", [[-0.014, -0.022], [-0.01, 0.012], [0, 0.048], [0.01, 0.012], [0.014, -0.022], [0, -0.033]], c.accent, metal, 0, 0.155, -0.026, 0.006, 0.006);
        band("neck", 0.098, 0.106, 0.024, -0.012, 1.05, c.trim, metal, 12);
        band("neck", 0.086, 0.094, 0.022, -0.047, 1.05, c.base, metal, 12);
        break;
      case "hound": {
        const helm = closedLathe([
          [0, 0.18], [0.03, 0.177], [0.065, 0.16], [0.094, 0.132], [0.108, 0.09],
          [0.106, 0.035], [0.096, -0.006], [0, -0.006], [0, 0.18],
        ], 18, 1.16).translate(0, 0, headZ);
        add("head", helm, c.base, metal);
        panel("head", [[-0.086, -0.01], [-0.08, 0.012], [-0.05, 0.024], [0, 0.03], [0.05, 0.024], [0.08, 0.012], [0.086, -0.01]], c.trim, metal, 0, 0.115, 0.082, 0.008, 0.01);
        break;
      }
      case "bk": {
        const great = arcShell([
          { y: -0.008, rx: 0.098, rz: 0.112 },
          { y: 0.035, rx: 0.104, rz: 0.118 },
          { y: 0.095, rx: 0.103, rz: 0.116 },
          { y: 0.14, rx: 0.087, rz: 0.098 },
          { y: 0.17, rx: 0.047, rz: 0.054 },
          { y: 0.184, rx: 0, rz: 0 },
        ], openArc.start, openArc.length, 10, 0.008, headZ);
        add("head", great, c.base, metal);
        panel("head", [[-0.088, -0.045], [-0.082, 0.022], [-0.058, 0.045], [0.058, 0.045], [0.082, 0.022], [0.088, -0.045]], c.base, metal, 0, 0.14, 0.082, 0.008, 0.008);
        panel("head", [[-0.07, -0.06], [-0.062, 0.035], [0.062, 0.035], [0.07, -0.06], [0.052, -0.095], [-0.052, -0.095]], c.base, metal, 0, 0.05, 0.082, 0.008, 0.008);
        panel("head", [[-0.008, -0.014], [0.008, -0.014], [0.008, 0.014], [-0.008, 0.014]], c.accent, metal, 0, 0.15, 0.091, 0.004, 0.004);
        panel("head", [[-0.03, -0.006], [0.03, -0.006], [0.03, 0.006], [-0.03, 0.006]], c.accent, metal, 0, 0.143, 0.092, 0.004, 0.004);
        break;
      }
      case "grave": {
        // closed all round, with a narrow slit: no face, unlike every helm below it
        add("head", closedLathe([
          [0, 0.215], [0.028, 0.205], [0.07, 0.17], [0.1, 0.13], [0.11, 0.07],
          [0.108, 0.0], [0.1, -0.045], [0, -0.045], [0, 0.215],
        ], 12, 1.18).translate(0, 0, headZ), c.base, metal);
        panel("head", [[-0.075, -0.007], [0.075, -0.007], [0.075, 0.007], [-0.075, 0.007]], 0x0a0c0b, false, 0, 0.082, 0.1, 0.008, 0.012);
        panel("head", [[-0.011, -0.05], [0.011, -0.05], [0.008, 0.075], [0, 0.09], [-0.008, 0.075]], c.trim, false, 0, 0.13, 0.082, 0.012, 0.004);
        for (const side of [-1, 1]) spike("head", 0.022, 0.12, c.trim, side * 0.09, 0.12, headZ, side * -0.75);
        break;
      }
    }
  }
  if (a.chest) {
    const c = ARM_COL[a.chest], metal = metalFor(a.chest);
    // a waist band on the spine bone: the chest plate (spine2) and the hip skirt (hips) leave the hero's belly and
    // quiver straps uncovered between them (y 1.13 to 1.31 on the hero), which showed through as a band of cloth
    band("spine", 0.226, 0.214, 0.2, 0.12, 1.06, a.chest === "grave" ? c.base : c.trim, metal, 14); // grave: bone there would swallow the ribs
    if (a.chest === "bk") band("spine", 0.234, 0.23, 0.035, 0.045, 1.06, c.accent, true, 14);
    if (a.chest === "grave") band("spine", 0.234, 0.23, 0.045, 0.045, 1.06, CLOTH, false, 14);
    const torso = closedLathe([
      [0, 0.22], [0.055, 0.215], [0.12, 0.195], [0.17, 0.15], [0.202, 0.08],
      [0.196, -0.025], [0.165, -0.12], [0.15, -0.2], [0.12, -0.27], [0, -0.27], [0, 0.22],
    ], 14, 0.66).translate(0, 0, 0.004);
    add("chest", torso, c.base, metal);
    panel("chest", [[-0.02, -0.14], [0.015, -0.14], [0.17, 0.15], [0.13, 0.16]], c.trim, metal, 0, 0, 0.136, 0.005, 0.004);
    panel("chest", [[-0.17, -0.14], [-0.13, -0.16], [0.02, 0.14], [-0.015, 0.14]], c.trim, metal, 0, 0, 0.136, 0.005, 0.004);
    if (a.chest === "leather" || a.chest === "iron" || a.chest === "steel") {
      for (const side of [-1, 1]) {
        const layered = a.chest === "leather";
        panel("chest", [[-0.075, -0.045], [-0.052, 0.04], [-0.015, 0.072], [0.04, 0.05], [0.078, -0.025], [0.045, -0.075], [-0.02, -0.07]], layered ? c.base : c.trim, metal, side * 0.145 * f, 0.14, 0.083, 0.009, 0.012, side * -0.2);
        if (layered) panel("chest", [[-0.06, -0.02], [-0.04, 0.035], [-0.01, 0.05], [0.04, 0.026], [0.06, -0.026], [0.025, -0.055], [-0.025, -0.05]], c.trim, false, side * 0.175 * f, 0.11, 0.09, 0.007, 0.01, side * -0.3);
      }
    } else if (a.chest === "hound") {
      band("neck", 0.105, 0.13, 0.08, -0.01, 0.95, c.accent, false, 10);
    } else if (a.chest === "grave") {
      // bone ribs over the breast, and a bone spike on each shoulder
      for (const [y, w] of [[0.13, 0.15], [0.06, 0.135], [-0.01, 0.115]] as const) {
        panel("chest", [[-w, -0.004], [-w, 0.02], [0, -0.006], [w, 0.02], [w, -0.004], [0, -0.03]], c.trim, false, 0, y, 0.146, 0.008, 0.012);
      }
      band("neck", 0.1, 0.12, 0.05, -0.012, 1, c.base, true, 10);
      for (const side of [-1, 1]) {
        panel("chest", [[-0.09, -0.035], [-0.065, 0.04], [-0.025, 0.075], [0.04, 0.055], [0.092, -0.02], [0.05, -0.075], [-0.025, -0.07]], c.base, true, side * 0.17 * f, 0.15, 0.085, 0.012, 0.014, side * -0.28);
        for (const [x, h] of [[0.185, 0.13], [0.24, 0.09]] as const) spike("chest", 0.026, h, c.trim, side * x * f, 0.19, 0.03, side * -0.55);
      }
    } else {
      for (const side of [-1, 1]) {
        panel("chest", [[-0.09, -0.035], [-0.065, 0.04], [-0.025, 0.075], [0.04, 0.055], [0.092, -0.02], [0.05, -0.075], [-0.025, -0.07]], c.base, true, side * 0.16 * f, 0.145, 0.085, 0.01, 0.014, side * -0.28);
        panel("chest", [[-0.075, -0.01], [-0.05, 0.045], [-0.018, 0.06], [0.04, 0.04], [0.07, -0.015], [0.04, -0.05], [-0.02, -0.05]], c.accent, true, side * 0.172 * f, 0.18, 0.092, 0.004, 0.008, side * -0.28);
      }
    }
    for (const side of ["L", "R"]) {
      const sleeveStyle = a.chest;
      const sleeve = closedLathe([
        [0, -0.29], [0.045, -0.29], [0.058, -0.25], [0.062, -0.12], [0.058, 0.02], [0.052, 0.06], [0, 0.06], [0, -0.29],
      ], 8, 1.1);
      const sleeveMetal = metalFor(sleeveStyle);
      add("arm" + side, sleeve, sleeveStyle === "iron" ? c.trim : c.base, sleeveMetal);
      if (sleeveStyle === "hound") band("arm" + side, 0.052, 0.061, 0.035, -0.06, 1.1, c.accent, false, 8);
    }
  }
  if (a.legs) {
    const c = ARM_COL[a.legs], metal = metalFor(a.legs);
    const skirt = closedLathe([
      [0, 0.13], [0.15 * f, 0.13], [0.18 * f, 0.08], [0.2 * f, -0.08],
      [0.215 * f, -0.2], [0, -0.2], [0, 0.08],
    ], 12, 0.78);
    add("hips", skirt, c.base, metal);
    for (const side of ["L", "R"]) {
      const thigh = closedLathe([
        [0, 0.005], [0.073 * f, 0.005], [0.092 * f, -0.045], [0.088 * f, -0.22],
        [0.07 * f, -0.32], [0, -0.32], [0, 0.005],
      ], 8, 1.15);
      add("thigh" + side, thigh, c.base, metal);
      if (a.legs === "steel" || heavy(a.legs)) {
        const greave = closedLathe([
          [0, 0.135], [0.052, 0.135], [0.064, 0.015], [0.064, -0.09], [0.057, -0.22],
          [0.045, -0.32], [0.038, -0.34], [0, -0.34], [0, 0.135],
        ], 10, 1.14).translate(0, 0, 0.09);
        add("shin" + side, greave, c.base, true);
        if (a.legs === "steel") {
          for (const z of [0.0, 0.095]) panel("hips", [[-0.055, -0.14], [-0.045, 0.025], [0.045, 0.025], [0.055, -0.14], [0.035, -0.2], [-0.035, -0.2]], c.trim, true, side === "L" ? 0.19 * f : -0.19 * f, -0.1, z + 0.11, 0.006, 0.008);
        } else if (a.legs === "grave") {
          // no side plates: a split black tabard, front and back, over the short skirt
          if (side === "L") for (const z of [0.168, -0.13]) panel("hips", [[-0.062, -0.25], [-0.075, 0.06], [0.075, 0.06], [0.062, -0.25], [0.02, -0.21], [0, -0.26], [-0.02, -0.21]], CLOTH, false, 0, -0.02, z, 0.006, 0.006);
        } else {
          panel("hips", [[-0.06, -0.17], [-0.045, 0.025], [0.045, 0.025], [0.06, -0.17], [0.04, -0.23], [-0.04, -0.23]], c.trim, true, side === "L" ? 0.19 * f : -0.19 * f, -0.07, 0.18, 0.008, 0.01);
        }
      } else {
        // the lower leg, below the short skirt: an iron greave, or the leggings' own cloth gathered into the boot
        add("shin" + side, closedLathe([
          [0, 0.02], [0.056 * f, 0.02], [0.062 * f, -0.08], [0.048 * f, -0.26], [0.042 * f, -0.33], [0, -0.33], [0, 0.02],
        ], 8, 1.12), a.legs === "iron" ? c.trim : c.base, metal);
      }
      if (a.legs === "iron") {
        panel("shin" + side, [[-0.052, -0.025], [-0.04, 0.035], [0.04, 0.035], [0.052, -0.025], [0.035, -0.09], [-0.035, -0.09]], c.trim, true, 0, -0.02, 0.095, 0.006, 0.007);
      }
    }
  }
  if (a.hands) {
    const c = ARM_COL[a.hands];
    const gloveColor = a.hands === "iron" ? ARM_COL.leather.base : c.base;
    for (const side of ["L", "R"]) {
      const cuffMetal = metalFor(a.hands);
      band("fore" + side, 0.059 / 1.12, 0.071 / 1.12, 0.12, -0.245, 1, c.trim, cuffMetal, 8);
      if (a.hands === "hound") band("fore" + side, 0.062 / 1.12, 0.073 / 1.12, 0.027, -0.202, 1, c.accent, false, 8);
      const glove = closedLathe([
        [0, 0.005], [0.027, -0.005], [0.042, -0.03], [0.042, -0.075], [0.038, -0.123], [0, -0.128],
      ], 8, 1.35).scale(1, 0.98, 1);
      add("hand" + side, glove, gloveColor, false);
      // the thumb: a short closed finger leaving the palm edge, outward and down, mirrored between the hands
      const sx = side === "L" ? 1 : -1;
      const thumb = closedLathe([
        [0, 0.004], [0.0135, -0.004], [0.0115, -0.042], [0, -0.049],
      ], 5).rotateZ(sx * 0.45).translate(sx * 0.035, -0.044, 0.012);
      add("hand" + side, thumb, gloveColor, false);
      if (a.hands === "iron") {
        panel("fore" + side, [[-0.046, -0.045], [-0.035, 0.02], [0.035, 0.02], [0.046, -0.045], [0.03, -0.065], [-0.03, -0.065]], c.base, true, 0, -0.245, 0.044, 0.005, 0.007);
      }
      if (a.hands === "steel" || heavy(a.hands)) {
        panel("hand" + side, [[-0.03, -0.025], [0, 0.008], [0.03, -0.025], [0.02, -0.058], [-0.02, -0.058]], c.trim, true, 0, -0.04, 0.036, 0.003, 0.003);
        for (const x of [-0.022, 0, 0.022]) {
          panel("hand" + side, [[-0.009, -0.012], [0.009, -0.012], [0, 0.012]], c.base, true, x, -0.092, 0.038, 0.002, 0.002);
        }
        if (heavy(a.hands)) panel("hand" + side, [[-0.018, -0.006], [0, 0.008], [0.018, -0.006]], c.accent, true, 0, -0.035, 0.041, 0.002, 0.002);
      }
    }
  }
  if (a.feet) {
    const c = ARM_COL[a.feet];
    const bootColor = a.feet === "iron" ? ARM_COL.leather.base : c.base;
    for (const side of ["L", "R"]) {
      if (a.feet !== "steel" && !heavy(a.feet)) {
        const shaft = closedLathe([
          [0, -0.36], [0.043, -0.36], [0.05, -0.31], [0.058, -0.16], [0.065, -0.045],
          [0.071, 0.025], [0.064, 0.045], [0.054, 0.02], [0.05, -0.19], [0.043, -0.32], [0, -0.36],
        ], 10, 1.14).translate(0, 0, 0.03);
        add("shin" + side, shaft, bootColor, false);
        band("shin" + side, 0.062 / 1.12, 0.071 / 1.12, 0.022, 0.025, 1.14, c.trim, a.feet === "iron", 10);
      }
      const shoe = closedLathe([
        [0, -0.023], [0.052, 0.002], [0.055, 0.05], [0.05, 0.103], [0.027, 0.148], [0, -0.023],
      ], 8, 1.25).rotateX(Math.PI / 2).translate(0, -0.035, 0);
      const shoeMetal = a.feet === "steel" || heavy(a.feet);
      add("foot" + side, shoe, bootColor, shoeMetal);
      // the sole: a flat welt under the shoe, wider than the rounded underside it sits against and in a darker
      // leather, so the boot reads against the ground. It ends where the shoe ends: the feet stand as before.
      shoe.computeBoundingBox();
      const sole = curvedPlate(SOLE_OUTLINE, SOLE_THICK, 0, 0).rotateX(Math.PI / 2).translate(0, shoe.boundingBox!.min.y, 0);
      add("foot" + side, sole, new THREE.Color(bootColor).multiplyScalar(SOLE_SHADE).getHex(), false);
      if (a.feet === "iron") {
        panel("shin" + side, [[-0.05, -0.11], [-0.04, 0.04], [0.04, 0.04], [0.05, -0.11], [0.033, -0.17], [-0.033, -0.17]], c.trim, true, 0, -0.14, 0.098, 0.006, 0.008);
      }
      if (a.feet === "hound") band("shin" + side, 0.065, 0.075, 0.035, 0.025, 1.14, c.accent, false, 8);
      if (shoeMetal) {
        for (const [z, width] of [[0, 0.048], [0.06, 0.044], [0.115, 0.032]] as const) {
          const plate = curvedPlate([[-width, -0.014], [-width * 0.82, 0.014], [width * 0.82, 0.014], [width, -0.014]], 0.004, 0, 0.004);
          plate.rotateX(Math.PI / 2).translate(0, 0.064, z + 0.015);
          add("foot" + side, plate, c.base, true);
        }
        if (heavy(a.feet)) {
          const gilt = curvedPlate([[-0.015, -0.008], [0, 0.014], [0.015, -0.008]], 0.003, 0, 0.003);
          gilt.rotateX(Math.PI / 2).translate(0, 0.069, 0.157);
          add("foot" + side, gilt, c.accent, true);
        }
      }
    }
  }
}

/**
 * GX-D04 soldier kits: licence-free procedural parts, every piece rigidly bound to a bone so a
 * soldier stays one skinned mesh and one draw call. Colours come from the look (tabard = `coat`,
 * leather = `belt`) so one kit serves every faction.
 */
function soldierParts(b: RigBuilder, kind: SoldierKind, f: number, hs: number, look: HumanLook) {
  const tabard = look.coat;
  const leather = look.belt ?? 0x4a3524;
  const steel = 0x9aa0a8;
  const dark = 0x232326;
  const brass = 0xa07e36;
  const H = 0.118 * hs;
  if (kind === "footman") {
    // tabard front and back over the mail, a gorget, a belt-hung scabbard and a round shield on the left forearm
    b.part("hips", at(rot(box(0.24 * f, 0.5, 0.02), 0.08, 0, 0), 0, -0.24, 0.285 * f), tabard);
    b.part("hips", at(rot(box(0.24 * f, 0.5, 0.02), -0.08, 0, 0), 0, -0.24, -0.285 * f), tabard);
    b.part("chest", box(0.26 * f, 0.34, 0.02, 0, 0.06, 0.165), tabard);
    b.part("chest", box(0.26 * f, 0.016, 0.022, 0, 0.18, 0.167), brass);
    b.part("neck", cyl(0.14, 0.12, 0.08, 0, -0.02, 0, 10, true), steel);
    b.part("hips", at(rot(box(0.05, 0.7, 0.03), 0, 0, 0.3), -0.26 * f, -0.22, -0.02), leather);
    b.part("hips", at(rot(box(0.035, 0.04, 0.05), 0, 0, 0.3), -0.18 * f, 0.1, 0), brass);
    b.part("foreL", at(rot(cyl(0.2, 0.2, 0.035, 0, 0, 0, 16), Math.PI / 2, 0, 0), 0.02, -0.14, 0.13), leather);
    b.part("foreL", at(rot(cyl(0.2, 0.2, 0.02, 0, 0, 0, 16), Math.PI / 2, 0, 0), 0.02, -0.14, 0.15), tabard);
    b.part("foreL", at(rot(cyl(0.05, 0.05, 0.03, 0, 0, 0, 8), Math.PI / 2, 0, 0), 0.02, -0.14, 0.165), steel);
  } else if (kind === "archer") {
    // quiver and fletching across the back, a bracer, a cowl and a hip pouch
    b.part("chest", at(rot(cyl(0.05, 0.06, 0.5, 0, 0, 0, 8), 0.12, 0, 0.35), 0.1 * f, 0.12, -0.17), leather);
    for (const dx of [-0.02, 0.0, 0.02]) b.part("chest", at(rot(cone(0.018, 0.1, 0, 0, 0, 5), 0.12, 0, 0.35), 0.17 * f + dx, 0.4, -0.19), 0xd8d0b8);
    b.part("chest", at(rot(box(0.045, 0.62, 0.012), 0, 0, -0.62), 0, 0.05, -0.148), leather);
    b.part("foreL", cyl(0.06 * f, 0.068 * f, 0.15, 0, -0.18, 0, 8), leather);
    b.part("foreL", box(0.1, 0.018, 0.05, 0, -0.12, 0.02), dark);
    b.part("neck", cyl(0.15, 0.11, 0.1, 0, 0.0, 0, 10, true), tabard);
    b.part("head", at(rot(cone(H * 1.2, 0.17 * hs, 0, 0, 0, 8), -0.5, 0, 0), 0, 0.2 * hs, -0.12 * hs), tabard);
    b.part("hips", box(0.11, 0.12, 0.07, 0.22 * f, 0.0, 0.05), leather);
  } else {
    // black-plate knight: long surcoat in two panels, heavy pauldrons with ridges, couters, a plumed crest, a cape-clasp gorget
    b.part("hips", at(rot(box(0.24 * f, 0.62, 0.02), 0.06, 0, 0), 0, -0.3, 0.29 * f), tabard);
    b.part("hips", at(rot(box(0.24 * f, 0.62, 0.02), -0.06, 0, 0), 0, -0.3, -0.29 * f), tabard);
    b.part("chest", box(0.28 * f, 0.36, 0.02, 0, 0.06, 0.162), tabard);
    b.part("chest", box(0.12 * f, 0.1, 0.024, 0, 0.1, 0.168), brass);
    b.part("neck", cyl(0.16, 0.13, 0.1, 0, -0.01, 0, 10, true), dark);
    for (const sx of [1, -1]) {
      b.part("chest", at(rot(ell(0.17 * f, 0.1, 0.16, 0, 0, 0), 0, 0, sx * 0.4), sx * 0.24 * f, 0.15, 0), dark);
      b.part("chest", at(rot(box(0.2 * f, 0.016, 0.17), 0, 0, sx * 0.4), sx * 0.25 * f, 0.2, 0), brass);
    }
    for (const s of ["L", "R"]) {
      b.part("fore" + s, ell(0.07 * f, 0.07, 0.07, 0, 0.0, -0.02), dark);
      b.part("arm" + s, cap(0.072 * f, 0.18, 0, -0.14, 0), dark);
      b.part("thigh" + s, ell(0.08 * f, 0.07, 0.09, 0, -0.43, 0.04), dark);
    }
    // a crest running over the helm, fore to aft
    b.part("head", at(rot(box(0.024, 0.14, 0.34), -0.12, 0, 0), 0, 0.36 * hs, -0.02), 0x7a1c1c);
  }
}

// ------------------------------------------------------------ quadrupeds

export type QuadLook = { kind: "wolf" | "deer" | "dog"; fur: number; belly: number; size?: number; antlers?: boolean; collar?: number };

export function buildQuad(look: QuadLook): Rig {
  const b = new RigBuilder();
  const deer = look.kind === "deer";
  const legH = deer ? 0.42 : 0.28;
  const bodyY = deer ? 1.05 : 0.66;
  b.bone("root", null, 0, 0, 0);
  b.bone("body", "root", 0, bodyY, 0);
  b.bone("chest", "body", 0, 0.03, deer ? 0.32 : 0.28);
  b.bone("hips", "body", 0, 0, deer ? -0.3 : -0.28);
  b.bone("neck", "chest", 0, deer ? 0.16 : 0.08, 0.16);
  b.bone("head", "neck", 0, deer ? 0.38 : 0.12, deer ? 0.08 : 0.14);
  b.bone("jaw", "head", 0, -0.04, 0.06);
  b.bone("tail", "hips", 0, 0.06, -0.18);
  b.bone("tail2", "tail", 0, 0, -0.18);
  for (const [s, sx] of [["L", 1], ["R", -1]] as const) {
    b.bone("fu" + s, "chest", sx * 0.11, -0.08, 0.04);
    b.bone("fl" + s, "fu" + s, 0, -legH, 0);
    b.bone("fp" + s, "fl" + s, 0, -legH, 0);
    b.bone("hu" + s, "hips", sx * 0.11, -0.04, -0.02);
    b.bone("hl" + s, "hu" + s, 0, -legH, 0);
    b.bone("hp" + s, "hl" + s, 0, -legH, 0);
  }
  const fur = look.fur;
  const belly = look.belly;
  b.part("body", ell(0.2, 0.2, 0.36, 0, 0, 0), fur);
  b.part("body", ell(0.16, 0.12, 0.3, 0, -0.08, 0), belly);
  b.part("chest", ell(0.21, 0.23, 0.22, 0, 0, 0.02), fur);
  if (!deer) b.part("chest", ell(0.17, 0.2, 0.14, 0, 0.02, 0.1), belly);
  b.part("hips", ell(0.18, 0.19, 0.2, 0, 0.02, 0), fur);
  if (deer) {
    b.part("neck", rot(cap(0.08, 0.36, 0, 0.18, 0.02, 8), 0.35, 0, 0), fur);
    b.part("head", ell(0.085, 0.09, 0.13, 0, 0.0, 0.05), fur);
    b.part("head", ell(0.06, 0.06, 0.1, 0, -0.03, 0.15), belly);
    b.part("head", ell(0.03, 0.06, 0.02, 0.08, 0.08, -0.02), fur);
    b.part("head", ell(0.03, 0.06, 0.02, -0.08, 0.08, -0.02), fur);
    if (look.antlers) {
      for (const sx of [1, -1]) {
        b.part("head", at(rot(cyl(0.012, 0.018, 0.34, 0, 0.17, 0, 5), 0, 0, sx * -0.4), sx * 0.05, 0.06, -0.02), 0xcdbba6);
        b.part("head", at(rot(cyl(0.01, 0.014, 0.18, 0, 0.09, 0, 5), 0.6, 0, sx * -0.9), sx * 0.12, 0.22, -0.02), 0xcdbba6);
      }
    }
  } else {
    b.part("neck", ell(0.14, 0.15, 0.16, 0, 0.02, 0.0), fur);
    b.part("head", ell(0.12, 0.11, 0.13, 0, 0.0, 0.0), fur);
    b.part("head", at(rot(cyl(0.07, 0.035, 0.2, 0, 0, 0, 8), Math.PI / 2, 0, 0), 0, -0.02, 0.17), belly);
    b.part("head", ell(0.03, 0.025, 0.025, 0, 0.0, 0.275), 0x1c1916);
    b.part("jaw", at(rot(cyl(0.05, 0.028, 0.16, 0, 0, 0, 6), Math.PI / 2, 0, 0), 0, -0.02, 0.08), belly);
    const ear = look.kind === "dog" ? ell(0.05, 0.11, 0.03, 0, -0.06, 0) : cone(0.045, 0.12, 0, 0, 0, 5);
    b.part("head", at(ear.clone(), 0.075, 0.12, -0.04), fur);
    b.part("head", at(ear, -0.075, 0.12, -0.04), fur);
    b.part("head", ell(0.022, 0.016, 0.01, 0.055, 0.04, 0.11, 6), look.kind === "wolf" ? 0xc8a040 : 0x2a2018);
    b.part("head", ell(0.022, 0.016, 0.01, -0.055, 0.04, 0.11, 6), look.kind === "wolf" ? 0xc8a040 : 0x2a2018);
    if (look.collar != null) b.part("neck", cyl(0.13, 0.13, 0.05, 0, 0.0, 0.02, 12), look.collar);
  }
  const lr = deer ? 0.035 : 0.05;
  for (const s of ["L", "R"]) {
    b.part("fu" + s, cap(lr * 1.3, legH * 0.7, 0, -legH * 0.5, 0, 6), fur);
    b.part("fl" + s, cap(lr, legH * 0.75, 0, -legH * 0.5, 0, 6), deer ? fur : belly);
    b.part("fp" + s, ell(lr * 1.1, lr * 0.7, lr * 1.6, 0, 0, 0.02, 6), deer ? 0x2a2420 : fur);
    b.part("hu" + s, cap(lr * 1.6, legH * 0.7, 0, -legH * 0.45, 0, 6), fur);
    b.part("hl" + s, cap(lr, legH * 0.75, 0, -legH * 0.5, 0, 6), fur);
    b.part("hp" + s, ell(lr * 1.1, lr * 0.7, lr * 1.6, 0, 0, 0.02, 6), deer ? 0x2a2420 : fur);
  }
  if (deer) b.part("tail", ell(0.05, 0.07, 0.04, 0, 0.0, -0.02), belly);
  else {
    b.part("tail", at(rot(cyl(0.06, 0.05, 0.2, 0, 0, 0, 6), Math.PI / 2 + 0.6, 0, 0), 0, -0.05, -0.08), fur);
    b.part("tail2", at(rot(ell(0.07, 0.07, 0.15, 0, 0, 0, 7), 0.6, 0, 0), 0, -0.1, -0.08), look.kind === "dog" ? fur : belly);
  }
  const size = look.size ?? 1;
  const rig = b.build(charMat, bodyY + 0.3);
  rig.group.scale.setScalar(size);
  return rig;
}

// ------------------------------------------------------------ Cookie

export function buildCookie(): Rig {
  const b = new RigBuilder();
  b.bone("root", null, 0, 0, 0);
  b.bone("body", "root", 0, 0.1, 0);
  b.bone("head", "body", 0, 1.95, 0.05);
  b.bone("beak", "head", 0, -0.02, 0.48);
  b.bone("flipL", "body", 0.78, 1.55, 0);
  b.bone("flipR", "body", -0.78, 1.55, 0);
  b.bone("footL", "root", 0.34, 0.06, 0.2);
  b.bone("footR", "root", -0.34, 0.06, 0.2);
  b.bone("coatL", "body", 0.85, 1.75, 0.1);
  b.bone("coatR", "body", -0.85, 1.75, 0.1);
  b.bone("arm", "body", 0, 1.1, 0.45);
  b.bone("key", "body", 0, 1.3, -0.82);
  const black = 0x22201e;
  const cream = 0xe8dcc6;
  const red = 0x8e2f2f;
  const brass = 0xb5893a;
  b.part("body", ell(0.92, 1.22, 0.84, 0, 1.15, 0, 16), black);
  b.part("body", ell(0.7, 0.98, 0.5, 0, 1.0, 0.4, 14), cream);
  b.part("body", new THREE.CylinderGeometry(0.9, 1.0, 1.15, 18, 1, true, 0.75, Math.PI * 2 - 1.5).translate(0, 1.15, 0), red);
  b.part("body", rot(new THREE.TorusGeometry(0.62, 0.09, 6, 16), Math.PI / 2, 0, 0).translate(0, 1.78, 0), red);
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * 0.2 + (i / 8) * Math.PI * 0.6;
    b.part("body", ell(0.02, 0.5, 0.02, Math.cos(a + Math.PI) * 0.88, 1.1, Math.sin(a + Math.PI) * 0.8), 0x5a1f1c);
  }
  b.part("head", ell(0.56, 0.52, 0.52, 0, 0, 0, 14), black);
  b.part("head", ell(0.4, 0.36, 0.2, 0, -0.05, 0.38, 12), cream);
  for (const sx of [1, -1]) {
    b.part("head", at(rot(cyl(0.11, 0.11, 0.05, 0, 0, 0, 14), Math.PI / 2, 0, 0), sx * 0.2, 0.1, 0.46), 0x111010);
    b.part("head", at(rot(new THREE.TorusGeometry(0.1, 0.018, 5, 14), 0, 0, 0), sx * 0.2, 0.1, 0.49), 0x3a3634);
    for (let k = 0; k < 4; k++) b.part("head", ell(0.016, 0.016, 0.01, sx * 0.2 + (k % 2 ? 0.035 : -0.035), 0.1 + (k < 2 ? 0.035 : -0.035), 0.5, 5), 0x5a5450);
  }
  b.part("head", ell(0.035, 0.035, 0.02, 0.24, 0.15, 0.51, 6), 0xffffff);
  b.part("head", cyl(0.42, 0.4, 0.06, 0, 0.42, 0, 16), black);
  b.part("head", cyl(0.25, 0.27, 0.42, 0, 0.64, 0, 14), black);
  b.part("head", cyl(0.27, 0.27, 0.07, 0, 0.5, 0, 14), red);
  b.part("beak", at(rot(cone(0.14, 0.42, 0, 0, 0, 10), Math.PI / 2, 0, 0), 0, 0, 0.15), brass);
  for (const [s, sx] of [["L", 1], ["R", -1]] as const) {
    b.part("flip" + s, at(rot(ell(0.13, 0.62, 0.32, 0, -0.5, 0, 10), 0, 0, sx * 0.25), sx * 0.08, 0, 0), black);
    b.part("foot" + s, ell(0.22, 0.08, 0.32, 0, 0, 0.12, 10), 0xc28a3a);
    const flap = new THREE.CylinderGeometry(0.92, 1.02, 1.2, 10, 1, true, sx > 0 ? 0 : -0.75, 0.75);
    flap.translate(-sx * 0.85, -0.6, -0.1);
    b.part("coat" + s, flap, red);
    for (let k = 0; k < 3; k++) b.part("coat" + s, ell(0.05, 0.05, 0.03, -sx * 0.62, -0.3 - k * 0.3, 0.86 - k * 0.02, 6), brass);
  }
  for (let i = 0; i < 3; i++) {
    const gear = new THREE.CylinderGeometry(0.3 - i * 0.07, 0.3 - i * 0.07, 0.06, 12);
    rot(gear, Math.PI / 2, 0, 0);
    gear.translate((i - 1) * 0.28, (i % 2) * 0.3 - 0.1, 0.02 * i);
    b.part("arm", gear, brass);
    for (let t = 0; t < 8; t++) {
      const a = (t / 8) * Math.PI * 2;
      const r = 0.31 - i * 0.07;
      b.part("arm", box(0.06, 0.06, 0.06, (i - 1) * 0.28 + Math.cos(a) * r, (i % 2) * 0.3 - 0.1 + Math.sin(a) * r, 0.02 * i), brass);
    }
  }
  b.part("arm", cyl(0.03, 0.03, 1.1, 0, 0, 0.08, 6), 0x8a6a30);
  b.part("key", at(rot(cyl(0.05, 0.05, 0.3, 0, 0, 0, 6), Math.PI / 2, 0, 0), 0, 0, -0.1), brass);
  b.part("key", at(rot(new THREE.TorusGeometry(0.16, 0.04, 6, 12), 0, 0, 0), 0.18, 0, -0.25), brass);
  b.part("key", at(rot(new THREE.TorusGeometry(0.16, 0.04, 6, 12), 0, 0, 0), -0.18, 0, -0.25), brass);
  const rig = b.build(charMat, 3.3);
  const bell = new THREE.Group();
  const bellMesh = new THREE.Mesh(
    new THREE.LatheGeometry([new THREE.Vector2(0.02, 0), new THREE.Vector2(0.1, 0.03), new THREE.Vector2(0.13, 0.2), new THREE.Vector2(0.2, 0.32), new THREE.Vector2(0.0, 0.32)], 12),
    surface({ color: brass, roughness: 0.4, metalness: 0.85 }),
  );
  bellMesh.rotation.x = Math.PI;
  bellMesh.position.y = -0.95;
  bell.add(bellMesh);
  rig.bones.flipR.add(bell);
  rig.sockets.bell = bell;
  rig.bones.arm.scale.setScalar(0.01);
  return rig;
}

// ------------------------------------------------------------ rocking horse

export function buildRockingHorse(): Rig {
  const b = new RigBuilder();
  b.bone("root", null, 0, 0, 0);
  b.bone("body", "root", 0, 0.05, 0);
  b.bone("neck", "body", 0, 1.35, 0.55);
  b.bone("head", "neck", 0, 0.45, 0.15);
  const cream = 0xdcccae;
  const red = 0x8e2f2f;
  const wood = 0x5b4632;
  b.part("body", ell(0.32, 0.3, 0.7, 0, 1.15, 0, 12), cream);
  b.part("body", box(0.5, 0.08, 0.6, 0, 1.45, -0.05), red);
  for (const sx of [1, -1])
    for (const sz of [1, -1]) {
      b.part("body", at(rot(cyl(0.06, 0.07, 0.95, 0, 0, 0, 6), sz * 0.25, 0, sx * -0.12), sx * 0.2, 0.62, sz * 0.48), cream);
      b.part("body", ell(0.08, 0.06, 0.1, sx * 0.28, 0.16, sz * 0.66, 6), 0x2a2420);
    }
  for (const sx of [1, -1]) {
    const rocker = new THREE.TorusGeometry(2.0, 0.06, 5, 20, 0.75);
    rocker.rotateZ(-Math.PI / 2 - 0.375);
    rocker.rotateY(Math.PI / 2);
    rocker.translate(sx * 0.3, 2.1, 0);
    b.part("body", rocker, wood);
  }
  b.part("neck", rot(cap(0.15, 0.4, 0, 0.18, 0, 8), 0.45, 0, 0), cream);
  b.part("neck", box(0.06, 0.55, 0.22, 0, 0.25, -0.12), 0x3c342c);
  b.part("head", ell(0.14, 0.15, 0.32, 0, 0, 0.15, 10), cream);
  b.part("head", ell(0.03, 0.03, 0.02, 0.12, 0.05, 0.2, 6), 0x1c1916);
  b.part("head", ell(0.03, 0.03, 0.02, -0.12, 0.05, 0.2, 6), 0x1c1916);
  b.part("head", cone(0.05, 0.14, 0.07, 0.18, 0.02, 5), cream);
  b.part("head", cone(0.05, 0.14, -0.07, 0.18, 0.02, 5), cream);
  b.part("head", box(0.3, 0.04, 0.04, 0, -0.02, 0.32), red);
  return b.build(charMat, 2.2);
}

// ------------------------------------------------------------ posing

const qa = new THREE.Quaternion();
const ea = new THREE.Euler();
const displayedEuler = new THREE.Euler();

export class Poser {
  private k = 1;
  stagger?: Stagger;
  public rig: Rig;
  constructor(rig: Rig) {
    this.rig = rig;
  }
  begin(dt: number, speed = 14) {
    this.k = 1 - Math.exp(-dt * speed);
    return this;
  }
  set(name: string, x: number, y = 0, z = 0) {
    const b = this.rig.bones[name];
    if (!b) return this;
    qa.setFromEuler(ea.set(x, y, z, "XYZ"));
    b.quaternion.slerp(qa, this.k);
    return this;
  }
  snap(name: string, x: number, y = 0, z = 0) {
    const b = this.rig.bones[name];
    if (b) b.quaternion.setFromEuler(ea.set(x, y, z, "XYZ"));
    return this;
  }
  offset(name: string, x: number, y: number, z: number) {
    const b = this.rig.bones[name];
    const r = this.rig.rest[name];
    if (!b || !r) return this;
    b.position.x += (r.x + x - b.position.x) * this.k;
    b.position.y += (r.y + y - b.position.y) * this.k;
    b.position.z += (r.z + z - b.position.z) * this.k;
    return this;
  }
}

export type HumanAction =
  | "none" | "light1" | "light2" | "light3" | "heavy" | "charge" | "cast" | "gather" | "hammer" | "talk" | "hurt"
  | "dodge" | "dead" | "windup" | "thrust" | "cheer" | "sweep" | "march";

/**
 * GX-D02 extras, all optional so NPCs, remotes, mobs and bosses pose exactly as before:
 * `strikeAt` retimes attacks to the combat hit moment, `style` poses the bow (draw to the cheek, loose) and the staff (raise, bring down), `plant` is the foot-planted thigh swing (rad),
 * `lean`/`bank`/`brake` are the start, stop and turn blends from `stepGait`.
 */
export type HumanPose = { t: number; move: number; phase: number; action: HumanAction; at: number; block: boolean; armed: boolean; strikeAt?: number; style?: "bow" | "staff" | "spear"; /** where the left hand takes hold of what the right one swings, metres up its haft */ two?: number; plant?: number; lean?: number; bank?: number; brake?: number };

const sinE = (x: number) => Math.sin(x * Math.PI);
const ease = (x: number) => x * x * (3 - 2 * x);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Ankle pitch that keeps the sole level while the foot is planted (stance) and toes down in swing. */
function footPitch(thigh: number, shin: number, swingVel: number) {
  const stance = swingVel < 0 ? 1 : 0;
  return stance * (thigh - shin) * 0.8 + (swingVel > 0 ? 0.18 : 0);
}

/**
 * Vertical reach of one posed leg, hips joint to foot bone: the thigh segment
 * (thigh joint -> shin joint) hangs at the thigh angle and the shin segment
 * (shin joint -> foot joint) at the combined thigh+shin angle, both measured
 * from vertical including the hips bone's own pitch (`hipPitch`), which the
 * lean adds on top of the swing. Segment lengths come from the rig's rest
 * pose, so the rule follows any rig built on this bone chain. `thigh`/`shin`
 * are the pose values (the bone rotations applied are -thigh and shin).
 */
function legReach(rest: Record<string, THREE.Vector3>, hipPitch: number, thigh: number, shin: number): number {
  const thighLen = -(rest.shinL?.y ?? -0.44);
  const shinLen = -(rest.footL?.y ?? -0.42);
  return thighLen * Math.cos(hipPitch - thigh) + shinLen * Math.cos(hipPitch - thigh + shin);
}

/**
 * Lowest point of the boot below its foot bone, for a foot pitched `pitch`
 * rad about X in world space. The boot box (centre (0,-0.04,0.05), half
 * extents (0.05,0.011,0.115)) puts its toe (z +0.165) or heel (z -0.065)
 * lowest depending on the pitch sign; the toe ellipsoid is checked too and
 * the lower of the two wins. At rest pitch (-0.1) this is ~0.057, which is
 * why a fixed 0.05 sole drop sinks the feet once the legs swing.
 */
function footDrop(pitch: number): number {
  const c = Math.cos(pitch);
  const s = Math.abs(Math.sin(pitch));
  const toe = Math.sin(pitch) > 0;
  const box = 0.051 * c + (toe ? 0.165 : 0.065) * s;
  const ell = 0.045 * c + (toe ? 0.17 : 0.07) * s;
  return Math.max(box, ell);
}

/**
 * Hips height that plants the lowest foot's sole on the ground (group
 * origin = terrain surface). A swung leg shortens vertically by (1 - cos)
 * of its swing, so hips must dip by exactly that loss or the feet leave the
 * ground — the old `bob` did the opposite, rising at max leg spread, which
 * floated the whole body up to ~0.19 m at a walk and ~0.24 m at a sprint.
 * The other leg is the swing leg: shorter reach, so it lifts off the ground
 * as it should. Only valid upright: dodge (a roll), dead (lying) and cheer
 * (a jump) keep their own hips travel.
 */
function groundedHipsY(p: Poser, hipPitch: number, thighL: number, shinL: number, footL: number, thighR: number, shinR: number, footR: number): number {
  const rest = p.rig.rest;
  const hipY = rest.hips?.y ?? 0.98;
  const thighDrop = -(rest.thighL?.y ?? -0.04);
  // sole height of one leg = hips + (hip height) - reach - foot drop; the
  // leg whose sole hangs lowest sets the hips, the other stays above ground.
  const sole = (t: number, s: number, f: number) => legReach(rest, hipPitch, t, s) + footDrop(hipPitch - t + s + f);
  return Math.max(sole(thighL, shinL, footL), sole(thighR, shinR, footR)) - (hipY - thighDrop);
}

const DOWN = new THREE.Vector3(0, -1, 0), way = new THREE.Vector3(), hang = new THREE.Quaternion(), turned = new THREE.Euler();
/**
 * Astride, for a body worn over this rig that cannot do it by itself (people do: people-skin.ts). After `poseHuman`, over what
 * the legs were given, with `hip` the height of the hips over the group: thighs round the barrel, a hand or both at the reins.
 */
export function astride({ bones, group }: Rig, hip: number) {
  const { armed, action } = group.userData.pose as HumanPose;
  bones.hips.position.y = hip;
  bones.hips.quaternion.identity();
  for (const [side, s] of [["L", 1], ["R", -1]] as const) {
    const thigh = bones[`thigh${side}`].quaternion.setFromUnitVectors(DOWN, way.set(0.62 * s, -0.5, 0.72).normalize());
    hang.setFromUnitVectors(DOWN, way.set(0.05 * s, -1, -0.16).normalize());
    bones[`shin${side}`].quaternion.copy(thigh).invert().multiply(hang);
    bones[`foot${side}`].quaternion.copy(hang).invert();
    if (s < 0 && (armed || action !== "none")) continue;
    bones[`arm${side}`].quaternion.setFromEuler(turned.set(-0.5, 0, 0.12 * s));
    bones[`fore${side}`].quaternion.setFromEuler(turned.set(-0.95, 0, 0));
  }
}

export function poseHuman(p: Poser, pose: HumanPose, dt: number) {
  const { t, move, phase, action, at } = pose;
  { const u = p.rig.group.userData; u.pose = pose; u.posed = (u.posed ?? 0) + dt; } // for the person worn over this rig (people-skin.ts)
  // `plant` marks the player's own hero (on foot): nobody else staggers from a broken guard here
  const stagger = pose.plant === undefined ? undefined : (p.stagger ??= new Stagger());
  stagger?.step(action, at, pose.block, dt);
  stagger?.show(p.rig.group);
  p.begin(dt, action === "dodge" || action.startsWith("light") || action === "heavy" || stagger?.sweep ? 26 : 13);
  const run = Math.min(1, Math.max(0, move - 1) / 0.6);
  const amp = Math.min(1, move) * (0.55 + run * 0.35);
  const sw = Math.sin(phase);
  const sw2 = Math.sin(phase + Math.PI);
  const breathe = Math.sin(t * 1.8) * 0.02;
  // Hips height is set after the switch by groundedHipsY, from the posed leg
  // angles — a fixed bob cannot plant the feet (see there). Actions that leave
  // the ground on purpose (dodge, dead, cheer) still adjust it below.
  let hipsY = 0;
  let lean = run * 0.18 + amp * 0.04;
  let chestY = sw * 0.12 * amp;
  let armLx = -sw * 0.75 * amp;
  let armRx = sw * 0.75 * amp;
  let armLz = 0.08;
  let armRz = -0.08;
  let armRy = 0;
  let foreL = -0.2 - run * 0.9;
  let foreR = -0.2 - run * 0.9;
  let thighL = sw * 0.6 * amp;
  let thighR = sw2 * 0.6 * amp;
  let shinL = Math.max(0, -Math.cos(phase)) * 1.0 * amp + 0.04;
  let shinR = Math.max(0, Math.cos(phase)) * 1.0 * amp + 0.04;
  let headX = -lean * 0.5 + breathe;
  let headY = 0;
  let rootX = 0;
  let rootZ = 0;
  let rootY = 0;
  let hipsX = 0;
  let chestX = breathe;
  let footLift = true;
  if (pose.plant !== undefined && pose.plant > 0 && (action === "none" || action === "charge" || action === "cast")) {
    // foot planting: stride-matched swing, knee bends through the swing (forward) half, sole levelled in stance
    const a = pose.plant;
    thighL = sw * a;
    thighR = sw2 * a;
    const bend = 0.55 + run * 0.6;
    shinL = Math.max(0, Math.cos(phase)) * bend + 0.04;
    shinR = Math.max(0, -Math.cos(phase)) * bend + 0.04;
    footLift = false;
  }
  if (pose.lean) lean += pose.lean;
  if (pose.bank) rootZ += pose.bank;
  if (pose.brake) {
    lean -= pose.brake * 0.14;
    armLx -= pose.brake * 0.25;
    armRx -= pose.brake * 0.25;
  }
  if (pose.armed && move < 0.3 && action === "none") {
    armRx = -0.35;
    foreR = -0.55;
  }
  if (pose.block) {
    armLx = -1.25;
    armLz = 0.45;
    foreL = -1.35;
    chestY += 0.15;
    // a guard about to go: the shield sinks and the shoulders come down over it
    const s = stagger?.strain ?? 0;
    armLx += 0.35 * s;
    chestX += 0.3 * s;
    headX += 0.2 * s;
  }
  if (stagger && stagger.turned >= 0 && action === "none") {
    // a parry: the shield throws the blow up and aside, then the sword is drawn back over the shoulder to answer
    const w = stagger.sweep, r = stagger.ready;
    armRx = lerp(armRx, -2.3, r);
    armRz = lerp(armRz, -0.55, r);
    foreR = lerp(foreR, -0.9, r);
    chestY = lerp(chestY, -0.35, r);
    armLx = lerp(armLx, -1.9, w);
    armLz = lerp(armLz, 1.35, w);
    foreL = lerp(foreL, -0.3, w);
    chestY = lerp(chestY, 0.7, w);
    lean += 0.12 * w;
  }
  // BOW-STAFF-01: a bow is drawn and loosed, a staff is raised and brought down, for every attack-like action
  const styled = !!pose.style && (action.startsWith("light") || action === "heavy" || action === "charge" || action === "cast" || action === "thrust");
  if (styled && pose.style === "bow") {
    // left arm out to the target holding the bow, right hand drawn back to the cheek; release at the hit moment
    const k = swingKeys(at, 0.3, pose.strikeAt);
    const hold = action === "charge" ? 1 : k.w * (1 - k.s * 0.35);
    const rel = action === "charge" ? 0 : k.s;
    armLx = lerp(armLx, -1.55, Math.max(hold, 0.35));
    armLz = lerp(armLz, 0.12, hold);
    foreL = lerp(foreL, -0.05, hold);
    armRx = lerp(armRx, -1.5, hold);
    armRz = lerp(armRz, 0.1, hold);
    foreR = lerp(-0.2, -2.3 + rel * 1.1, hold);
    chestY = lerp(chestY, 0.55, hold);
    headY = lerp(headY, -0.4, hold);
    lean = lerp(lean, 0.03, hold);
    thighL = lerp(thighL, -0.3, hold);
    thighR = lerp(thighR, 0.25, hold);
  } else if (styled && pose.style === "staff") {
    // right hand takes the staff overhead and brings the stone down towards the target
    const k = swingKeys(at, 0.35, pose.strikeAt);
    const hold = action === "charge" ? 1 : k.w;
    armRx = lerp(lerp(armRx, -2.6, hold), -1.2, action === "charge" ? 0 : k.s);
    armRz = lerp(armRz, -0.15, hold);
    foreR = lerp(foreR, -0.5, hold);
    armLx = lerp(armLx, -1.0, hold);
    foreL = lerp(foreL, -0.7, hold);
    chestX = lerp(chestX, -0.15, hold);
    lean += 0.06 * (action === "charge" ? 0 : k.s);
  } else if (styled) {
    // a spear is drawn back along the ribs and goes straight out at the foe, the left foot and the right shoulder with it
    const k = swingKeys(at, 0.35, pose.strikeAt), hold = action === "charge" ? 1 : k.w, out = action === "charge" ? 0 : k.s;
    armRx = lerp(lerp(armRx, 0.4, hold), -1.2, out);
    armRz = lerp(armRz, -0.15, hold);
    foreR = lerp(lerp(foreR, -1.7, hold), -0.3, out);
    armLx = lerp(armLx, -1.1, hold);
    foreL = lerp(foreL, -0.5, hold);
    chestY = lerp(lerp(chestY, -0.5, hold), 0.4, out);
    lean += -0.05 * hold + 0.2 * out;
    thighL = lerp(thighL, 0.4, out);
    shinL = lerp(shinL, 0.3, out);
    thighR = lerp(thighR, -0.35, out);
  }
  switch (styled ? "none" : action) {
    case "light1":
    case "light2": {
      const k = swingKeys(at, 0.3, pose.strikeAt);
      const dir = action === "light1" ? 1 : -1;
      const wx = -1.5;
      const wz = -0.9 * dir;
      const sx = -1.25;
      const sz = 0.55 * dir;
      armRx = lerp(lerp(armRx, wx, k.w), sx, k.s);
      armRz = lerp(lerp(armRz, dir > 0 ? wz : -0.2, k.w), dir > 0 ? sz : -1.1, k.s);
      armRy = lerp(0, dir * 0.6, k.s);
      foreR = lerp(-0.9, -0.15, k.s);
      chestY = lerp(lerp(chestY, -0.55 * dir, k.w), 0.5 * dir, k.s);
      lean += 0.08 * k.s;
      thighL = lerp(thighL, -0.35, k.s);
      shinL = lerp(shinL, 0.3, k.s);
      thighR = lerp(thighR, 0.25, k.s);
      break;
    }
    case "light3":
    case "thrust": {
      const k = swingKeys(at, 0.35, pose.strikeAt);
      armRx = lerp(lerp(armRx, -2.7, k.w), -1.05, k.s);
      armRz = -0.15;
      foreR = lerp(-1.0, -0.05, k.s);
      chestX = lerp(-0.2 * k.w, 0.3, k.s);
      lean += 0.15 * k.s;
      thighL = lerp(0, -0.55, k.s);
      shinL = 0.35 * k.s;
      thighR = 0.3 * k.s;
      break;
    }
    case "charge":
    case "windup": {
      const k = ease(Math.min(1, at * 2));
      armRx = lerp(armRx, -2.9, k);
      armRz = -0.25;
      foreR = -0.9;
      armLx = lerp(armLx, -2.4, k);
      foreL = -1;
      chestX = -0.25 * k;
      chestY = -0.3 * k;
      thighL = -0.3 * k;
      shinR = 0.4 * k;
      thighR = 0.2 * k;
      break;
    }
    case "heavy": {
      const k = swingKeys(at, 0.2, pose.strikeAt);
      armRx = lerp(-2.9, -0.55, k.s);
      armLx = lerp(-2.4, -0.7, k.s);
      armRz = -0.2;
      foreR = lerp(-0.9, -0.05, k.s);
      foreL = lerp(-1, -0.4, k.s);
      chestX = lerp(-0.3, 0.55, k.s);
      lean += 0.2 * k.s;
      thighL = -0.6 * k.s;
      shinL = 0.5 * k.s;
      thighR = 0.35 * k.s;
      shinR = 0.5 * k.s;
      break;
    }
    case "cast": {
      const k = sinE(Math.min(1, at * 1.3));
      armLx = -1.5 * k;
      armLz = 0.1;
      foreL = -0.1;
      chestY = 0.4 * k;
      armRx = 0.3 * k;
      break;
    }
    case "gather": {
      const c = (at * 2) % 1;
      const k = c < 0.45 ? ease(c / 0.45) : 1 - ease((c - 0.45) / 0.55);
      if (pose.armed) {
        armRx = lerp(-0.6, -2.7, k);
        armLx = lerp(-0.6, -2.2, k);
        foreR = -0.6;
        foreL = -0.7;
        chestX = lerp(0.45, -0.1, k);
      } else {
        armRx = -0.9 - k * 0.4;
        armLx = -0.8 - k * 0.3;
        foreR = -0.3;
        foreL = -0.3;
        chestX = 0.55;
        thighL = -0.9;
        thighR = -0.2;
        shinL = 1.1;
        shinR = 0.9;
      }
      break;
    }
    case "hammer": {
      const c = (t * 1.6) % 1;
      const k = c < 0.6 ? ease(c / 0.6) : 1 - ease((c - 0.6) / 0.4);
      armRx = lerp(-0.8, -2.3, k);
      foreR = -0.8;
      armLx = -0.7;
      foreL = -0.9;
      chestX = 0.2;
      headX = 0.3;
      break;
    }
    case "sweep": {
      const c = Math.sin(t * 2.4);
      armRx = -0.5 + c * 0.25;
      armLx = -0.7 + c * 0.25;
      foreL = -0.5;
      foreR = -0.4;
      chestY = c * 0.3;
      chestX = 0.25;
      break;
    }
    case "talk": {
      armRx = -0.5 + Math.sin(t * 3) * 0.2;
      foreR = -1.0 + Math.sin(t * 2.2) * 0.3;
      armRz = -0.25;
      headY = Math.sin(t * 0.9) * 0.15;
      break;
    }
    case "cheer": {
      armRx = -2.9 + Math.sin(t * 8) * 0.2;
      armLx = -2.9 - Math.sin(t * 8) * 0.2;
      armRz = -0.3;
      armLz = 0.3;
      hipsY += Math.abs(Math.sin(t * 8)) * 0.08;
      break;
    }
    case "march": {
      armRx = -0.9;
      foreR = -1.2;
      armLx = sw * 0.3;
      thighL = sw * 0.75 * Math.min(1, move);
      thighR = sw2 * 0.75 * Math.min(1, move);
      shinL = 0.02;
      shinR = 0.02;
      lean = 0;
      chestY = 0;
      break;
    }
    case "hurt": {
      const k = sinE(Math.min(1, at));
      chestX = -0.4 * k;
      headX = -0.35 * k;
      armLx = -0.6 * k;
      armRx = -0.5 * k;
      armLz = 0.5 * k;
      armRz = -0.5 * k;
      lean = -0.2 * k;
      const o = stagger?.open ?? 0;
      if (o > 0) {
        // the guard is gone: shield arm flung wide, sword arm dropped, a step back to stay standing
        armLx = lerp(armLx, 0.35, o);
        armLz = lerp(armLz, 1.75, o);
        foreL = lerp(foreL, -0.25, o);
        armRx = lerp(armRx, 0.45, o);
        armRz = lerp(armRz, -0.75, o);
        foreR = lerp(foreR, -0.1, o);
        chestX = lerp(chestX, -0.4, o);
        chestY = lerp(chestY, 0.5, o);
        lean = lerp(lean, -0.45, o);
        thighL = lerp(thighL, 0.45, o);
        shinL = lerp(shinL, 0.35, o);
        thighR = lerp(thighR, -0.55, o);
        shinR = lerp(shinR, 0.25, o);
      }
      break;
    }
    case "dodge": {
      const k = Math.min(1, at);
      hipsX = k * Math.PI * 2;
      hipsY -= 0.48 * sinE(k);
      thighL = thighR = -1.5 * sinE(k);
      shinL = shinR = 1.9 * sinE(k);
      armLx = armRx = -1.2 * sinE(k);
      foreL = foreR = -1.6 * sinE(k);
      chestX = 0.5 * sinE(k);
      headX = 0.4 * sinE(k);
      lean = 0;
      break;
    }
    case "dead": {
      const k = ease(Math.min(1, at * 1.4));
      rootX = -Math.PI / 2 * k;
      rootY = 0.18 * k;
      armLz = 1.2 * k;
      armRz = -1.2 * k;
      armLx = armRx = -0.2;
      thighL = -0.15 * k;
      thighR = 0.1 * k;
      shinL = 0.4 * k;
      headY = 0.5 * k;
      lean = 0;
      chestY = 0;
      break;
    }
  }
  // Foot pitches first: the hips rule needs them (a swung foot's heel/toe is
  // its lowest point), and the pose below reuses the same values.
  const footL = -0.1 + (footLift ? (move > 0.05 ? Math.max(0, Math.sin(phase)) * 0.4 : 0) : footPitch(thighL, shinL, Math.cos(phase)));
  const footR = -0.1 + (footLift ? (move > 0.05 ? Math.max(0, Math.sin(phase + Math.PI)) * 0.4 : 0) : footPitch(thighR, shinR, -Math.cos(phase)));
  // Ground the feet: hips ride on the lowest foot's sole, so it stays on
  // the terrain through the whole gait instead of floating at max leg spread.
  // Dodge (a roll), dead (lying) and cheer (a jump) are not upright stances,
  // so they keep their own hips travel above.
  if (action !== "dodge" && action !== "dead" && action !== "cheer") {
    hipsY = groundedHipsY(p, hipsX + lean * 0.4, thighL, shinL, footL, thighR, shinR, footR);
  }
  p.set("root", rootX, 0, rootZ).offset("root", 0, rootY, 0);
  p.set("hips", hipsX + lean * 0.4, chestY * -0.35, 0).offset("hips", 0, hipsY, 0);
  p.set("spine", lean * 0.4, chestY * 0.4, 0);
  p.set("chest", chestX + lean * 0.3, chestY * 0.6, 0);
  p.set("neck", headX * 0.4, headY * 0.5, 0);
  p.set("head", headX * 0.6, headY - chestY * 0.5, 0);
  p.set("armL", armLx, 0, armLz).set("foreL", foreL, 0, 0);
  p.set("armR", armRx, armRy, armRz).set("foreR", foreR, 0, 0);
  p.set("thighL", -thighL, 0, 0.02).set("shinL", shinL, 0, 0).set("footL", footL, 0, 0);
  p.set("thighR", -thighR, 0, -0.02).set("shinR", shinR, 0, 0).set("footR", footR, 0, 0);
  if (action !== "dodge" && action !== "dead" && action !== "cheer") {
    const { bones, rest } = p.rig;
    const hips = bones.hips;
    const hipsRest = rest.hips;
    if (!hips || !hipsRest || !bones.thighL || !bones.shinL || !bones.footL || !bones.thighR || !bones.shinR || !bones.footR || !rest.thighL || !rest.shinL || !rest.footL) return;
    // Bone slerp lags the target pose, so ground against the displayed angles.
    const ax = (name: string) => displayedEuler.setFromQuaternion(bones[name].quaternion, "XYZ").x;
    const target = groundedHipsY(p, ax("hips"), -ax("thighL"), ax("shinL"), ax("footL"), -ax("thighR"), ax("shinR"), ax("footR"));
    const goal = hipsRest.y + target;
    const cur = hips.position.y;
    hips.position.y = cur + THREE.MathUtils.clamp(goal - cur, -3 * dt, 3 * dt);
  }
}

export type QuadAction = "none" | "crouch" | "pounce" | "bite" | "hurt" | "dead" | "graze" | "howl" | "lick";
export type QuadPose = { t: number; move: number; phase: number; action: QuadAction; at: number };

export function poseQuad(p: Poser, pose: QuadPose, dt: number) {
  const { t, move, phase, action, at } = pose;
  p.begin(dt, action === "pounce" || action === "bite" ? 24 : 12);
  const amp = Math.min(1, move);
  const gallop = Math.min(1, Math.max(0, move - 1));
  const a = Math.sin(phase);
  const bph = gallop > 0.5 ? phase + 0.6 : phase + Math.PI;
  const bodyBob = Math.abs(Math.sin(phase)) * 0.05 * amp * (1 + gallop);
  let bodyX = -gallop * Math.sin(phase * 1) * 0.12;
  let bodyY = bodyBob;
  let headX = 0.05 + Math.sin(t * 1.4) * 0.03;
  let neckX = 0;
  let jaw = 0.05;
  let tail = Math.sin(t * 3) * 0.2;
  let tailX = -0.3;
  let fl = 1;
  let rootZ = 0;
  let crouch = 0;
  switch (action) {
    case "crouch":
      crouch = ease(Math.min(1, at * 1.5));
      headX = 0.35 * crouch;
      tailX = -0.6;
      jaw = 0.25 * crouch;
      break;
    case "pounce": {
      const k = sinE(Math.min(1, at));
      bodyX = -0.4 * k;
      bodyY = 0.35 * k;
      fl = 1 - k;
      jaw = 0.5;
      headX = -0.2;
      break;
    }
    case "bite": {
      const k = sinE(Math.min(1, at));
      neckX = 0.5 * k;
      headX = 0.3 * k;
      jaw = 0.6 * k;
      break;
    }
    case "hurt": {
      const k = sinE(Math.min(1, at));
      bodyX = 0.2 * k;
      headX = -0.4 * k;
      tailX = -1.0;
      break;
    }
    case "dead": {
      const k = ease(Math.min(1, at * 1.5));
      rootZ = (Math.PI / 2) * k;
      bodyY = -0.28 * k;
      headX = 0.4 * k;
      fl = 1 - k * 0.5;
      tail = 0;
      break;
    }
    case "graze":
      neckX = 0.9;
      headX = 0.5;
      break;
    case "howl":
      neckX = -0.6;
      headX = -0.5;
      jaw = 0.4;
      break;
    case "lick":
      neckX = 0.3 + Math.sin(t * 10) * 0.1;
      jaw = 0.3;
      tail = Math.sin(t * 14) * 0.6;
      break;
  }
  p.set("root", 0, 0, rootZ);
  p.set("body", bodyX, 0, 0).offset("body", 0, bodyY - crouch * 0.18, 0);
  p.set("neck", neckX - crouch * 0.2, 0, 0);
  p.set("head", headX, 0, 0);
  p.set("jaw", jaw, 0, 0);
  p.set("tail", tailX, tail, 0).set("tail2", -0.2, tail * 0.6, 0);
  const legs = (s: string, ph: number, front: boolean) => {
    const sw = Math.sin(ph) * 0.65 * amp * (1 + gallop * 0.3) * fl;
    const lift = Math.max(0, Math.cos(ph)) * 0.9 * amp * fl;
    if (front) {
      p.set("fu" + s, -sw - crouch * 0.5 + (action === "pounce" ? -1.0 * (1 - fl) : 0), 0, 0);
      p.set("fl" + s, lift * 0.6 + crouch * 0.7, 0, 0);
    } else {
      p.set("hu" + s, -sw + crouch * 0.9 + (action === "pounce" ? 0.9 * (1 - fl) : 0), 0, 0);
      p.set("hl" + s, -lift * 0.7 - crouch * 1.2, 0, 0);
    }
  };
  legs("L", phase, true);
  legs("R", phase + Math.PI, true);
  legs("L", bph + Math.PI, false);
  legs("R", bph, false);
  void a;
}

export type CookieAction =
  | "idle" | "waddle" | "bow" | "spin" | "pecktell" | "peck" | "call" | "slide" | "beam" | "slamtell" | "slam" | "hurt" | "dead" | "intro";
export type CookiePose = { t: number; move: number; phase: number; action: CookieAction; at: number; coat: number; armature: number; spin: number };

export function poseCookie(p: Poser, pose: CookiePose, dt: number) {
  const { t, move, phase, action, at } = pose;
  p.begin(dt, action === "peck" || action === "slam" ? 22 : 10);
  let bodyX = 0;
  let bodyZ = Math.sin(phase) * 0.16 * Math.min(1, move) + Math.sin(t * 2) * 0.03;
  let bodyY = Math.abs(Math.sin(phase)) * 0.08 * Math.min(1, move);
  let headX = Math.sin(t * 1.7) * 0.05;
  let headY = 0;
  let flipL = 0.2 + Math.sin(t * 4) * 0.08;
  let flipR = -0.2 - Math.sin(t * 4) * 0.08;
  let flipLx = 0;
  let flipRx = 0;
  let footL = Math.max(0, Math.sin(phase)) * 0.12 * Math.min(1, move);
  let footR = Math.max(0, -Math.sin(phase)) * 0.12 * Math.min(1, move);
  switch (action) {
    case "intro":
    case "bow": {
      const k = action === "intro" ? sinE(Math.min(1, at)) : ease(Math.min(1, at * 1.3));
      bodyX = 0.7 * k;
      headX = 0.35 * k;
      flipLx = 0.6 * k;
      flipRx = 0.6 * k;
      flipL = 0.5 * k;
      flipR = -0.5 * k;
      break;
    }
    case "spin":
      flipL = 1.45;
      flipR = -1.45;
      bodyX = -0.05;
      bodyZ = Math.sin(t * 20) * 0.05;
      break;
    case "pecktell":
      headX = -0.5 * ease(Math.min(1, at * 1.5));
      bodyX = -0.18;
      flipL = 0.6;
      flipR = -0.6;
      break;
    case "peck": {
      const k = sinE(Math.min(1, at));
      headX = 0.9 * k;
      bodyX = 0.45 * k;
      break;
    }
    case "call": {
      flipR = -2.6 + Math.sin(t * 22) * 0.25;
      headX = -0.35;
      bodyY += Math.abs(Math.sin(t * 9)) * 0.1;
      break;
    }
    case "slide":
      bodyX = 1.25;
      headX = -0.6;
      flipL = 1.2;
      flipR = -1.2;
      flipLx = 1.2;
      flipRx = 1.2;
      bodyY = -0.35;
      break;
    case "beam":
      headX = 0.1;
      bodyX = -0.1;
      flipL = 0.9;
      flipR = -0.9;
      break;
    case "slamtell": {
      const k = ease(Math.min(1, at));
      bodyY = -0.35 * k;
      bodyX = 0.25 * k;
      flipL = 1.4 * k;
      flipR = -1.4 * k;
      flipLx = -1.6 * k;
      flipRx = -1.6 * k;
      break;
    }
    case "slam": {
      const k = Math.min(1, at);
      bodyY = Math.sin(k * Math.PI) * 2.6;
      bodyX = 0.4 * k;
      flipL = 2.2 - k;
      flipR = -2.2 + k;
      break;
    }
    case "hurt": {
      const k = sinE(Math.min(1, at));
      bodyX = -0.25 * k;
      headX = -0.3 * k;
      break;
    }
    case "dead": {
      const k = ease(Math.min(1, at));
      bodyX = -1.35 * k;
      bodyY = -0.25 * k;
      headX = -0.4 * k;
      flipL = 1.4 * k;
      flipR = -1.4 * k;
      footL = 0.4 * k;
      footR = 0.3 * k;
      break;
    }
  }
  p.set("root", 0, pose.spin, 0);
  p.set("body", bodyX, 0, bodyZ).offset("body", 0, bodyY, 0);
  p.set("head", headX, headY, 0);
  p.set("flipL", flipLx, 0, flipL).set("flipR", flipRx, 0, flipR);
  p.set("footL", -footL * 2, 0, 0).offset("footL", 0, footL, 0);
  p.set("footR", -footR * 2, 0, 0).offset("footR", 0, footR, 0);
  p.set("coatL", 0, pose.coat * 1.1, 0).set("coatR", 0, -pose.coat * 1.1, 0);
  const arm = p.rig.bones.arm;
  const as = Math.max(0.01, pose.armature);
  arm.scale.setScalar(arm.scale.x + (as - arm.scale.x) * Math.min(1, dt * 6));
  arm.rotation.z += dt * 2 * pose.armature;
  p.rig.bones.key.rotation.z += dt * (action === "spin" ? 14 : 2);
}

export function poseHorse(p: Poser, pose: { t: number; rock: number; charge: boolean; dead: number }, dt: number) {
  p.begin(dt, 10);
  const r = Math.sin(pose.t * (pose.charge ? 3 : 5)) * pose.rock;
  p.set("root", -pose.dead * 0.2, 0, pose.dead * 1.4);
  p.set("body", r * 0.35 + (pose.charge ? 0.15 : 0), 0, 0);
  p.set("neck", -r * 0.2 + (pose.charge ? 0.35 : 0), 0, 0);
  p.set("head", r * 0.1, Math.sin(pose.t * 1.3) * 0.1, 0);
}
