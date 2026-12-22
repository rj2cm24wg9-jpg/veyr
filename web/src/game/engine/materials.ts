import * as THREE from "three";
import { leafy, seeThrough } from "./dusk.ts";
import { painted, windy, windyBaked } from "./kit.ts";
import {
  foliageTex,
  barkTex, fernTex, flagstoneTex, nurseryPaintTex, planksTex, plasterTex, shingleTex, stoneTex, thatchTex, wallpaperTex, wheatTex,
} from "./textures.ts";

/** Shared materials. Vertex colour multiplies the map, so one material serves many tints. */
export function makeMaterials() {
  // Keep the factory as the one place where shared world materials are made.  The
  // canvas maps are cached by textures.ts, so each entry below reuses the existing
  // atlas rather than allocating a second image for the PBR pass.
  const B = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, ...o });
  const L = (o: THREE.MeshStandardMaterialParameters, roughness = 0.82) => painted(new THREE.MeshStandardMaterial({ vertexColors: true, roughness, ...o }));
  return {
    plaster: L({ map: plasterTex() }, 0.92),
    stone: L({ map: stoneTex("bone") }, 0.9),
    stoneGrey: L({ map: stoneTex("grey") }, 0.9),
    stoneDark: L({ map: stoneTex("dark") }, 0.94),
    thatch: L({ map: thatchTex() }, 0.97),
    shingle: L({ map: shingleTex() }, 0.88),
    planks: L({ map: planksTex("warm") }, 0.78),
    planksDark: L({ map: planksTex("dark") }, 0.82),
    paint: L({ map: nurseryPaintTex() }, 0.86),
    wallpaper: L({ map: wallpaperTex() }, 0.9),
    flagstone: L({ map: flagstoneTex() }, 0.92),
    flat: L({}, 1),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.24 }),
    window: new THREE.MeshStandardMaterial({ color: 0x2a2018, emissive: 0xffb050, emissiveIntensity: 0, roughness: 0.28 }),
    ember: new THREE.MeshBasicMaterial({ color: 0xff7a2a }),
    bark: L({ map: barkTex(false) }, 0.96),
    fern: leafy(painted(windy(B({ map: fernTex(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.98 }), 0.08, 0.1, 1), 0.6)),
    grass: windy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), 0.12, 0.05, 0.6),
    wheat: leafy(painted(windy(B({ map: wheatTex(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.98 }), 0.16, 0.2, 1.2), 0.6)),
    foliage: seeThrough(leafy(painted(windyBaked(B({ map: foliageTex(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.94 }), 0.35), 0.7))),
    clutter: L({}),
  };
}

export type Mats = ReturnType<typeof makeMaterials>;
