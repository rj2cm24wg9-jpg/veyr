import * as THREE from "three";
import { arcShell, at, box, closedLathe, curvedPlate, cyl, ell, rot } from "./shapes.ts";
import { lowTier } from "./lowTier.ts";

/**
 * CHAR-HEROES: the playable characters' faces, hair, beards and outfits, and the material they are
 * drawn with. Everything is still a rigid part of the one skinned body mesh (rig.ts), so a hero is
 * one draw call, wears every armour piece the procedural body wears, takes weapons in the same
 * sockets and plays every procedural pose. Only the cloak has a bone of its own, for its sway.
 *
 * Head space: the head bone's origin, +y up, +z forward. The skull is one sphere bent into shape
 * (jaw, chin, cheekbones, brow, eye sockets), and hair and beards are shells grown from that same
 * surface, so they hug the face whatever its proportions.
 */

/** The shape of a face. 1 is the average for every field. */
export type Features = {
  /** jaw width */
  jaw?: number;
  /** brow ridge and brow hair weight */
  brow?: number;
  cheek?: number;
  /** how far the chin comes forward */
  chin?: number;
  nose?: number;
  /** lip fullness */
  lips?: number;
  /** iris colour */
  eyes?: number;
  /** a pale scar through the left brow */
  scar?: boolean;
  /** a band of war paint across the eyes */
  paint?: number;
};
export type HeroHair = "tied" | "short" | "long" | "bald" | "hood" | "mane" | "braids" | "topknot" | "crop" | "crown";
export type BeardStyle = "none" | "stubble" | "short" | "full" | "braided" | "moustache";
export type Outfit = "leathers" | "gambeson" | "mail" | "robe" | "jerkin";

export type HeroLook = {
  skin: number;
  hair: number;
  hairStyle: HeroHair;
  beardStyle?: BeardStyle;
  features?: Features;
  form?: "lean";
  outfit?: Outfit;
  coat: number;
  cloak?: number;
  hood?: boolean;
  tabard?: number;
  fur?: number;
  sash?: number;
  trim?: number;
  armour?: Partial<Record<"head" | "chest" | "hands" | "legs" | "feet", string>>;
};

/** What a part is made of (rig.ts MK, repeated to keep this module free of rig.ts). */
const K = { cloth: 0, skin: 1, leather: 2, metal: 3, chain: 4, fur: 5, hair: 6, gilt: 7, quilt: 8, wool: 9 } as const;

type Part = (bone: string, geo: THREE.BufferGeometry, color: number, kind: number) => void;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const gauss = (a: number, b: number) => Math.exp(-(a * a + b * b));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const shade = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();
const blend = (a: number, b: number, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();

/** The bent skull: a unit-sphere direction to a unit-space point on this face. */
function skull(x: number, y: number, z: number, f: Required<Pick<Features, "jaw" | "brow" | "cheek" | "chin">>): [number, number, number] {
  const ax = Math.abs(x), sx = Math.sign(x) || 1;
  const low = smooth(0.05, -0.95, y);
  // the jaw narrows to the chin; a heavy jaw narrows less
  x *= 1 - low * (0.4 - 0.3 * (f.jaw - 1));
  // a full crown behind, the nape tucked in
  if (z < 0) z *= 1 + 0.06 * smooth(-0.2, 0.5, y) - 0.32 * smooth(-0.3, -0.95, y);
  // the face is flatter than a ball
  if (z > 0) z *= 1 - 0.13 * smooth(0.3, 1, z);
  // chin forward, cheekbones out, eyes set in under a brow
  z += 0.1 * f.chin * smooth(-0.55, -0.95, y) * smooth(0, 0.6, z);
  const cb = gauss((ax - 0.6) / 0.22, (y + 0.02) / 0.2) * smooth(0, 0.5, z);
  x += sx * 0.06 * f.cheek * cb;
  z += 0.025 * f.cheek * cb;
  z -= 0.085 * gauss((ax - 0.36) / 0.17, (y - 0.12) / 0.12) * smooth(0.4, 0.9, z);
  z += 0.05 * f.brow * gauss((ax - 0.3) / 0.32, (y - 0.3) / 0.075) * smooth(0.4, 0.9, z);
  // temples
  x -= sx * 0.04 * gauss((ax - 0.85) / 0.2, (y - 0.32) / 0.2) * smooth(-0.2, 0.4, z);
  return [x, y, z];
}

type Head = { c: THREE.Vector3; r: THREE.Vector3; f: Required<Pick<Features, "jaw" | "brow" | "cheek" | "chin">> };

/** A point on the face, in head space, for the unit direction (x, y) on the front of the skull. */
function facePoint(h: Head, x: number, y: number, out = 0): THREE.Vector3 {
  const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
  const [a, b, c] = skull(x, y, z, h.f);
  return new THREE.Vector3(h.c.x + a * h.r.x, h.c.y + b * h.r.y, h.c.z + c * h.r.z + out);
}

/**
 * A shell over the skull: where `w` is 1 it stands `lift` off the skin (scaled by `w`), where it is 0
 * it sinks just inside the head and is hidden. `drop` pulls weighted points down (a beard's fall).
 */
function shell(h: Head, w: (x: number, y: number, z: number) => number, lift: number, drop = 0, seg = 28, sink = 0.8): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.75));
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const ux = p.getX(i), uy = p.getY(i), uz = p.getZ(i);
    const k = Math.min(1, Math.max(0, w(ux, uy, uz)));
    let [x, y, z] = skull(ux, uy, uz, h.f);
    // a vertex outside the region sinks well under the skull, so hair and beard never show through skin
    // the shell rises out of the skin with its weight and crosses the surface at half weight, so a
    // region's soft edge is a clean line instead of hair painted thinly over the whole falloff
    const s = k >= 0.5 ? 1 + lift * k : mix(sink, 1 + lift * 0.5, smooth(0, 0.5, k));
    x *= s;
    y *= s;
    z *= s;
    y -= drop * k * smooth(-0.35, -0.95, uy);
    p.setXYZ(i, h.c.x + x * h.r.x, h.c.y + y * h.r.y, h.c.z + z * h.r.z);
  }
  g.computeVertexNormals();
  return g;
}

