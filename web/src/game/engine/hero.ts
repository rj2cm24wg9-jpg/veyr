/**
 * The playable body, as every view draws it: the local player in third person, other players, and the character screens.
 *
 * `shared_player_archer_a.glb` (MESHY-21, CC BY 4.0; built by tools/asset-pipeline/hero) holds one skeleton with two
 * bodies on it, `hero` and the thinner `hero_lod1` for the Low tier. Every face carries the part of the outfit it
 * belongs to (`_region`), which is how one painted texture serves every look:
 *   - cloth takes the coat colour chosen at the creator, and the face the chosen skin tone;
 *   - a worn slot repaints its own region as that material (leather, iron, steel, hound hide, black plate);
 *   - regions that do not apply are left out of the index: no hood under a helmet, no quiver without a bow.
 * `shared_player_armour_a.glb` holds the plates that stand off the body, one mesh per slot and style, skinned to the
 * same skeleton. The worn ones are merged, so a fully armoured hero is two draw calls.
 * realskin.ts moves the result.
 */
import * as THREE from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { ModelTemplate } from "./models.ts";
import { loadGobkit } from "../play/gobkit.ts";
import { REAL_SKIN_URL, RealSkin } from "./realskin.ts";
import { ARM_COL, type ArmourLook, type ArmourStyle, type HumanLook, type Rig } from "./rig.ts";
import { foldBind, usedBones } from "./skin.ts";

export const HERO_ARMOUR_URL = "/models/shared_player_armour_a.glb";

/** Face regions written by tools/asset-pipeline/hero/build_hero.py. 0 is plain cloth. */
export const REGION = { cloth: 0, skin: 1, hood: 2, chest: 3, hands: 4, legs: 5, feet: 6, cape: 7, quiver: 8 } as const;
const REGIONS = 9;
export const SLOTS = ["head", "chest", "hands", "legs", "feet"] as const;
type Slot = (typeof SLOTS)[number];
const SLOT_REGION: Record<Slot, number> = { head: REGION.hood, chest: REGION.chest, hands: REGION.hands, legs: REGION.legs, feet: REGION.feet };

/** Mean linear luminance of the painted cloth, face and gear, so a tint keeps the painting's light and dark. */
const LUM = { cloth: 0.115, skin: 0.36, gear: 0.062 };
const METAL: Record<ArmourStyle, [metal: number, rough: number]> = { leather: [0, 0.8], iron: [0.55, 0.52], steel: [0.7, 0.38], hound: [0, 0.95], bk: [0.6, 0.42] };

/** The regions this outfit does not show. */
export function hiddenRegions(armour: ArmourLook | undefined, bow: boolean): number[] {
  const out: number[] = [];
  if (armour?.head && armour.head !== "leather") out.push(REGION.hood);
  if (!bow) out.push(REGION.quiver);
  return out;
}

const variants = new WeakMap<THREE.BufferGeometry, Map<string, THREE.BufferGeometry>>();
/** `geo` without the faces of the hidden regions: the same vertex buffers behind a shorter index, made once each. */
export function withoutRegions(geo: THREE.BufferGeometry, hidden: readonly number[]): THREE.BufferGeometry {
  const region = geo.getAttribute("_region"), index = geo.index;
  if (!region || !index || !hidden.length) return geo;
  const made = variants.get(geo) ?? new Map<string, THREE.BufferGeometry>();
  variants.set(geo, made);
  const key = [...hidden].sort().join();
  let g = made.get(key);
  if (!g) {
    const keep: number[] = [];
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i);
      if (!hidden.includes(Math.round(region.getX(a)))) keep.push(a, index.getX(i + 1), index.getX(i + 2));
    }
    g = new THREE.BufferGeometry();
    for (const [n, at] of Object.entries(geo.attributes)) g.setAttribute(n, at);
    g.setIndex(keep);
    g.boundingBox = geo.boundingBox;
    g.boundingSphere = geo.boundingSphere;
    made.set(key, g);
  }
  return g;
}

