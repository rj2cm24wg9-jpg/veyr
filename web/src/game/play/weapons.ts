import * as THREE from "three";
import { flatten } from "../engine/kit.ts";
import { BRONZE_COL } from "../engine/bronze-armour.ts";
import { bronzeShield } from "./bronze-shield.ts";
import { SILVER_COL } from "../engine/silver-armour.ts";
import { silverShield } from "./silver-shield.ts";
import { GOLD_COL, RUBY } from "../engine/gold-armour.ts";
import { amethystStaff } from "./amethyst-staff.ts";
import { oakBuckler, oakShield } from "./early-shields.ts";
import { PLAY_ITEMS as ITEMS } from "../data/items.ts";

const heldMat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 50, specular: 0x444444 });

/** Held-item models. Built along +y from the grip; the hand socket turns +y forward. */

const phong = (color: number, shininess = 40) => new THREE.MeshPhongMaterial({ color, shininess, specular: 0x444444 });
const lam = (color: number) => new THREE.MeshLambertMaterial({ color });

function mesh(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  o.castShadow = true;
  return o;
}

function blade(len: number, w: number, color: number, shininess = 70) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2.4, len * 0.85);
  s.lineTo(0, len);
  s.lineTo(-w / 2.4, len * 0.85);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 1 });
  g.translate(0, 0, -0.01);
  return mesh(g, phong(color, shininess));
}

/** What other players are told about a shield: 1 wood, 2 iron, 3 steel, 4 grave iron (any non-zero still reads as "has a shield"). */
const SHIELD_SENT = ["shield", "shield", "arm_iron_shield", "arm_steel_kite", "arm_gi_shield", "arm_home_bronze_shield", "arm_home_silver_shield", "arm_home_band_shield", "arm_oak_shield", "arm_home_buckler"];
export const shieldCode = (id: string | undefined) => (id === "arm_oak_shield" ? 8 : id === "arm_home_buckler" ? 9 : id === "arm_home_band_shield" ? 7 : id === "arm_home_silver_shield" ? 6 : id === "arm_home_bronze_shield" ? 5 : id === "arm_gi_shield" ? 4 : id === "arm_steel_kite" ? 3 : id === "arm_iron_shield" ? 2 : 1);
export const shieldSent = (code: number) => SHIELD_SENT[code] ?? "shield";

export function weaponModel(id: string): THREE.Group {
  const raw = buildWeapon(id);
  const out = new THREE.Group();
  if (GLB_HELD[id]) wearGlb(out, id);
  if (!raw.children.length) return out;
  const m = flatten(raw, heldMat);
  m.castShadow = true;
  out.add(m);
  if (id === "hammer") meshyHammer(out, m);
  return out;
}

/** MESHY-20: the smith's hammer is the Stonebound Hammer model once it has loaded (the code-built one stands in until then, or if it fails). */
const HAMMER = "/models/shared_weapon_hammer_stonebound.glb";
/** Off on the Low tier (set by Game.ts): there the modelled hammer is a net addition (+1 call, +1.8k tris in the Hearthfen square), so the code-built one stays. */
export const heldModels = { hammer: true };
function meshyHammer(out: THREE.Group, stand: THREE.Object3D) {
  if (!heldModels.hammer) return;
  // loaded on demand: gobkit.ts needs the browser (loaders, import.meta.env), and the node tests import this file
  import("./gobkit").then((g) => g.loadGobkit(HAMMER)).then((t) => {
    t.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.userData.owner = "shared";
      for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) mat.userData.owner = "shared";
    });
    const h = t.scene.clone(true);
    // modelled from the handle's foot (y = 0); the hand holds it a hand's width up
    h.scale.setScalar(0.9);
    h.position.y = -0.11;
    out.remove(stand);
    out.add(h);
  }, () => {});
}