/** A plait: a chain of slightly turned beads from a to b, ending in a tie. */
function plait(part: Part, bone: string, a: THREE.Vector3, b: THREE.Vector3, r: number, color: number, tie: number, beads = 7) {
  for (let i = 0; i < beads; i++) {
    const t = i / (beads - 1);
    const q = a.clone().lerp(b, t);
    const rr = r * (1 - t * 0.35);
    part(bone, rot(ell(rr, rr * 1.35, rr * 0.9, 0, 0, 0, 8), 0, 0, i % 2 ? 0.35 : -0.35).translate(q.x, q.y, q.z), color, K.hair);
  }
  part(bone, ell(r * 0.75, r * 0.55, r * 0.75, b.x, b.y - r * 1.1, b.z, 8), tie, K.gilt);
}

/** Head, face, hair and beard for a hero. `hs` is the head scale, `helm` the worn head armour. */
export function heroHead(part: Part, look: HeroLook, hs: number) {
  const ft = look.features ?? {};
  const lean = look.form === "lean";
  const f = { jaw: ft.jaw ?? (lean ? 0.82 : 1), brow: ft.brow ?? (lean ? 0.55 : 1), cheek: ft.cheek ?? 1, chin: ft.chin ?? (lean ? 0.75 : 1) };
  const H = 0.118 * hs;
  const h: Head = { c: new THREE.Vector3(0, 0.11 * hs, 0.005), r: new THREE.Vector3(H * 0.93, H * 1.16, H * 1.07), f };
  const skin = look.skin;
  const helm = look.armour?.head;
  const hooded = !!look.hood && !helm;
  // the skull
  part("head", shell(h, () => 0, 0, 0, 32, 1), skin, K.skin);
  // ears
  for (const sx of [1, -1]) {
    part("head", ell(0.013, 0.03 * hs, 0.02, sx * h.r.x * 0.97, h.c.y + 0.004, -0.006, 8), skin, K.skin);
    part("head", ell(0.006, 0.018 * hs, 0.012, sx * (h.r.x * 0.97 + 0.007), h.c.y + 0.004, -0.004, 6), shade(skin, 0.7), K.skin);
  }
  // eyes: a ball set into the socket, an iris and pupil, a heavy upper lid and a thin lower one
  const iris = ft.eyes ?? 0x4a3a2a;
  for (const sx of [1, -1]) {
    const e = facePoint(h, sx * 0.36, 0.12, -0.004);
    const er = 0.0125 * hs;
    part("head", ell(er, er, er, e.x, e.y, e.z, 10), 0xe6dccb, K.skin);
    part("head", ell(er * 0.52, er * 0.55, 0.003, e.x, e.y - er * 0.04, e.z + er * 0.93, 10), iris, K.gilt);
    part("head", ell(er * 0.24, er * 0.26, 0.002, e.x, e.y - er * 0.04, e.z + er * 1.0, 8), 0x0c0908, K.gilt);
    const lid = new THREE.SphereGeometry(er * 1.12, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.42);
    part("head", rot(lid, 0.55, 0, 0).translate(e.x, e.y, e.z), shade(skin, 0.93), K.skin);
    part("head", rot(new THREE.SphereGeometry(er * 1.08, 12, 4, 0, Math.PI * 2, Math.PI * 0.72, Math.PI * 0.2), -0.25, 0, 0).translate(e.x, e.y, e.z), shade(skin, 0.86), K.skin);
    // the lash line
    part("head", rot(ell(er * 1.05, er * 0.13, er * 0.3, 0, 0, 0, 8), 0.25, 0, 0).translate(e.x, e.y + er * 0.42, e.z + er * 0.78), 0x1a120e, K.hair);
    // brow
    const b = facePoint(h, sx * 0.34, 0.3, 0.004);
    const bw = 0.006 + 0.004 * f.brow;
    part("head", rot(ell(0.026 * hs, bw * hs, 0.007, 0, 0, 0, 8), 0.2, sx * 0.15, sx * -0.12).translate(b.x, b.y, b.z), look.hair, K.hair);
    // a shadow under the cheekbone
    const ch = facePoint(h, sx * 0.62, -0.2, 0.001);
    part("head", ell(0.012, 0.02 * hs, 0.004, ch.x, ch.y, ch.z, 8), blend(skin, 0xa0504a, 0.12), K.skin);
  }
  if (ft.scar) {
    const s = facePoint(h, 0.34, 0.2, 0.003);
    part("head", rot(box(0.003, 0.06 * hs, 0.004), 0, 0, 0.18).translate(s.x, s.y, s.z), blend(skin, 0xf0d0c0, 0.55), K.skin);
  }
  if (ft.paint != null) {
    // laid on the skin like a thin shell, so it follows the brow and cheekbones instead of cutting through them
    part("head", shell(h, (x, y, z) => smooth(0.17, 0.08, Math.abs(y - 0.13)) * smooth(0.15, 0.45, z) * smooth(0.98, 0.8, Math.abs(x)), 0.006, 0, 40), ft.paint, K.skin);
  }
  // nose: a bridge, a tip and two wings
  const n = ft.nose ?? (lean ? 0.85 : 1);
  const nb = facePoint(h, 0, 0.06, 0);
  part("head", rot(ell(0.014 * n, 0.04 * hs * n, 0.018 * n, 0, 0, 0, 10), -0.32, 0, 0).translate(0, nb.y, nb.z + 0.004), skin, K.skin);
  const nt = facePoint(h, 0, -0.1, 0);
  part("head", ell(0.015 * n, 0.012 * n, 0.014 * n, 0, nt.y, nt.z + 0.014 * n, 10), skin, K.skin);
  for (const sx of [1, -1]) part("head", ell(0.01 * n, 0.009 * n, 0.01 * n, sx * 0.013 * n, nt.y - 0.002, nt.z + 0.004, 8), shade(skin, 0.96), K.skin);
  // mouth
  const lp = ft.lips ?? (lean ? 1.25 : 1);
  const lipC = blend(skin, 0x8a3a34, lean ? 0.42 : 0.3);
  const m = facePoint(h, 0, -0.4, 0);
  part("head", ell(0.024, 0.0055 * lp, 0.007, 0, m.y + 0.005, m.z - 0.001, 10), lipC, K.skin);
  part("head", ell(0.022, 0.007 * lp, 0.008, 0, m.y - 0.006, m.z - 0.002, 10), lipC, K.skin);
  part("head", box(0.04, 0.0015, 0.004, 0, m.y, m.z + 0.002), shade(skin, 0.45), K.skin);

  // hair
  const style = look.hairStyle;
  const hc = look.hair;
  const hairline = (x: number, y: number, z: number, raise = 0) => {
    const ax = Math.abs(x);
    const front = 0.46 - 0.18 * ax + raise;
    const back = -0.58 + raise * 0.5;
    const line = mix(front, back, smooth(0.35, -0.3, z));
    // leave the ears out
    const ear = gauss((ax - 0.95) / 0.2, (y - 0.0) / 0.22) * smooth(-0.3, 0.1, z);
    return smooth(-0.05, 0.06, y - line) * (1 - ear);
  };
  const capVisible = !helm && !hooded && style !== "bald" && style !== "hood";
  if (capVisible) {
    const lift = style === "crop" ? 0.035 : style === "mane" ? 0.12 : style === "short" ? 0.065 : 0.055;
    if (style === "topknot") {
      // shaved sides: a faint stubble cap, a band of hair down the middle
      part("head", shell(h, (x, y, z) => hairline(x, y, z), 0.012), blend(skin, hc, 0.45), K.skin);
      part("head", shell(h, (x, y, z) => hairline(x, y, z, 0.05) * smooth(0.42, 0.28, Math.abs(x)), 0.07), hc, K.hair);
    } else {
      part("head", shell(h, (x, y, z) => hairline(x, y, z, style === "crop" ? 0.08 : style === "braids" ? 0.07 : 0), lift), hc, K.hair);
    }
  }
  const back = (y0: number, y1: number, w0: number, w1: number, color = hc) => {
    // a fall of hair behind the head, from y0 to y1 (head space), widening from w0 to w1
    const rings = [0, 0.33, 0.66, 1].map((t) => ({ y: mix(y0, y1, t), rx: mix(w0, w1, t), rz: mix(0.12 * hs, 0.09, t) }));
    part("head", arcShell(rings, Math.PI * 0.62, Math.PI * 0.76, 10, 0.012, -0.02), color, K.hair);
  };
  if (!hooded && helm !== "bk" && style !== "bald" && style !== "hood") {
    if (style === "tied") {
      part("head", ell(0.05, 0.05, 0.05, 0, 0.12 * hs, -0.13), hc, K.hair);
      part("head", rot(ell(0.032, 0.1, 0.03, 0, 0, 0, 8), 0.3, 0, 0).translate(0, 0.0, -0.16), hc, K.hair);
    } else if (style === "long") {
      back(0.12 * hs, -0.3, 0.115 * hs, 0.15);
    } else if (style === "mane") {
      back(0.15 * hs, -0.42, 0.13 * hs, 0.2);
      // locks forward over the shoulders
      for (const sx of [1, -1]) {
        part("head", rot(ell(0.03, 0.13, 0.03, 0, 0, 0, 8), 0.1, 0, sx * 0.12).translate(sx * 0.105, -0.08, 0.02), hc, K.hair);
      }
    } else if (style === "braids") {
      back(0.12 * hs, -0.12, 0.112 * hs, 0.12);
      for (const sx of [1, -1]) plait(part, "head", new THREE.Vector3(sx * 0.1, 0.03, 0.0), new THREE.Vector3(sx * 0.12, -0.3, 0.06), 0.022, hc, look.trim ?? 0xb08a4a);
    } else if (style === "topknot") {
      part("head", ell(0.04, 0.045, 0.04, 0, 0.27 * hs, -0.05), hc, K.hair);
      part("head", rot(ell(0.025, 0.11, 0.025, 0, 0, 0, 8), 0.5, 0, 0).translate(0, 0.2 * hs, -0.13), hc, K.hair);
      part("head", cyl(0.02, 0.02, 0.012, 0, 0.245 * hs, -0.06, 8), look.trim ?? 0x8a6a3a, K.leather);
    } else if (style === "crown") {
      // a plait laid round the head and a low knot
      const R = h.r.x * 1.07, Rz = h.r.z * 1.04;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        part("head", rot(ell(0.019, 0.016, 0.026, 0, 0, 0, 8), 0, a, i % 2 ? 0.4 : -0.4).translate(Math.sin(a) * R, h.c.y + 0.05 + Math.cos(a) * 0.012, h.c.z + Math.cos(a) * Rz - 0.006), hc, K.hair);
      }
      part("head", ell(0.045, 0.04, 0.04, 0, 0.02, -0.13), hc, K.hair);
    }
  }
  // beard
  const beard = helm === "bk" ? "none" : (look.beardStyle ?? "none");
  if (beard !== "none") {
    const region = (x: number, y: number, z: number, mouth: boolean) => {
      const ax = Math.abs(x);
      // from just under the cheekbones down; the upper cheeks stay bare
      const jaw = smooth(-0.12, -0.3, y) * smooth(-0.4, 0.0, z);
      const burns = smooth(0.7, 0.88, ax) * smooth(0.18, 0.0, y) * smooth(-0.25, 0.1, z);
      const hole = mouth ? gauss(x / 0.3, (y + 0.4) / 0.09) * smooth(0.55, 0.85, z) : 0;
      return Math.max(jaw, burns) * (1 - hole);
    };
    const bc = beard === "stubble" ? blend(skin, hc, 0.5) : hc;
    if (beard === "stubble") part("head", shell(h, (x, y, z) => region(x, y, z, true), 0.012), bc, K.skin);
    if (beard === "short") part("head", shell(h, (x, y, z) => region(x, y, z, true), 0.06, 0.08), bc, K.hair);
    if (beard === "full" || beard === "braided") part("head", shell(h, (x, y, z) => region(x, y, z, false), 0.1, beard === "braided" ? 0.3 : 0.45), bc, K.hair);
    if (beard !== "stubble") {
      // moustache
      for (const sx of [1, -1]) {
        const mp = facePoint(h, sx * 0.12, -0.3, 0.006);
        part("head", rot(ell(0.026, 0.0075, 0.011, 0, 0, 0, 8), 0, sx * 0.25, sx * (beard === "moustache" ? 0.42 : 0.25)).translate(mp.x + sx * 0.006, mp.y - 0.004, mp.z), bc, K.hair);
      }
    }
    if (beard === "braided") {
      const chin = facePoint(h, 0, -0.95, 0.01);
      plait(part, "head", new THREE.Vector3(0, chin.y - 0.03, chin.z + 0.005), new THREE.Vector3(0, chin.y - 0.17, chin.z + 0.03), 0.02, bc, look.trim ?? 0xb08a4a, 5);
    }
  }
  // hood up: a cowl that frames the face, a point behind
  if (hooded) {
    const c = look.cloak ?? look.coat;
    const rings = [
      { y: -0.04, rx: 0.135 * hs, rz: 0.145 * hs },
      { y: 0.08 * hs, rx: 0.14 * hs, rz: 0.15 * hs },
      { y: 0.2 * hs, rx: 0.128 * hs, rz: 0.14 * hs },
      { y: 0.27 * hs, rx: 0.09 * hs, rz: 0.1 * hs },
      { y: 0.31 * hs, rx: 0.0, rz: 0.0 },
    ];
    part("head", arcShell(rings, Math.PI * 0.3, Math.PI * 1.4, 16, 0.012, -0.012), c, K.wool);
    part("head", rot(ell(0.05, 0.1, 0.04, 0, 0, 0, 8), -0.9, 0, 0).translate(0, 0.25 * hs, -0.15 * hs), c, K.wool);
    // the face opening's rolled edge
    const edge = new THREE.TorusGeometry(0.105 * hs, 0.012, 6, 18, Math.PI * 1.25);
    part("head", rot(edge, 0, 0, -Math.PI * 0.125).scale(1, 1.25, 1).translate(0, 0.1 * hs, 0.105 * hs), shade(c, 0.8), K.wool);
  }
}