/** What the shader needs to dress the painted body: a tint (w = how far to take it) and metal/roughness per region. */
export function heroPalette(look: Pick<HumanLook, "coat" | "skin">, armour: ArmourLook | undefined) {
  const tint = Array.from({ length: REGIONS }, () => new THREE.Vector4(1, 1, 1, 0));
  const pbr = Array.from({ length: REGIONS }, () => new THREE.Vector2(0, 0.86));
  pbr[REGION.skin].y = 0.62;
  for (const slot of SLOTS) {
    const style = armour?.[slot];
    if (!style) continue;
    // under the plates of the chest and legs is darker mail or padding; gloves and boots are the material itself
    const under = slot === "chest" || slot === "legs", r = SLOT_REGION[slot];
    const c = new THREE.Color(ARM_COL[style][!under ? "base" : style === "hound" ? "accent" : "trim"]);
    if (style === "leather") c.multiplyScalar(0.75); // the kit's hide: darker than the old code-built one
    if (under) c.multiplyScalar(0.55);
    tint[r].set(c.r, c.g, c.b, under ? 0.8 : 0.9);
    pbr[r].set(...METAL[style]);
    if (under) pbr[r].set(METAL[style][0] * 0.4, 0.75);
  }
  return { tint, pbr, coat: new THREE.Color(look.coat), skin: new THREE.Color(look.skin) };
}

/** The figure you look at all day must read in shade: it takes more of the sky's light than the scenery, most at its
 *  edges. It is a share of the light that is there, so nothing glows at night. */
const SKYLIT = (k: string) => `#include <lights_fragment_end>
  reflectedLight.indirectDiffuse *= ${k} + 1.6 * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.5);`;

