import * as THREE from "three";
import { Batch, boxUV } from "../engine/kit";
import type { Mats } from "../engine/materials";
import { lowTier } from "../engine/lowTier";
import { NIGHT_SLOTS, type NightKind, type NightSlot } from "../data/night";
import { ZONES, type ZoneId } from "../data/zones";
import { Frame, put, type Ctx } from "./props";
import type { Colliders } from "./collide";

/**
 * NIGHT-01: the places the night's creatures come from, dressed so a player can read them by day: webs and
 * cocoons where spiders nest, a cold camp the warg's pack has picked over, graves where the dead archers stand,
 * a den of bones under a bear's rocks, crystals and slime where the cave things live.
 *
 * Everything goes through the Batch, so a zone's haunts are one mesh per material (four or five draw calls);
 * webs and crystals get a material each of their own, shared by every zone. On Low the solid pieces share the one
 * flat vertex-coloured material, so a zone's haunts cost two or three calls.
 */

type Kind = "web" | "camp" | "graves" | "den" | "slime" | "roost";

const KIND_OF: Record<NightKind, Kind> = {
  spider: "web", spiderling: "web", broodmother: "web",
  warg: "camp", gravewolf: "camp",
  skel_archer: "graves", wraith: "graves",
  bear: "den", ooze: "slime", bat: "roost",
};

let webMat: THREE.MeshStandardMaterial | null = null;
let crystalMat: THREE.MeshStandardMaterial | null = null;
let slimeMat: THREE.MeshStandardMaterial | null = null;
const mats = () => {
  webMat ??= new THREE.MeshStandardMaterial({ color: 0xe8e6f0, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false, roughness: 0.6, vertexColors: true });
  crystalMat ??= new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x6a48c8, emissiveIntensity: 0.9, roughness: 0.2, metalness: 0.1, vertexColors: true, flatShading: true });
  slimeMat ??= new THREE.MeshStandardMaterial({ color: 0x7aa040, emissive: 0x2a4010, emissiveIntensity: 0.5, roughness: 0.15, transparent: true, opacity: 0.8, vertexColors: true });
  return { web: webMat, crystal: crystalMat, slime: slimeMat };
};