/** Ring of clumped fur, for mantles. */
function furRing(r: number, tube: number, y: number, z: number, seed: number) {
  const g = new THREE.TorusGeometry(r, tube, 8, 28);
  g.rotateX(Math.PI / 2);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), yy = p.getY(i), zz = p.getZ(i);
    const a = Math.atan2(zz, x);
    const k = 1 + 0.18 * Math.sin(a * 9 + seed) * Math.sin(a * 4.3 + seed * 2) + 0.1 * Math.sin(yy * 60 + a * 13);
    p.setXYZ(i, x * (1 + (k - 1) * 0.12), yy * k, zz * (1 + (k - 1) * 0.12));
  }
  g.scale(1, 1, 0.82).translate(0, y, z);
  g.computeVertexNormals();
  return g;
}

/**
 * Clothes, cloak, mantle and tabard over the procedural body. Pieces under the armour (a jerkin, a
 * gambeson, a mail shirt) are left off where armour is worn; pieces over it (cloak, fur mantle,
 * tabard, sash) are cut a little wider when it is. `f` is the frame, `hw` the hip width.
 */
export function heroOutfit(part: Part, look: HeroLook, f: number, hw: number, hs: number) {
  const ar = look.armour ?? {};
  const plated = !!ar.chest;
  const leather = 0x4a3020, dark = 0x2a1c12;
  const trim = look.trim ?? 0xb08a4a;
  const lean = look.form === "lean";
  const top = look.outfit === "mail" ? 0x707680 : look.outfit === "leathers" || look.outfit === "jerkin" ? 0x5a3c24 : look.coat;
  if (lean && !plated) {
    // the bust, in the outermost layer's colour
    for (const sx of [1, -1]) part("chest", ell(0.06 * f, 0.056, 0.05, sx * 0.064 * f, 0.03, 0.098), top, look.outfit === "mail" ? K.chain : K.cloth);
  }
  if (!plated) {
    if (look.outfit === "leathers" || look.outfit === "jerkin") {
      // a fitted jerkin, laced at the front, with a pad on the off shoulder
      const torso = closedLathe([[0, 0.2], [0.07, 0.2], [0.15, 0.17], [0.2, 0.08], [0.19, -0.05], [0.17, -0.16], [0.16, -0.27], [0, -0.27], [0, 0.2]], 14, 0.7);
      part("chest", torso.scale(f * (lean ? 0.92 : 1), 1, 1), 0x5a3c24, K.leather);
      for (let i = 0; i < 5; i++) part("chest", box(0.04, 0.004, 0.006, 0, 0.12 - i * 0.07, 0.142), dark, K.leather);
      part("chest", box(0.006, 0.36, 0.006, 0, -0.03, 0.141), shade(0x5a3c24, 0.6), K.leather);
      part("hips", cyl(0.2 * f * hw, 0.25 * f * hw, 0.26, 0, -0.12, 0, 14, true), 0x5a3c24, K.leather);
      part("chest", curvedPlate([[-0.08, -0.05], [-0.06, 0.05], [0.0, 0.08], [0.07, 0.04], [0.085, -0.04], [0.03, -0.08], [-0.04, -0.075]], 0.01, 0, 0.02).rotateZ(-0.2).rotateY(-0.3).translate(0.15 * f, 0.14, 0.07), shade(0x5a3c24, 0.8), K.leather);
      if (look.outfit === "leathers") {
        // a cross belt with a knife sheath
        part("chest", rot(box(0.04, 0.56, 0.012), 0, 0, -0.68).translate(0, 0.01, 0.146), dark, K.leather);
        part("chest", rot(box(0.04, 0.56, 0.012), 0, 0, -0.68).translate(0, 0.01, -0.146), dark, K.leather);
        part("chest", rot(box(0.03, 0.14, 0.02), 0, 0, -0.68).translate(-0.08, 0.1, 0.155), 0x2e2016, K.leather);
        part("chest", ell(0.014, 0.014, 0.008, 0.11, -0.08, 0.152, 8), trim, K.gilt);
      }
    } else if (look.outfit === "gambeson") {
      const torso = closedLathe([[0, 0.21], [0.07, 0.21], [0.16, 0.17], [0.212, 0.08], [0.205, -0.05], [0.18, -0.17], [0.17, -0.27], [0, -0.27], [0, 0.21]], 16, 0.7);
      part("chest", torso.scale(f * (lean ? 0.92 : 1), 1, 1), look.coat, K.quilt);
      part("chest", cyl(0.08, 0.1, 0.07, 0, 0.22, 0.005, 12, true), shade(look.coat, 0.8), K.quilt);
      // a quilted skirt: oval like the hips, hugging them, then a gentle flare to a rolled hem
      part("hips", closedLathe([[0, 0.02], [0.2, 0.02], [0.214, -0.08], [0.226, -0.2], [0.24, -0.33], [0.252, -0.41], [0.236, -0.43], [0, -0.43], [0, 0.02]], 18, 0.8).scale(f * hw, 1, f * hw), look.coat, K.quilt);
      for (const s of ["L", "R"]) part("arm" + s, cyl(0.07 * f, 0.064 * f, 0.26, 0, -0.14, 0, 10), look.coat, K.quilt);
    } else if (look.outfit === "mail") {
      const chain = 0x6e737c;
      const torso = closedLathe([[0, 0.2], [0.08, 0.2], [0.16, 0.16], [0.21, 0.08], [0.2, -0.05], [0.18, -0.17], [0.17, -0.27], [0, -0.27], [0, 0.2]], 16, 0.7);
      part("chest", torso.scale(f * (lean ? 0.92 : 1), 1, 1), chain, K.chain);
      part("hips", cyl(0.2 * f * hw, 0.27 * f * hw, 0.46, 0, -0.21, 0, 16, true), chain, K.chain);
      for (const s of ["L", "R"]) part("arm" + s, cyl(0.068 * f, 0.062 * f, 0.27, 0, -0.14, 0, 10), chain, K.chain);
      if (!ar.head && !look.hood) {
        // a mail coif over the head and shoulders, the face left open
        const rings = [
          { y: -0.12, rx: 0.16 * hs, rz: 0.15 * hs },
          { y: -0.02, rx: 0.125 * hs, rz: 0.135 * hs },
          { y: 0.12 * hs, rx: 0.122 * hs, rz: 0.135 * hs },
          { y: 0.22 * hs, rx: 0.1 * hs, rz: 0.11 * hs },
          { y: 0.27 * hs, rx: 0.0, rz: 0.0 },
        ];
        part("head", arcShell(rings, Math.PI * 0.28, Math.PI * 1.44, 16, 0.01, -0.012), chain, K.chain);
        part("head", rot(new THREE.TorusGeometry(0.1 * hs, 0.009, 6, 18, Math.PI * 1.3), 0, 0, -Math.PI * 0.15).scale(1, 1.3, 1).translate(0, 0.09 * hs, 0.1 * hs), shade(chain, 0.8), K.chain);
      }
    } else if (look.outfit === "robe") {
      // a long habit: oval, falling straight from the belt with a little fullness at the knee and hem
      part("hips", closedLathe([[0, 0.05], [0.205, 0.05], [0.22, -0.1], [0.235, -0.3], [0.25, -0.52], [0.265, -0.72], [0.272, -0.8], [0.255, -0.82], [0, -0.82], [0, 0.05]], 18, 0.8).scale(f * hw, 1, f * hw), look.coat, K.wool);
      part("chest", closedLathe([[0, 0.21], [0.08, 0.21], [0.17, 0.16], [0.21, 0.07], [0.2, -0.06], [0.18, -0.18], [0.175, -0.27], [0, -0.27], [0, 0.21]], 14, 0.72).scale(f, 1, 1), look.coat, K.wool);
      for (const s of ["L", "R"]) part("fore" + s, cyl(0.06 * f, 0.085 * f, 0.18, 0, -0.14, 0, 10, true), look.coat, K.wool);
      // a rope belt
      part("hips", cyl(0.19 * f * hw, 0.19 * f * hw, 0.022, 0, 0.06, 0, 14), 0xb8a070, K.wool);
      part("hips", rot(box(0.016, 0.3, 0.016), 0, 0, 0.1).translate(0.06, -0.12, 0.19 * f), 0xb8a070, K.wool);
    }
  }
  if (look.sash != null) {
    const z = plated ? 0.152 : 0.148;
    part("chest", rot(box(0.07, 0.58, 0.01), 0, 0, 0.62).translate(0, -0.02, z), look.sash, K.wool);
    part("hips", cyl(0.2 * f * hw, 0.2 * f * hw, 0.06, 0, 0.07, 0, 14), look.sash, K.wool);
    part("hips", rot(box(0.07, 0.24, 0.01), 0.1, 0, 0.15).translate(-0.12 * f, -0.08, 0.17 * f), look.sash, K.wool);
  }
  if (look.tabard != null) {
    // a surcoat over everything, front and back, with a device on the breast
    const tz = plated ? 0.175 : 0.16;
    part("chest", box(0.27 * f, 0.36, 0.014, 0, 0.05, tz), look.tabard, K.wool);
    part("chest", box(0.27 * f, 0.36, 0.014, 0, 0.05, -tz + 0.02), look.tabard, K.wool);
    part("hips", rot(box(0.25 * f, 0.58, 0.014), 0.07, 0, 0).translate(0, -0.27, 0.27 * f * hw + (plated ? 0.02 : 0)), look.tabard, K.wool);
    part("hips", rot(box(0.25 * f, 0.58, 0.014), -0.07, 0, 0).translate(0, -0.27, -0.27 * f * hw - (plated ? 0.02 : 0)), look.tabard, K.wool);
    for (const y of [0.225, -0.115]) part("chest", box(0.27 * f, 0.012, 0.016, 0, y, tz + 0.001), trim, K.gilt);
    // a cross device
    part("chest", box(0.03, 0.15, 0.004, 0, 0.06, tz + 0.009), trim, K.gilt);
    part("chest", box(0.11, 0.03, 0.004, 0, 0.09, tz + 0.009), trim, K.gilt);
    part("hips", cyl(0.205 * f * hw, 0.205 * f * hw, 0.05, 0, 0.08, 0, 14), dark, K.leather);
    part("hips", box(0.06, 0.05, 0.02, 0, 0.08, 0.21 * f * hw), trim, K.gilt);
  }
  if (look.fur != null) {
    // a heavy pelt round the shoulders, and its tail down the back
    const R = (plated ? 0.215 : 0.185) * f;
    part("chest", furRing(R, 0.065, 0.2, -0.01, f * 7), look.fur, K.fur);
    part("chest", arcShell([
      { y: 0.18, rx: 0.2 * f, rz: 0.16 },
      { y: -0.05, rx: 0.21 * f, rz: 0.17 },
      { y: -0.24, rx: 0.17 * f, rz: 0.15 },
    ], Math.PI * 0.7, Math.PI * 0.6, 10, 0.03, -0.01), look.fur, K.fur);
    part("chest", ell(0.022, 0.022, 0.012, 0, 0.17, 0.155 + (plated ? 0.02 : 0), 8), trim, K.gilt);
  }
  if (look.cloak != null) {
    const c = look.cloak;
    const w = f * (plated ? 1.1 : 1.0);
    const rings = [
      { y: 0.03, rx: 0.17 * w, rz: 0.12 },
      { y: -0.08, rx: 0.26 * w, rz: 0.17 },
      { y: -0.4, rx: 0.29 * w, rz: 0.2 },
      { y: -0.8, rx: 0.32 * w, rz: 0.24 },
      { y: -1.1, rx: 0.35 * w, rz: 0.27 },
    ];
    part("cloak", arcShell(rings, Math.PI * 0.64, Math.PI * 0.72, 16, 0.012, 0.06), c, K.wool);
    part("cloak", arcShell([{ y: -1.08, rx: 0.348 * w, rz: 0.268 }, { y: -1.12, rx: 0.352 * w, rz: 0.272 }], Math.PI * 0.64, Math.PI * 0.72, 16, 0.014, 0.06), shade(c, 0.65), K.wool);
    // over the shoulders, then the clasp
    part("chest", arcShell([
      { y: 0.27, rx: 0.11 * w, rz: 0.1 },
      { y: 0.2, rx: 0.2 * w, rz: 0.15 },
      { y: 0.1, rx: 0.27 * w, rz: 0.18 },
    ], Math.PI * 0.55, Math.PI * 0.9, 14, 0.014, -0.02), c, K.wool);
    if (!look.hood || ar.head) {
      // the hood lies down behind the neck
      part("chest", rot(ell(0.15 * w, 0.06, 0.09, 0, 0, 0, 12), 0.35, 0, 0).translate(0, 0.25, -0.13), shade(c, 0.9), K.wool);
    }
    for (const sx of [1, -1]) part("chest", ell(0.02, 0.02, 0.01, sx * 0.1 * w, 0.2, 0.135 + (plated ? 0.03 : 0), 8), trim, K.gilt);
    part("chest", box(0.2 * w, 0.006, 0.006, 0, 0.2, 0.138 + (plated ? 0.03 : 0)), trim, K.gilt);
  }
}

