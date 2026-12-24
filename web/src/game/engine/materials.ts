import { homeWindows } from "./home-windows.ts";
import * as THREE from "three";
import { leafLit, painted, windy, windyBaked, windyStems } from "./kit.ts";
import { wooded } from "../look/wood-shader.ts";
import { surface, withRelief } from "./surface.ts";
import { fabric, scanRelief, type Fabric } from "../look/fabric.ts";
import {
  foliageTex,
  barkTex, fernTex, flagstoneTex, nurseryPaintTex, planksTex, plasterTex, reliefTex, shingleTex, stoneTex, thatchTex, wallpaperTex, wheatTex, type ReliefOptions,
} from "./textures.ts";

export const fernMaterial = () =>
  leafLit(painted(windy(new THREE.MeshStandardMaterial({ vertexColors: true, map: fernTex(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.98 }), 0.08, 0.1, 1), 0.6));

/** Shared materials. Vertex colour multiplies the map, so one material serves many tints. */
import { frosted } from "./ground.ts";

export function makeMaterials() {
  // Keep the factory as the one place where shared world materials are made.  The
  // canvas maps are cached by textures.ts, so each entry below reuses the existing
  // atlas rather than allocating a second image for the PBR pass.
  const B = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, ...o });
  const L = (o: THREE.MeshStandardMaterialParameters, roughness = 0.82) => painted(new THREE.MeshStandardMaterial({ vertexColors: true, roughness, ...o }));
  /** painted, with the relief its own texture implies (Medium and High) */
  const R = (map: THREE.Texture, roughness: number, relief: ReliefOptions) => withRelief(L({ map }, roughness), () => reliefTex(map, relief));
  /** the same, with a scan of the real thing over it (Medium and High: look/fabric.ts) */
  const F = (map: THREE.Texture, roughness: number, relief: ReliefOptions, spec: Fabric) =>
    fabric(withRelief(L({ map }, roughness), () => scanRelief(spec) ?? reliefTex(map, relief)), spec);
  const BLOCKS = [2, 2] as const;
  const flat = fabric(L({}, 1), { kind: "flat", scan: "timber" });
  return {
    plaster: F(plasterTex(), 0.96, { depth: 2, darkProud: true, wear: 0.25 }, { kind: "plaster", scan: "plaster", kit: [4, 3] }),
    stone: F(stoneTex("bone"), 0.95, { depth: 3.4, wear: 0.7 }, { kind: "stone", scan: "masonry", kit: BLOCKS }),
    stoneGrey: F(stoneTex("grey"), 0.95, { depth: 4, wear: 0.8 }, { kind: "stone", scan: "ashlar", kit: BLOCKS }),
    stoneDark: F(stoneTex("dark"), 0.96, { depth: 5, wear: 1 }, { kind: "stone", scan: "ashlar", kit: BLOCKS, tone: 0.8 }),
    thatch: frosted(F(thatchTex(), 1, { depth: 2.4, wear: 0.2 }, { kind: "roof", scan: "thatch", kit: BLOCKS })),
    shingle: frosted(F(shingleTex(), 0.94, { depth: 3.4, wear: 0.8 }, { kind: "roof", scan: "shingle", kit: BLOCKS })),
    planks: F(planksTex("warm"), 0.88, { depth: 2.8, wear: 0.7 }, { kind: "wood", scan: "boards", kit: BLOCKS }),
    planksDark: F(planksTex("dark"), 0.9, { depth: 3.4, wear: 0.8 }, { kind: "wood", scan: "boards", kit: BLOCKS, tone: 0.6 }),
    paint: R(nurseryPaintTex(), 0.86, { depth: 0.8, wear: 0.2 }),
    wallpaper: fabric(R(wallpaperTex(), 0.94, { depth: 0.3, wear: 0.1 }), { kind: "plaster", kit: [2.5, 2.5] }), // damp has had it off the wall in places
    flagstone: F(flagstoneTex(), 0.92, { depth: 3.4, wear: 1 }, { kind: "stone", scan: "flags", kit: [3, 3], age: 0.6 }),
    flat,
    /** frames and beams: the same material as `flat`, merged apart so that they can throw shadows */
    timber: flat,
    metal: fabric(painted(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.24 }), 0.4), { kind: "metal" }),
    window: homeWindows(new THREE.MeshStandardMaterial({ color: 0x2a2018, emissive: 0xffb050, emissiveIntensity: 0, roughness: 0.28 })),
    ember: new THREE.MeshBasicMaterial({ color: 0xff7a2a }),
    bark: R(barkTex(false), 1, { depth: 4, wear: 0.3 }),
    fern: fernMaterial(),
    grass: frosted(windy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), 0.12, 0.05, 0.6), true),
    wheat: leafLit(painted(windy(B({ map: wheatTex(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.98 }), 0.16, 0.2, 1.2), 0.6)),
    // matt on Low, by way of `surface`: leaves fill a phone's screen, and with the sun behind them the full shading laid a grey sheen over the firs
    foliage: wooded(painted(windyBaked(surface({ vertexColors: true, map: foliageTex(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.94 }), 0.35), 0.7)),
    clutter: windyStems(L({}), 0.35),
  };
}

export type Mats = ReturnType<typeof makeMaterials>;