function buildWeapon(id: string): THREE.Group {
  const g = new THREE.Group();
  const grip = lam(0x3c2a1c);
  switch (id) {
    case "arm_oak_shield":
      oakShield(g);
      break;
    case "arm_home_buckler":
      oakBuckler(g);
      break;
    case "wpn_stone_knife": {
      g.add(mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.16, 6), lam(0x7a5e40), 0, 0.02, 0));
      g.add(mesh(new THREE.TorusGeometry(0.03, 0.01, 4, 8), lam(0xb59a55), 0, 0.08, 0, Math.PI / 2));
      const b = blade(0.22, 0.06, 0x2e2d2b, 20);
      b.position.y = 0.1;
      g.add(b);
      break;
    }
    case "wpn_copper_sword":
    case "wpn_iron_sword": {
      const steel = id === "wpn_iron_sword" ? 0x9aa0a6 : 0xc07a42;
      g.add(mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.2, 6), grip, 0, 0.02, 0));
      g.add(mesh(new THREE.SphereGeometry(0.04, 6, 5), phong(0x8a6a40), 0, -0.1, 0));
      g.add(mesh(new THREE.BoxGeometry(0.24, 0.03, 0.05), phong(id === "wpn_iron_sword" ? 0x55595e : 0x8a5a30), 0, 0.13, 0));
      const b = blade(id === "wpn_iron_sword" ? 0.85 : 0.75, 0.07, steel, 90);
      b.position.y = 0.14;
      g.add(b);
      break;
    }
    case "wpn_cookie_blade": {
      g.add(mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.22, 8), lam(0x8e2f2f), 0, 0.02, 0));
      g.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 12), lam(0x1c1916), 0, -0.11, 0, 0, 0, 0));
      g.add(mesh(new THREE.TorusGeometry(0.09, 0.02, 6, 12), phong(0xb5893a, 80), 0, 0.15, 0, 0, Math.PI / 2, 0));
      const b = blade(0.82, 0.1, 0x8e2f2f, 10);
      b.position.y = 0.16;
      g.add(b);
      const edge = blade(0.84, 0.05, 0xd4a64a, 100);
      edge.position.set(0, 0.15, 0.012);
      g.add(edge);
      break;
    }
    case "wpn_stone_pick":
    case "wpn_copper_pick":
    case "wpn_cookie_pick": {
      const haft = id === "wpn_cookie_pick" ? lam(0x8e2f2f) : lam(0x7a5e40);
      const head = id === "wpn_cookie_pick" ? phong(0xb5893a, 90) : id === "wpn_copper_pick" ? phong(0xc07a42, 60) : lam(0x6a6660);
      g.add(mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.75, 6), haft, 0, 0.28, 0));
      const pick = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.42, 5), head);
      pick.rotation.z = Math.PI / 2;
      pick.position.set(0.18, 0.62, 0);
      pick.castShadow = true;
      g.add(pick);
      g.add(mesh(new THREE.BoxGeometry(0.12, 0.08, 0.08), head, -0.04, 0.62, 0));
      break;
    }
    case "wpn_smacko": {
      g.add(mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.18, 6), grip, 0, 0.02, 0));
      g.add(mesh(new THREE.SphereGeometry(0.05, 8, 6), phong(0xb5893a, 90), 0, 0.13, 0));
      const b = blade(0.7, 0.06, 0xb0b4b8, 90);
      b.position.y = 0.15;
      g.add(b);
      break;
    }
    case "shield": {
      const s = mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.07, 14), lam(0x7a5e40), 0, 0, 0, Math.PI / 2, 0, 0);
      g.add(s);
      g.add(mesh(new THREE.TorusGeometry(0.31, 0.03, 5, 16), lam(0x4a3a2a), 0, 0, 0, 0, 0, 0));
      g.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 8), phong(0x55595e), 0, 0, 0.05, Math.PI / 2, 0, 0));
      break;
    }
    case "club": {
      g.add(mesh(new THREE.CylinderGeometry(0.05, 0.025, 0.7, 6), lam(0xd8ccb4), 0, 0.3, 0));
      g.add(mesh(new THREE.SphereGeometry(0.08, 6, 5), lam(0xd8ccb4), 0, 0.66, 0));
      break;
    }
    case "bigclub": {
      g.add(mesh(new THREE.CylinderGeometry(0.11, 0.04, 1.2, 7), lam(0x5b4632), 0, 0.5, 0));
      for (let i = 0; i < 4; i++) g.add(mesh(new THREE.ConeGeometry(0.03, 0.12, 4), lam(0x55595e), Math.cos(i * 1.6) * 0.1, 0.9, Math.sin(i * 1.6) * 0.1, 0, 0, Math.cos(i * 1.6) * -1.5));
      break;
    }
    case "spear": {
      g.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.6, 5), lam(0x6a5440), 0, 0.4, 0));
      g.add(mesh(new THREE.ConeGeometry(0.04, 0.22, 4), lam(0x2e2d2b), 0, 1.3, 0));
      break;
    }
    case "musket": {
      g.add(mesh(new THREE.BoxGeometry(0.06, 0.9, 0.08), lam(0x5b4632), 0, 0.2, 0));
      g.add(mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 6), phong(0x55595e), 0, 0.85, 0.02));
      g.add(mesh(new THREE.ConeGeometry(0.02, 0.3, 4), phong(0xd0d4d8, 90), 0, 1.25, 0.02));
      break;
    }
    case "lantern": {
      g.add(mesh(new THREE.BoxGeometry(0.14, 0.18, 0.14), new THREE.MeshBasicMaterial({ color: 0xffc070 }), 0, -0.15, 0));
      break;
    }
    case "hammer": {
      g.add(mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.4, 6), lam(0x7a5e40), 0, 0.15, 0));
      g.add(mesh(new THREE.BoxGeometry(0.16, 0.08, 0.08), phong(0x55595e), 0, 0.34, 0));
      break;
    }
    default:
      familyModel(g, id, grip);
  }
  return g;
}