const materials = new Map<string, THREE.MeshStandardMaterial>();
function heroMaterial(src: THREE.MeshStandardMaterial, look: HumanLook, armour: ArmourLook | undefined) {
  const key = [src.uuid, look.coat, look.skin, ...SLOTS.map((s) => armour?.[s] ?? "-")].join();
  const hit = materials.get(key);
  if (hit) return hit;
  const p = heroPalette(look, armour);
  const m = src.clone();
  m.name = "hero";
  m.userData.owner = "shared";
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTint: { value: p.tint }, uPbr: { value: p.pbr }, uCoat: { value: p.coat }, uSkin: { value: p.skin } });
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float _region;\nvarying float vRegion;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRegion = _region;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying float vRegion;\nuniform vec4 uTint[${REGIONS}];\nuniform vec2 uPbr[${REGIONS}];\nuniform vec3 uCoat, uSkin;`)
      .replace("#include <map_fragment>", /* glsl */`#include <map_fragment>
        int region = int(vRegion + 0.5);
        vec3 paintC = diffuseColor.rgb;
        float paintL = dot(paintC, vec3(0.2126, 0.7152, 0.0722));
        // green paint is the coat; the hood and cape are all coat, faded and mended patches included
        float cloth = smoothstep(0.02, 0.2, (paintC.g - max(paintC.r, paintC.b)) / max(paintC.g, 1e-4));
        if (region == ${REGION.hood} || region == ${REGION.cape}) cloth = 1.0;
        paintC = mix(paintC, uCoat * min(paintL / ${LUM.cloth}, 2.2), cloth);
        if (region == ${REGION.skin}) paintC = mix(paintC, uSkin * min(paintL / ${LUM.skin}, 1.4), 0.6 * smoothstep(0.1, 0.3, paintL));
        vec4 gear = uTint[region];
        if (region == ${REGION.cape}) paintC *= vec3(0.66, 0.68, 0.74); // heavier, darker cloth than the coat
        paintC = mix(paintC, gear.rgb * clamp(paintL / ${LUM.gear}, 0.35, 1.7), gear.a * (region == ${REGION.hood} ? 1.0 : 1.0 - 0.85 * cloth)); // coat cloth shows between the plates
        diffuseColor.rgb = paintC;`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = uPbr[region].y;")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = uPbr[region].x;")
      .replace("#include <lights_fragment_end>", SKYLIT("1.9"));
  };
  m.customProgramCacheKey = () => "hero";
  materials.set(key, m);
  return m;
}

let plate: THREE.MeshStandardMaterial | null = null;
/** One material for every plate: colour, metal and roughness ride on the vertices. */
function plateMaterial() {
  if (plate) return plate;
  plate = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  plate.name = "hero-armour";
  plate.userData.owner = "shared";
  plate.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 _pbr;\nvarying vec2 vPlate;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPlate = _pbr;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vPlate;")
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = vPlate.y;")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = vPlate.x;")
      .replace("#include <lights_fragment_end>", SKYLIT("1.15"));
  };
  plate.customProgramCacheKey = () => "hero-armour";
  return plate;
}

const outfits = new Map<string, THREE.BufferGeometry | null>();
/** The plates of every worn piece as one geometry (kept for the session: a handful of outfits, a few KB each). */
export function outfitGeometry(kit: ModelTemplate, armour: ArmourLook): THREE.BufferGeometry | null {
  const names = SLOTS.flatMap((s) => (armour[s] ? [`${s}_${armour[s]}`] : []));
  const key = names.join();
  if (outfits.has(key)) return outfits.get(key)!;
  const parts: THREE.BufferGeometry[] = [];
  kit.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh && names.includes(o.name)) parts.push((o as THREE.Mesh).geometry); });
  const g = parts.length ? mergeGeometries(parts, false) : null;
  outfits.set(key, g);
  return g;
}

/** The body, and the plates too when `armour` is worn. Rejects only without the body: the plates have a stand-in. */
export async function loadHero(armour: ArmourLook | undefined): Promise<{ tpl: ModelTemplate; kit: ModelTemplate | null }> {
  const worn = !!armour && SLOTS.some((s) => armour[s]);
  const [tpl, kit] = await Promise.all([loadGobkit(REAL_SKIN_URL), worn ? loadGobkit(HERO_ARMOUR_URL).catch(() => null) : null]);
  return { tpl, kit };
}

/** Dresses `rig` in the hero: the painted body, its plates, and the RealSkin that moves both with the rig. */
export function wearHero(rig: Rig, tpl: ModelTemplate, look: HumanLook, options: { kit?: ModelTemplate | null; low?: boolean; bow?: boolean } = {}): RealSkin {
  const model = clone(tpl.scene);
  const bodies: THREE.SkinnedMesh[] = [];
  model.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) bodies.push(o as THREE.SkinnedMesh); });
  const body = bodies.find((b) => b.name === (options.low ? "hero_lod1" : "hero")) ?? bodies[0];
  for (const b of bodies) if (b !== body) b.removeFromParent();
  const kit = options.kit ?? null, armour = look.armour;
  const full = body.geometry;
  // the plates replace the hood; without them the old code-built pieces are worn over it
  const dress = (bow: boolean) => {
    body.geometry = withoutRegions(full, hiddenRegions(kit ? armour : undefined, bow));
    body.geometry.userData.owner = "shared";
  };
  dress(!!options.bow);
  body.material = heroMaterial(body.material as THREE.MeshStandardMaterial, look, armour);
  let plates: THREE.SkinnedMesh | null = null;
  const geo = kit && armour ? outfitGeometry(kit, armour) : null;
  if (geo) {
    let from: THREE.SkinnedMesh | null = null;
    kit!.scene.traverse((o) => { if (!from && (o as THREE.SkinnedMesh).isSkinnedMesh) from = o as THREE.SkinnedMesh; });
    const src = from as THREE.SkinnedMesh | null;
    const order = src?.skeleton.bones.map((b) => body.skeleton.bones.findIndex((x) => x.name === b.name)) ?? [];
    const same = !!src && order.length === body.skeleton.bones.length && order.every((v, i) => v === i);
    const bind = same ? foldBind(body.skeleton.boneInverses, src!.skeleton.boneInverses, src!.bindMatrix, usedBones(geo), 1e-3) : null;
    if (bind) {
      plates = new THREE.SkinnedMesh(geo, plateMaterial());
      plates.name = "hero-armour";
      plates.castShadow = plates.receiveShadow = true;
      plates.frustumCulled = false;
      body.parent!.add(plates);
      plates.bind(body.skeleton, bind);
    }
  }
  // geometry and materials are shared by every hero: tearing one down must not free them
  for (const m of [body, plates]) if (m) m.geometry.userData.owner = "shared";
  const skin = new RealSkin(rig, model, { plates, clips: tpl.clips });
  skin.onBow = dress;
  return skin;
}