// ------------------------------------------------------------------ material

const GLSL_NOISE = `
varying float vMk;
varying vec3 vObj;
float hkH;
float hkBump;
float hkRough;
float hkMetal;
float hkHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float hkNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hkHash(i), hkHash(i + vec3(1, 0, 0)), f.x), mix(hkHash(i + vec3(0, 1, 0)), hkHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hkHash(i + vec3(0, 0, 1)), hkHash(i + vec3(1, 0, 1)), f.x), mix(hkHash(i + vec3(0, 1, 1)), hkHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
`;

const GLSL_SURFACE = `
{
  int k = int(vMk + 0.5);
  vec3 p = vObj;
  float tint = 1.0;
  hkH = 0.0; hkBump = 0.0; hkRough = 0.9; hkMetal = 0.0;
  if (k == 0) { // cloth: a weave and slubs
    hkH = 0.5 + 0.5 * sin(p.x * 420.0 + p.z * 420.0) * sin(p.y * 420.0) + hkNoise(p * 40.0) * 0.6;
    hkBump = 0.6; hkRough = 0.92; tint = 0.88 + 0.22 * hkNoise(p * 11.0);
  } else if (k == 1) { // skin: pores, a little blotch
    hkH = hkNoise(p * 380.0) * 0.6 + hkNoise(p * 60.0) * 0.4;
    hkBump = 0.25; hkRough = 0.58 + 0.12 * hkNoise(p * 30.0); tint = 0.95 + 0.08 * hkNoise(p * 18.0);
  } else if (k == 2) { // leather: grain, creases, scuffed lighter patches
    hkH = hkNoise(p * 140.0) * 0.55 + hkNoise(vec3(p.x * 30.0, p.y * 90.0, p.z * 30.0)) * 0.45;
    hkBump = 0.9; hkRough = 0.55 + 0.25 * hkNoise(p * 22.0); tint = 0.72 + 0.45 * hkNoise(p * 8.0);
  } else if (k == 3 || k == 7) { // steel and gilt: brushing, dents, grime in the low places
    float g = hkNoise(p * 9.0);
    hkH = hkNoise(vec3(p.x * 40.0, p.y * 600.0, p.z * 40.0)) * 0.35 + hkNoise(p * 70.0) * 0.4;
    hkBump = 0.35; hkRough = (k == 7 ? 0.24 : 0.3) + 0.3 * g * g; hkMetal = k == 7 ? 1.0 : 0.92; tint = 0.78 + 0.32 * (1.0 - g);
  } else if (k == 4) { // mail: offset rows of rings
    vec2 q = vec2((p.x + p.z) * 150.0, p.y * 150.0);
    q.x += floor(q.y) * 0.5;
    float d = length(fract(q) - 0.5);
    hkH = 1.0 - clamp(abs(d - 0.3) * 5.0, 0.0, 1.0);
    hkBump = 1.4; hkRough = 0.42; hkMetal = 0.85; tint = 0.45 + 0.75 * hkH;
  } else if (k == 5) { // fur: long clumped strands
    hkH = hkNoise(vec3(p.x * 300.0, p.y * 38.0, p.z * 300.0)) * 0.7 + hkNoise(p * 50.0) * 0.3;
    hkBump = 1.6; hkRough = 0.96; tint = 0.5 + 0.8 * hkH;
  } else if (k == 6) { // hair: fine strands
    hkH = hkNoise(vec3(p.x * 520.0, p.y * 50.0, p.z * 520.0));
    hkBump = 1.1; hkRough = 0.55; tint = 0.72 + 0.5 * hkH;
  } else if (k == 8) { // quilted cloth: stitched diamonds
    float a = sin((p.x + p.z + p.y) * 70.0), b = sin((p.x + p.z - p.y) * 70.0);
    hkH = smoothstep(0.0, 0.25, abs(a)) * smoothstep(0.0, 0.25, abs(b)) + hkNoise(p * 300.0) * 0.25;
    hkBump = 1.3; hkRough = 0.93; tint = 0.82 + 0.25 * hkH;
  } else { // wool: felted, heavier
    hkH = hkNoise(p * 220.0) * 0.6 + hkNoise(p * 35.0) * 0.4;
    hkBump = 0.7; hkRough = 0.97; tint = 0.84 + 0.24 * hkNoise(p * 7.0);
  }
  diffuseColor.rgb *= tint;
}
`;