/** A deterministic 0..1 stream for one haunt. */
function stream(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The haunts of one zone, built under `parent`. Returns the dressed group (empty when the zone has none). */
export function buildHaunts(zone: ZoneId, M: Mats, col: Colliders | null, groundAt: (x: number, z: number) => number, parent: THREE.Object3D) {
  const root = new THREE.Group();
  root.name = "haunts-" + zone;
  const groups = new Map<string, NightSlot[]>();
  for (const s of NIGHT_SLOTS) if (s.zone === zone) groups.set(s.group, [...(groups.get(s.group) ?? []), s]);
  if (!groups.size) return root;
  const batch = new Batch();
  if (lowTier()) {
    const flat = M.flat;
    M = { ...M, bark: flat, stoneGrey: flat, stoneDark: flat, plaster: flat, planks: flat, planksDark: flat };
    const add = batch.add.bind(batch); // the batch groups by name: one name for the one material
    batch.add = (key, mat, geo, shadow) => add(mat === flat ? "flat" : key, mat, geo, shadow);
  }
  const ctx: Ctx = { batch, M, col: col as Colliders, h: groundAt, glows: [], smoke: [], fires: [], lamps: [] };
  const extra = mats();
  const ox = ZONES[zone].ox;
  const cave = zone === "mine";
  for (const [id, list] of groups) {
    const cx = ox + list.reduce((a, s) => a + s.x, 0) / list.length;
    const cz = list.reduce((a, s) => a + s.z, 0) / list.length;
    const r = stream(id);
    const kind = KIND_OF[list[0].kind];
    const at = (dx: number, dz: number, rot = r() * Math.PI * 2) => new Frame(cx + dx, groundAt(cx + dx, cz + dz), cz + dz, rot);
    const ring = (n: number, rad: number) => Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2 + r() * 0.6;
      const d = rad * (0.6 + r() * 0.5);
      return [Math.sin(a) * d, Math.cos(a) * d] as const;
    });
    const bones = (n: number, rad: number) => {
      for (const [dx, dz] of ring(n, rad)) {
        const f = at(dx, dz);
        put(ctx, "flat", new THREE.CylinderGeometry(0.035, 0.045, 0.5 + r() * 0.3, 5), f, 0, 0.04, 0, Math.PI / 2, 0, r() * 0.4, 0xd8d0bc, false);
        if (r() < 0.35) put(ctx, "flat", new THREE.SphereGeometry(0.11, 7, 5), f, 0.25, 0.08, 0.1, 0, 0, 0, 0xd0c8b0, false);
      }
    };
    if (kind === "web") {
      // sheets slung between posts of dead wood, cocoons hung or lying under them
      for (const [dx, dz] of ring(cave ? 3 : 5, cave ? 3 : 5)) {
        const f = at(dx, dz);
        const hgt = 1.8 + r() * 1.4;
        put(ctx, "bark", new THREE.CylinderGeometry(0.09, 0.14, hgt, 6), f, 0, hgt / 2, 0, (r() - 0.5) * 0.25, 0, (r() - 0.5) * 0.25, 0x5a4a3a);
        const sheet = new THREE.PlaneGeometry(2.4 + r() * 1.6, 1.6 + r(), 6, 4);
        const p = sheet.getAttribute("position");
        for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 1.3) * 0.25 + (r() - 0.5) * 0.08);
        tintGeo(sheet, 0xffffff);
        sheet.rotateY(r() * Math.PI).translate(0, hgt * 0.62, 0).applyMatrix4(f.m);
        batch.add("web", extra.web, sheet, false);
        if (r() < 0.6) {
          const cocoon = new THREE.SphereGeometry(0.28, 8, 6).scale(1, 1.7, 1);
          put(ctx, "flat", cocoon, f, 0.7, r() < 0.5 ? 0.3 : hgt * 0.5, 0.2, 0, 0, 0.2, 0xd8d4cc, false);
        }
      }
      bones(4, 3);
    } else if (kind === "camp") {
      // a cold fire ring, a collapsed tent, a cart with its wheel off: whoever camped here did not leave
      const fire = at(0, 0);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        put(ctx, "stoneGrey", new THREE.DodecahedronGeometry(0.2 + r() * 0.08, 0), fire, Math.sin(a) * 0.75, 0.1, Math.cos(a) * 0.75, r(), r(), r(), 0x6a6660);
      }
      put(ctx, "planksDark", new THREE.CylinderGeometry(0.06, 0.06, 0.9, 5), fire, 0, 0.06, 0, Math.PI / 2, 0.5, 0, 0x2a2420, false);
      put(ctx, "planksDark", new THREE.CylinderGeometry(0.06, 0.06, 0.8, 5), fire, 0.1, 0.1, 0.1, Math.PI / 2, -0.7, 0, 0x2a2420, false);
      const tent = at(3.2, -1.5);
      put(ctx, "plaster", new THREE.ConeGeometry(1.4, 1.3, 4, 1, true), tent, 0, 0.5, 0, 0.35, Math.PI / 4, 0.2, 0x8a7a5e);
      put(ctx, "planksDark", new THREE.CylinderGeometry(0.04, 0.04, 2.2, 5), tent, 0.3, 0.9, 0, 0, 0, 0.6, 0x4a3a2a);
      const cart = at(-3.5, 2.2);
      put(ctx, "planks", boxUV(2.2, 0.12, 1.2), cart, 0, 0.55, 0, 0, 0, 0.22, 0x6a5038);
      put(ctx, "planks", boxUV(2.2, 0.4, 0.06), cart, 0, 0.8, 0.58, 0, 0, 0.22, 0x6a5038);
      put(ctx, "planksDark", new THREE.TorusGeometry(0.45, 0.06, 5, 12), cart, 0.6, 0.47, 0.66, 0, 0, 0, 0x3a2c20);
      put(ctx, "planksDark", new THREE.TorusGeometry(0.45, 0.06, 5, 12), cart, -1.6, 0.07, 1.4, Math.PI / 2, 0, 0.3, 0x3a2c20, false);
      col?.circle(cart.x, cart.z, 1.1);
      bones(6, 5);
    } else if (kind === "graves") {
      // a row of leaning headstones, one grave open
      const rot = r() * Math.PI;
      for (let i = 0; i < 6; i++) {
        const f = new Frame(cx + Math.cos(rot) * (i - 2.5) * 1.6, 0, cz - Math.sin(rot) * (i - 2.5) * 1.6, rot);
        f.m.setPosition(f.x, groundAt(f.x, f.z), f.z);
        const lean = (r() - 0.5) * 0.4;
        if (i === 3) {
          put(ctx, "stoneDark", boxUV(0.9, 0.12, 1.9), f, 0, -0.02, 1.2, 0, 0, 0, 0x2a2622, false);
          put(ctx, "flat", boxUV(0.8, 0.3, 0.5), f, 0.8, 0.1, 1.2, 0, 0.4, 0, 0x4a3e30);
        }
        put(ctx, "stoneGrey", boxUV(0.6, 1.0, 0.16), f, 0, 0.42, 0, lean, 0, lean * 0.6, 0x77736b);
        put(ctx, "stoneGrey", new THREE.CylinderGeometry(0.3, 0.3, 0.16, 8, 1, false, 0, Math.PI), f, 0, 0.9, 0, Math.PI / 2, Math.PI / 2, lean * 0.6, 0x77736b);
      }
      bones(3, 3);
    } else if (kind === "den") {
      for (const [dx, dz] of ring(5, 3.5)) {
        const f = at(dx, dz);
        const s = 0.8 + r() * 0.9;
        put(ctx, "stoneGrey", new THREE.DodecahedronGeometry(s, 0).scale(1.2, 0.7, 1), f, 0, s * 0.35, 0, 0, r() * 3, 0, 0x6a665e);
        col?.circle(f.x, f.z, s * 0.9);
      }
      const log = at(0.5, 1);
      put(ctx, "bark", new THREE.CylinderGeometry(0.3, 0.36, 3.2, 8), log, 0, 0.3, 0, Math.PI / 2, 0, 0.1, 0x5a4636);
      bones(7, 2.2);
    } else if (kind === "slime") {
      for (const [dx, dz] of ring(5, 3)) {
        const puddle = new THREE.CircleGeometry(0.5 + r() * 0.8, 10);
        tintGeo(puddle, 0xffffff);
        const f = at(dx, dz);
        puddle.rotateX(-Math.PI / 2).translate(0, 0.03, 0).applyMatrix4(f.m);
        batch.add("slime", extra.slime, puddle, false);
      }
    } else if (kind === "roost") {
      // droppings and bones under a dead tree
      const f = at(0, 0);
      put(ctx, "bark", new THREE.CylinderGeometry(0.18, 0.32, 4.5, 7), f, 0, 2.2, 0, 0.05, 0, 0.05, 0x4a3e34);
      put(ctx, "bark", new THREE.CylinderGeometry(0.07, 0.12, 2, 5), f, 0.6, 3.6, 0, 0, 0, -0.9, 0x4a3e34);
      put(ctx, "bark", new THREE.CylinderGeometry(0.06, 0.1, 1.6, 5), f, -0.5, 3.2, 0.2, 0.3, 0, 0.8, 0x4a3e34);
      col?.circle(f.x, f.z, 0.4);
      bones(4, 2);
    }
    if (cave) {
      // the mine's haunts glitter: a cluster of violet crystal by each
      for (const [dx, dz] of ring(3, 2.5)) {
        const f = at(dx, dz);
        for (let k = 0; k < 4; k++) {
          const c = new THREE.OctahedronGeometry(0.16 + r() * 0.12, 0).scale(1, 2.6, 1);
          tintGeo(c, 0xffffff);
          c.rotateZ((r() - 0.5) * 0.9).rotateX((r() - 0.5) * 0.9).translate((r() - 0.5) * 0.5, 0.3, (r() - 0.5) * 0.5).applyMatrix4(f.m);
          batch.add("crystal", extra.crystal, c, false);
        }
      }
    }
  }
  batch.build(root);
  parent.add(root);
  return root;
}

function tintGeo(g: THREE.BufferGeometry, color: number) {
  const c = new THREE.Color(color);
  const n = g.getAttribute("position").count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
}