/** Metal by tier: iron grey, steel bright, black iron near-black; a few items have their own. */
/** Grave iron: the moss-green metal and bone of its armour. */
const isGrave = (id: string) => id.startsWith("wpn_graveiron_") || id === "wpn_grave_blade";
const GRAVE = { metal: 0x6f8a7a, bone: 0xc2b79c, verdigris: 0x5fa88c };

function metalOf(id: string, tier: number) {
  if (isGrave(id)) return GRAVE.metal;
  if (id === "wpn_ember_sword") return 0xd8a070;
  if (id === "wpn_finlay_longsword") return 0x2a2c30;
  if (id === "wpn_fangbreaker") return 0xe8e0cc;
  if (id.startsWith("wpn_home_bronze_")) return BRONZE_COL.base; // yellower than copper
  if (id.startsWith("wpn_home_silver_")) return SILVER_COL.base;
  if (id === "wpn_home_gold_greatsword") return GOLD_COL.base;
  if (id === "wpn_home_ruby_blade") return RUBY;
  return tier === 6 ? 0x55535f : tier > 6 ? 0x34363a : tier >= 5 ? 0xc8ccd2 : tier >= 4 ? 0x9aa0a6 : 0xc07a42;
}

/** Weapons and shields without a hand-made model: built from their family and tier. */
function familyModel(g: THREE.Group, id: string, grip: THREE.Material) {
  const d = ITEMS[id];
  if (!d) return;
  const metal = metalOf(id, d.tier);
  switch (d.family) {
    case "sword":
    case "greatsword": {
      const big = d.family === "greatsword";
      g.add(mesh(new THREE.CylinderGeometry(0.022, 0.024, big ? 0.34 : 0.2, 6), grip, 0, big ? -0.04 : 0.02, 0));
      g.add(mesh(new THREE.SphereGeometry(big ? 0.05 : 0.04, 6, 5), phong(0x8a6a40), 0, big ? -0.22 : -0.1, 0));
      g.add(mesh(new THREE.BoxGeometry(big ? 0.34 : 0.24, 0.035, 0.05), phong(isGrave(id) ? GRAVE.bone : id.startsWith("wpn_home_silver_") ? SILVER_COL.accent : id === "wpn_home_gold_greatsword" ? GOLD_COL.accent : id === "wpn_home_ruby_blade" ? GOLD_COL.base : d.tier === 6 ? 0xb89244 : d.tier > 6 ? 0x1c1c20 : 0x55595e), 0, 0.13, 0));
      if (isGrave(id)) g.add(mesh(new THREE.OctahedronGeometry(0.035), phong(GRAVE.verdigris, 80), 0, 0.135, 0.035));
      if (id === "wpn_home_gold_greatsword") g.add(mesh(new THREE.OctahedronGeometry(0.045), phong(RUBY, 90), 0, 0.135, 0.035));
      const b = blade(big ? 1.15 : 0.88, big ? 0.095 : 0.07, metal, 100);
      b.position.y = 0.14;
      g.add(b);
      if (id === "wpn_ember_sword") g.add(mesh(new THREE.BoxGeometry(0.02, 0.6, 0.012), new THREE.MeshBasicMaterial({ color: 0xff8a30 }), 0, 0.5, 0.012));
      break;
    }
    case "dagger": {
      g.add(mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.14, 6), grip, 0, 0.02, 0));
      g.add(mesh(new THREE.BoxGeometry(0.14, 0.025, 0.04), phong(isGrave(id) ? GRAVE.bone : 0x55595e), 0, 0.1, 0));
      const b = blade(0.32, 0.055, metal, 100);
      b.position.y = 0.11;
      g.add(b);
      break;
    }
    case "axe": {
      g.add(mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.78, 6), lam(0x6a4e34), 0, 0.28, 0));
      const head = mesh(new THREE.BoxGeometry(0.03, 0.2, 0.22), phong(metal, 80), 0, 0.6, 0.1);
      g.add(head);
      g.add(mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 10, 1, false, 0, Math.PI), phong(metal, 90), 0, 0.6, 0.2, 0, 0, Math.PI / 2));
      if (isGrave(id)) g.add(mesh(new THREE.ConeGeometry(0.035, 0.17, 5), phong(GRAVE.bone), 0, 0.73, 0));
      break;
    }
    case "mace": {
      g.add(mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.6, 6), grip, 0, 0.2, 0));
      g.add(mesh(new THREE.SphereGeometry(0.075, 8, 6), phong(metal, 80), 0, 0.53, 0));
      if (d.tier === 6) g.add(mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.05, 8), phong(0xb89244, 70), 0, 0.43, 0));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.add(mesh(new THREE.BoxGeometry(0.02, 0.14, 0.06), phong(metal, 80), Math.cos(a) * 0.07, 0.53, Math.sin(a) * 0.07, 0, -a, 0));
      }
      break;
    }
    case "spear": {
      g.add(mesh(new THREE.CylinderGeometry(0.02, 0.022, 1.7, 6), lam(0x7a5e40), 0, 0.5, 0));
      g.add(mesh(new THREE.ConeGeometry(0.05, 0.28, 4), phong(metal, 90), 0, 1.48, 0));
      break;
    }
    case "staff": {
      if (id === "wpn_amethyst_staff") { amethystStaff(g); break; }
      // MAGE-01: a pole with a stone in the crook (until a hand-made model covers the id); the stone follows the tier
      const STONE: Record<string, number> = { wpn_ash_staff: 0xff8a30, wpn_oak_staff: 0xffa040, wpn_ironwood_staff: 0xffc060, wpn_amethyst_staff: 0x9a5ad8, wpn_grave_staff: 0xc0302a };
      g.add(mesh(new THREE.CylinderGeometry(0.022, 0.026, 1.7, 6), lam(d.tier >= 5 ? 0x3a3530 : 0x7a5e40), 0, 0.5, 0));
      g.add(mesh(new THREE.OctahedronGeometry(0.06), phong(STONE[id] ?? 0xff8a30, 60), 0, 1.42, 0));
      break;
    }
    case "pick": {
      g.add(mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.62, 6), lam(0x6a4e34), 0, 0.22, 0));
      const head = mesh(new THREE.CylinderGeometry(0.025, 0.012, 0.46, 5), phong(metal, 80), 0, 0.5, 0, 0, 0, Math.PI / 2);
      g.add(head);
      break;
    }
    case "shield": {
      if (id === "arm_home_bronze_shield") { bronzeShield(g); break; }
      if (id === "arm_home_silver_shield") { silverShield(g); break; }
      if (id === "arm_gi_shield") {
        // the Grave Iron Ward: a tall coffin of a shield, bone-crossed
        const coffin = (k: number, depth: number) => {
          const sh = new THREE.Shape([[-0.17, 0.4], [0.17, 0.4], [0.27, 0.2], [0.14, -0.4], [-0.14, -0.4], [-0.27, 0.2]].map(([x, y]) => new THREE.Vector2(x * k, y * k)));
          return new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
        };
        g.add(mesh(coffin(1.06, 0.04), phong(GRAVE.bone, 20)));
        g.add(mesh(coffin(0.94, 0.06), phong(GRAVE.metal, 60)));
        for (const [bw, bh, y] of [[0.055, 0.66, 0], [0.4, 0.055, 0.17]] as const) g.add(mesh(new THREE.BoxGeometry(bw, bh, 0.02), phong(GRAVE.bone, 20), 0, y, 0.038));
        g.add(mesh(new THREE.OctahedronGeometry(0.065), phong(GRAVE.verdigris, 90), 0, 0.17, 0.055));
        break;
      }
      if (id === "arm_steel_kite") {
        // wide at the shoulders, narrow at the foot, flat: turned and flattened in the geometry so it stands upright, face on +z
        const kite = new THREE.CylinderGeometry(0.3, 0.12, 0.74, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.18);
        g.add(mesh(kite, phong(0x9aa0a6, 70)));
      } else {
        g.add(mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.07, 6), phong(0x8a94a4, 60), 0, 0, 0, Math.PI / 2, 0, 0));
        g.add(mesh(new THREE.TorusGeometry(0.33, 0.025, 5, 6), phong(0x8a7a5a), 0, 0, 0));
      }
      g.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 8), phong(0x55595e), 0, 0, 0.05, Math.PI / 2, 0, 0));
      break;
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Artwork 18: held items whose model is a CC0 GLB (3dassets.dev, CREDITS.md). The hand-built model above is what shows until
// the GLB has loaded (and for good if it never does); then the GLB, merged into one vertex-coloured mesh like the rest, replaces it.
// The files lie flat with their base on y = 0 (the asset gate); `rot` and `at` stand them up on the held-item frame
// (built along +y from the grip, a shield's face on +z), `scale` sizes them to the item.