const GLSL_BUMP = `
#ifndef HK_LOW
{
  // fade the fine relief out where it would shimmer (far away, or at a glancing angle)
  float fade = clamp(1.0 - length(fwidth(vObj)) * 220.0, 0.0, 1.0);
  vec2 dH = vec2(dFdx(hkH), dFdy(hkH)) * hkBump * 0.0009 * fade;
  vec3 sp = -vViewPosition;
  vec3 sx = dFdx(sp), sy = dFdy(sp);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  vec3 grad = sign(det) * (dH.x * r1 + dH.y * r2);
  normal = normalize(abs(det) * normal - grad);
}
#endif
`;

const mats = new Map<string, THREE.MeshStandardMaterial>();

/**
 * The heroes' material: standard PBR with vertex colours, roughness and metalness from each part's
 * kind, procedural relief and colour variation by kind, the shared figure rim light, and a lift
 * to environment reflections on metal (the scene's IBL is kept dim for the land; steel needs it to
 * read as steel). On the Low tier the relief is left out; the rest is the same.
 */
export function heroMaterial(rimColor: { value: THREE.Color }, rimPower: { value: number }): THREE.MeshStandardMaterial {
  const low = lowTier();
  const key = low ? "low" : "full";
  const had = mats.get(key);
  if (had) return had;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
  m.name = "hero-" + key;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRim = rimColor;
    sh.uniforms.uRimK = rimPower;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float mk;\nvarying float vMk;\nvarying vec3 vObj;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMk = mk;\nvObj = position;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\n${low ? "#define HK_LOW\n" : ""}uniform vec3 uRim; uniform float uRimK;\n${GLSL_NOISE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${GLSL_SURFACE}`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = hkRough;")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = hkMetal;")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${GLSL_BUMP}`)
      .replace("#include <lights_fragment_maps>", "#include <lights_fragment_maps>\nradiance *= 1.0 + 5.0 * hkMetal;\niblIrradiance *= 1.0 + 0.6 * (1.0 - hkMetal);")
      .replace(
        "#include <opaque_fragment>",
        `float rimF = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.6);
         float rimUp = 0.35 + 0.65 * saturate(normal.y * 0.5 + 0.6);
         outgoingLight += uRim * rimF * rimUp * uRimK * (0.35 + diffuseColor.rgb) * (1.0 - 0.5 * hkMetal);
         // skin: a warm wrap of light where it turns from the eye, standing in for light under the skin
         if (int(vMk + 0.5) == 1) outgoingLight += diffuseColor.rgb * vec3(0.5, 0.18, 0.1) * rimF * 0.35;
         outgoingLight += diffuseColor.rgb * 0.05;
         #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => "hero-" + key;
  mats.set(key, m);
  return m;
}