type GlbHeld = { url: string; rot: [number, number, number]; at: [number, number, number]; scale: number };
export const GLB_HELD: Record<string, GlbHeld> = {
  // the seax is a long knife: it stands in for the Steel Dagger. Grip at the origin, blade tip about 0.43 m up like the dagger's.
  wpn_steel_dagger: { url: "/models/shared_weapon_seax_a.glb", rot: [-Math.PI / 2, 0, 0], at: [0, 0.17, 0], scale: 0.75 },
  // the steel buckler stands in for the Ironband Shield (a banded round shield): disc face on +z, centred on the hand
  arm_home_band_shield: { url: "/models/shared_shield_buckler_steel.glb", rot: [Math.PI / 2, 0, 0], at: [0, 0, -0.101], scale: 1.5 },
};

const glbGeo = new Map<string, Promise<THREE.BufferGeometry | null>>();

/** The merged geometry of a held GLB, loaded once. Null when it cannot be loaded. */
function loadHeldGeometry(url: string) {
  let p = glbGeo.get(url);
  if (!p) {
    // the loader pulls in the whole engine: it is imported when first needed, so that this file stays light for its tests
    p = import("../engine/models").then(({ loadModel }) => loadModel(url)).then(
      (tpl) => flatten(tpl.scene, heldMat).geometry,
      () => null,
    );
    glbGeo.set(url, p);
  }
  return p;
}

/** Puts the GLB model of held item `id` in `out` once loaded, in place of whatever was built there. */
function wearGlb(out: THREE.Group, id: string) {
  const h = GLB_HELD[id];
  void loadHeldGeometry(h.url).then((geo) => {
    if (!geo) return;
    const m = new THREE.Mesh(geo.clone(), heldMat);
    m.castShadow = true;
    m.rotation.set(...h.rot);
    m.scale.setScalar(h.scale);
    m.position.set(...h.at);
    for (const c of [...out.children]) {
      out.remove(c);
      (c as THREE.Mesh).geometry?.dispose();
    }
    out.add(m);
  });
}
