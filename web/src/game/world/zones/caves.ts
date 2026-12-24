import * as THREE from "three";
import { surface } from "../../engine/surface";
import { CAVE_BY_ID, CAVE_DAYLIGHT_Z, CAVE_TIERS, caveLayout, levelText, onRoomWall, type CaveBiome, type CaveDef, type CaveId, type Room } from "../../data/caves";
import { ORES, SEAMS, oreGlows } from "../../data/mining";
import { ZONES } from "../../data/zones";
import { Batch, WATER, boxUV, painted } from "../../engine/kit";
import { lowTier } from "../../engine/lowTier";
import { loadModel } from "../../engine/models";
import { rng } from "../../engine/noise";
import { tag } from "../../engine/tag";
import { buildCaveShell, selfLit, type CaveLight } from "../cave";
import { cutLift } from "../cutLift";
import { Dressing, caveWater, pieces } from "../caveKit";
import { glowcapGrotto } from "../glowcapGrotto";
import { rimeGate } from "../rimeGate";
import { rimeTrail } from "../rimeTrail";
import { warmHollow } from "../warmHollow";
import { lowRoof } from "../caveView";
import { caveWall, solidOre } from "../caveOre";
import { seamNodes } from "../mining";
import { Frame, lamp, put, type Ctx } from "../props";
import type { ZoneBuild, ZoneBuilder, ZoneEnv } from "../zone";

/**
 * The caves under Veyrmarch (data/caves.ts): one builder for all of them. Each is the same cave
 * shell as the Lanternvein Mine (cave.ts) over the cave's own seeded rooms and tunnels, dressed
 * from the same Blender kit, with its biome deciding the rock, the light and what grows:
 * spore-lit roots, pale crystal, rot-green water, candlelit ruins, blue ice, molten rock, and the
 * Heart of Veyr's own pink light. All light is baked into the rock, so a cave draws in a handful
 * of calls on any tier.
 */

const KIT = { crystals: "/models/shared_cave_crystals_a.glb", rock: "/models/shared_cave_speleothems_a.glb" } as const;
const LAMP = 0xffa55a, PALE = 0x7fb9ff, TEAL = 0x45d9e6, AMETHYST = 0xc77dff, SPORE = 0x7dffc0;

type Look = {
  rock: number[];
  fog: number;
  density: number;
  /** what the crystals glow */
  glow: number[];
  /** how many lamps were carried in: all rooms, the mouth only, or none */
  lamps: "all" | "mouth";
  crystals: number;
  spores: number;
  sporeColor: number;
  /** still water: tint, how much light it gives back, its own light */
  water: [number, number, number];
  waterGlow: number;
  waterSelf: number;
  /** water you do not stand in */
  burns?: boolean;
  /** stalactites take this tint (ice) */
  drip?: number;
};

const LOOKS: Record<CaveBiome, Look> = {
  earth: { rock: [0x7a6a5c, 0x6a5f58, 0x5a5560, 0x4c4a58], fog: 0x1c1a20, density: 0.026, glow: [PALE], lamps: "all", crystals: 5, spores: 4, sporeColor: SPORE, water: [0.1, 0.22, 0.26], waterGlow: 1.5, waterSelf: 0 },
  root: { rock: [0x766a54, 0x625e4a, 0x545444, 0x484c40], fog: 0x161c16, density: 0.028, glow: [SPORE, 0xb4ff7a], lamps: "mouth", crystals: 4, spores: 16, sporeColor: SPORE, water: [0.08, 0.2, 0.16], waterGlow: 1.6, waterSelf: 0 },
  mine: { rock: [0x7a6a5c, 0x6c6058, 0x5c5660, 0x4c4a5a], fog: 0x1c1a22, density: 0.024, glow: [PALE, AMETHYST], lamps: "all", crystals: 5, spores: 4, sporeColor: SPORE, water: [0.1, 0.24, 0.28], waterGlow: 1.6, waterSelf: 0 },
  crystal: { rock: [0x5e6078, 0x535a7a, 0x4a4c72, 0x3e4a6a], fog: 0x141830, density: 0.022, glow: [PALE, TEAL, AMETHYST], lamps: "mouth", crystals: 22, spores: 8, sporeColor: TEAL, water: [0.08, 0.26, 0.34], waterGlow: 1.9, waterSelf: 0.02 },
  blight: { rock: [0x5a6250, 0x4c5642, 0x424c3c, 0x38423a], fog: 0x18241a, density: 0.036, glow: [0x9bff5a, 0x5affb0], lamps: "mouth", crystals: 8, spores: 22, sporeColor: 0x9bff5a, water: [0.14, 0.26, 0.06], waterGlow: 1.7, waterSelf: 0.03 },
  ruin: { rock: [0x6c6660, 0x625c5a, 0x585258, 0x4c4852], fog: 0x1a1820, density: 0.028, glow: [0xffc070, PALE], lamps: "all", crystals: 5, spores: 6, sporeColor: SPORE, water: [0.1, 0.2, 0.22], waterGlow: 1.5, waterSelf: 0 },
  frost: { rock: [0x8a98a8, 0x7a8ca0, 0x6a7e98, 0x5a7090], fog: 0x1a2232, density: 0.03, glow: [0x9fe6ff, 0xd8f4ff, 0x6fb6ff], lamps: "mouth", crystals: 26, spores: 0, sporeColor: PALE, water: [0.5, 0.66, 0.78], waterGlow: 1.2, waterSelf: 0.06, drip: 0xcfe8ff },
  ember: { rock: [0x6a4a3e, 0x5a3e34, 0x4e322c, 0x422824], fog: 0x2a140c, density: 0.03, glow: [0xff7a2a, 0xffb040, 0xff4020], lamps: "mouth", crystals: 12, spores: 0, sporeColor: 0xff7a2a, water: [1, 0.38, 0.08], waterGlow: 0.4, waterSelf: 0.95, burns: true },
  heart: { rock: [0x5e4a66, 0x56425f, 0x4c3a58, 0x42324e], fog: 0x1e1028, density: 0.026, glow: [0xff5fd2, 0xffd86a, 0xc38cff], lamps: "mouth", crystals: 30, spores: 10, sporeColor: 0xff9be8, water: [0.3, 0.1, 0.34], waterGlow: 1.8, waterSelf: 0.1 },
};

type Cluster = { x: number; z: number; color: number; scale: number; away: number; big?: boolean };

/** A spider web: radial threads and a spiral, drawn once. */
let webTex: THREE.CanvasTexture | null = null;
function webTexture() {
  if (webTex) return webTex;
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.strokeStyle = "rgba(235,240,245,0.85)";
  g.lineWidth = 1.6;
  const spokes = 13;
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2 + Math.sin(i * 7.1) * 0.08;
    g.beginPath();
    g.moveTo(128, 128);
    g.lineTo(128 + Math.cos(a) * 124, 128 + Math.sin(a) * 124);
    g.stroke();
  }
  g.lineWidth = 1.1;
  g.beginPath();
  for (let t = 0; t < 26 * Math.PI; t += 0.05) {
    const rr = 6 + t * 1.45, a = t;
    const x = 128 + Math.cos(a) * rr, y = 128 + Math.sin(a) * rr * (0.94 + 0.06 * Math.sin(a * 3));
    if (t === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();
  webTex = new THREE.CanvasTexture(c);
  webTex.colorSpace = THREE.SRGBColorSpace;
  return webTex;
}

/** Falling water as a sheet: streaks running down, brighter where the light is. */
function waterfall(x: number, y0: number, y1: number, z: number, yaw: number, width: number, color: THREE.Color) {
  const g = new THREE.PlaneGeometry(width, y1 - y0, 4, 10);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uWTime: WATER.uWTime, uTint: { value: color } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: `uniform float uWTime; uniform vec3 uTint; varying vec2 vUv;
      void main(){
        float s = sin(vUv.x * 41.0 + sin(vUv.x * 13.0) * 2.0) * 0.5 + 0.5;
        float run = fract(vUv.y * 3.0 + uWTime * 1.7 + s * 0.6);
        float streak = smoothstep(0.55, 1.0, s) * (0.55 + 0.45 * run);
        float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
        float a = (0.22 + 0.6 * streak) * edge * smoothstep(0.0, 0.08, vUv.y);
        gl_FragColor = vec4(uTint * (0.7 + streak * 0.9), a);
      }`,
  });
  const m = tag(new THREE.Mesh(g, mat), "water");
  m.position.set(x, (y0 + y1) / 2, z);
  m.rotation.y = yaw;
  m.name = "cave-waterfall";
  m.renderOrder = 3;
  return m;
}

/** A shaft of light from a crack high in the roof. */
function lightShaft(x: number, y0: number, y1: number, z: number, color: number) {
  const h = y1 - y0;
  const g = new THREE.CylinderGeometry(0.5, 2.2, h, 18, 1, true);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTint: { value: new THREE.Color(color) } },
    vertexShader: "varying float vY; void main(){ vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: "uniform vec3 uTint; varying float vY; void main(){ gl_FragColor = vec4(uTint * (0.05 + 0.2 * vY * vY), 1.0); }",
  });
  const m = tag(new THREE.Mesh(g, mat), "fx");
  m.position.set(x, y0 + h / 2, z);
  m.name = "cave-shaft";
  m.renderOrder = 4;
  return m;
}

export function caveBuilder(id: CaveId): ZoneBuilder {
  return (env) => buildCave(CAVE_BY_ID[id], env);
}

function buildCave(def: CaveDef, { M, col, players, hurt, say, shake, audio, found }: ZoneEnv): ZoneBuild {
  const Z = ZONES[def.id as CaveId];
  const X = Z.ox;
  const L = caveLayout(def);
  const look = LOOKS[def.biome];
  const tierColor = CAVE_TIERS[def.tier].hex;
  const root = new THREE.Group();
  root.name = def.id;
  const low = lowTier();
  const batch = new Batch();
  const groundAt = (x: number, z: number) => L.floor(x - X, z);
  const ctx: Ctx = { M, col, batch, h: groundAt, fires: [], lamps: [], glows: [], smoke: [] };
  const box = (key: keyof typeof M, f: Frame, w: number, h: number, d: number, x: number, y: number, z: number, color: number, shadow = false) =>
    put(ctx, key, boxUV(w, h, d, 2, 2), f, x, y, z, 0, 0, 0, color, shadow);
  const r = rng(def.seed * 7 + 3);
  const lights: CaveLight[] = [];
  const seams = SEAMS.filter((s) => s.zone === def.id);
  const nearSeam = (x: number, z: number, d: number) => seams.some((s) => Math.hypot(s.x - x, s.z - z) < d);
  const rooms = L.rooms;
  const deepest = Math.max(...rooms.map((o) => o.z + o.r), 1);
  const rockRamp = look.rock.map((c) => new THREE.Color(c));
  const rockTmp = new THREE.Color();
  const rock = (x: number, z: number) => {
    const t = Math.max(0, Math.min(1, z / deepest)) * (rockRamp.length - 1), i = Math.min(rockRamp.length - 2, Math.floor(t));
    return rockTmp.copy(rockRamp[i]).lerp(rockRamp[i + 1], t - i);
  };
  const grotto = def.id === "cave_mosshollow" ? glowcapGrotto(X, L, low, col, audio) : null;
  const usedSpots: [number, number][] = [...(grotto?.spots ?? [])];
  const gate = def.id === "cave_rimefall" ? rimeGate(X, L, low, col, audio) : null;
  /** and what waits deeper in, where the frost leads */
  const uHome = { value: 0 }, deeper = gate && rimeTrail(X, L, low, col, audio, uHome);
  /** and past that, where the light ends */
  const hollow = gate && warmHollow(X, L, low, col, audio, found, uHome);
  if (gate) usedSpots.push(...gate.spots, ...deeper!.spots, ...hollow!.spots);
  /** the haulage that leads to the far landing of the Lanternvein lift */
  const lift = def.id === "cave_smugglers" ? cutLift(X, L, low, col, audio, say, shake, hurt) : null;
  if (lift) usedSpots.push(...lift.spots);
  /** the cave's own sight, for its place title and journal page */
  const sight = grotto ?? gate;
  const freeAt = (x: number, z: number, d = 1.6) => !nearSeam(x, z, d) && !usedSpots.some(([a, b]) => Math.hypot(a - x, b - z) < d) && !L.tight(x, z);

  // ---------------------------------------------------------------- the mouth: an adit with daylight behind it
  {
    const f = new Frame(X, groundAt(X, 0.5), 0.4, 0);
    for (const s of [-1, 1]) box(def.biome === "ruin" ? "stoneGrey" : "planksDark", f, 0.4, 3.6, 0.5, s * 1.7, 1.8, 0, def.biome === "ruin" ? 0x9a948c : 0x8c6750);
    box(def.biome === "ruin" ? "stoneGrey" : "planksDark", f, 4.2, 0.4, 0.55, 0, 3.7, 0, def.biome === "ruin" ? 0x9a948c : 0x8c6750);
    put(ctx, "window", new THREE.BoxGeometry(3.0, 3.5, 0.08), f, 0, 1.75, CAVE_DAYLIGHT_Z - 0.4, 0, 0, 0, 0xdfeaff, false);
    ctx.glows.push({ x: X, y: 2.2, z: -0.8, size: 7, color: 0xcfe0ff });
    lights.push({ x: X, y: 2.4, z: -0.6, color: 0xcfe0f4, reach: 13, power: 1.4 });
  }

  // ---------------------------------------------------------------- the rooms: what was built and what grew
  const clusters: Cluster[] = [];
  const spores: Cluster[] = [];
  const webs: { x: number; y: number; z: number; yaw: number; s: number }[] = [];
  const pillars: [number, number, number][] = [];
  const glowAt = (o: Room, a: number, color: number, scale: number, back = 0.35) => {
    const at = onRoomWall(L, o, a, back);
    if (!at || !freeAt(at[0], at[1], 1.4)) return;
    usedSpots.push(at);
    clusters.push({ x: at[0], z: at[1], color, scale, away: a + Math.PI });
  };
  for (const o of rooms) {
    // the grotto has its own light and growth
    if (o.i === grotto?.sketch.room) continue;
    const lit = look.lamps === "all" || o.role === "mouth" || (def.tier === "beginner" && !o.branch && o.role !== "secret");
    if (lit && o.role !== "secret") {
      const at = onRoomWall(L, o, r() * Math.PI * 2, 1.1);
      if (at && freeAt(at[0], at[1])) {
        usedSpots.push(at);
        lamp(ctx, X + at[0], at[1], Math.atan2(o.x - at[0], o.z - at[1]));
      }
    }
    const pick = () => look.glow[Math.floor(r() * look.glow.length)];
    // the rime at the mouth of Rimefall is all the ice that room needs
    const n = gate && o.role === "mouth" ? 0 : Math.round(look.crystals / Math.max(3, rooms.length) * (o.role === "crystal" ? 4 : o.role === "heart" ? 5 : 1) + (o.role === "crystal" ? 3 : 0));
    for (let k = 0; k < n; k++) glowAt(o, r() * Math.PI * 2, pick(), 0.7 + r() * 0.7);
    const ns = Math.round(look.spores / Math.max(3, rooms.length) * (o.role === "lake" || o.role === "falls" || o.role === "nest" ? 2 : 1));
    for (let k = 0; k < ns; k++) {
      const at = onRoomWall(L, o, r() * Math.PI * 2, 0.4);
      if (at && freeAt(at[0], at[1], 0.6)) spores.push({ x: at[0], z: at[1], color: look.sporeColor, scale: 0.7 + r() * 0.7, away: r() * 6.28 });
    }
    const fl = L.floor(o.x, o.z);
    switch (o.role) {
      case "mine": {
        // pit props round the room and a cart's worth of track through it
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2 + r() * 0.4;
          const at = onRoomWall(L, o, a, 1.2);
          if (!at || !freeAt(at[0], at[1])) continue;
          usedSpots.push(at);
          const f = new Frame(X + at[0], L.floor(at[0], at[1]), at[1], -a);
          box("planksDark", f, 0.32, 3.4, 0.4, 0, 1.7, 0, 0x8c6750, true);
          box("planksDark", f, 0.36, 0.3, 1.6, 0, 3.4, 0.6, 0x8c6750);
        }
        for (let s = -o.r + 1; s < o.r - 1; s += 1.6) {
          const f = new Frame(X + o.x + 1.2, L.floor(o.x + 1.2, o.z + s), o.z + s, 0);
          box("planksDark", f, 1.5, 0.1, 0.22, 0, 0.06, 0, 0x725a4d);
          for (const side of [-1, 1]) box("metal", f, 0.065, 0.08, 1.66, side * 0.5, 0.1, 0, 0x635b5a);
        }
        // an abandoned cart
        const cf = new Frame(X + o.x + 1.2, fl, o.z - 0.5, 0.1);
        box("planksDark", cf, 1.2, 0.7, 1.6, 0, 0.65, 0, 0x6e5444, true);
        for (const sx of [-0.55, 0.55]) for (const sz of [-0.5, 0.5]) put(ctx, "metal", new THREE.CylinderGeometry(0.22, 0.22, 0.1, 10), cf, sx, 0.24, sz, 0, 0, Math.PI / 2, 0x4a4442, false);
        col.circle(X + o.x + 1.2, o.z - 0.5, 0.9);
        break;
      }
      case "ruin": {
        // a ring of old columns, some fallen, round a broken altar; candles on it
        const k0 = r() * 6.28;
        for (let k = 0; k < 6; k++) {
          const a = k0 + (k / 6) * Math.PI * 2, d = o.r * 0.62;
          const x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d;
          if (!L.inside(x, z) || !freeAt(x, z, 1.2)) continue;
          const f = new Frame(X + x, L.floor(x, z), z, a);
          const fallen = k % 3 === 2;
          if (fallen) box("stoneGrey", f, 0.7, 0.7, 2.6, 0, 0.35, 0, 0x8a847c, true);
          else {
            const h = 3.2 + r() * 1.6;
            box("stoneGrey", f, 0.9, 0.3, 0.9, 0, 0.15, 0, 0x8a847c, true);
            box("stoneGrey", f, 0.62, h, 0.62, 0, h / 2 + 0.3, 0, 0x9a948c, true);
            pillars.push([x, z, 0.5]);
            col.circle(X + x, z, 0.5);
          }
        }
        const af = new Frame(X + o.x, fl, o.z, r() * 6.28);
        box("stoneGrey", af, 2.2, 0.9, 1.1, 0, 0.45, 0, 0x7a746c, true);
        col.circle(X + o.x, o.z, 1.1);
        for (const dx of [-0.7, -0.2, 0.5]) {
          const p = af.at(dx, 1.05, 0.1);
          ctx.glows.push({ x: p.x, y: p.y + 0.12, z: p.z, size: 0.9, color: 0xffc070 });
          put(ctx, "clutter", new THREE.CylinderGeometry(0.05, 0.06, 0.24, 6), af, dx, 1.02, 0.1, 0, 0, 0, 0xe8dcc0, false);
        }
        lights.push({ x: X + o.x, y: fl + 1.6, z: o.z, color: 0xffb060, reach: 9, power: 1.6 });
        usedSpots.push([o.x, o.z]);
        break;
      }
      case "nest": {
        // webs across the walls and the roof; egg sacs in the corners
        for (let k = 0; k < (low ? 4 : 7); k++) {
          const a = r() * Math.PI * 2;
          const at = onRoomWall(L, o, a, 0.15);
          if (!at) continue;
          webs.push({ x: at[0], y: L.floor(at[0], at[1]) + 1.6 + r() * 2.2, z: at[1], yaw: Math.atan2(o.x - at[0], o.z - at[1]), s: 1.8 + r() * 1.8 });
        }
        for (let k = 0; k < 5; k++) {
          const at = onRoomWall(L, o, r() * Math.PI * 2, 0.6);
          if (!at || !freeAt(at[0], at[1], 0.8)) continue;
          const f = new Frame(X + at[0], L.floor(at[0], at[1]), at[1], 0);
          put(ctx, "flat", new THREE.SphereGeometry(0.32 + r() * 0.2, 9, 7), f, 0, 0.3, 0, 0, 0, 0, 0xe4e0d4, false);
          put(ctx, "flat", new THREE.SphereGeometry(0.22, 8, 6), f, 0.36, 0.2, 0.1, 0, 0, 0, 0xd8d2c4, false);
        }
        break;
      }
      case "shaft": {
        const top = L.floor(o.x, o.z) + o.cap + 0.8;
        root.add(lightShaft(X + o.x, fl, top, o.z, def.biome === "ember" ? 0xffa060 : 0xcfe4ff));
        lights.push({ x: X + o.x, y: fl + 3, z: o.z, color: def.biome === "ember" ? 0xff9a50 : 0xbcd4ff, reach: o.r + 4, power: 1.6 });
        break;
      }
      case "falls": {
        const at = onRoomWall(L, o, Math.atan2(o.z - (L.rooms[0].z), o.x - L.rooms[0].x), 0.05) ?? [o.x, o.z + o.r - 0.5];
        const level = L.lakeLevel.get(o.i) ?? fl;
        const yaw = Math.atan2(o.x - at[0], o.z - at[1]);
        root.add(waterfall(X + at[0], level, level + o.cap - 0.6, at[1], yaw, 2.2, new THREE.Color(look.water[0] + 0.45, look.water[1] + 0.5, look.water[2] + 0.5)));
        lights.push({ x: X + at[0], y: level + 1, z: at[1], color: def.biome === "crystal" ? TEAL : PALE, reach: 8, power: 1.4 });
        ctx.glows.push({ x: X + at[0], y: level + 0.4, z: at[1], size: 3.4, color: 0xcfefff });
        break;
      }
      case "heart": {
        // the Heart: a great crystal in the middle of the room, and everything lit by it
        clusters.push({ x: o.x, z: o.z, color: 0xff5fd2, scale: 3.2, away: 0, big: true });
        lights.push({ x: X + o.x, y: fl + 2.5, z: o.z, color: 0xff6fd8, reach: o.r + 8, power: 2.6 });
        col.circle(X + o.x, o.z, 1.6);
        usedSpots.push([o.x, o.z]);
        break;
      }
      case "collapse": {
        lights.push({ x: X + o.x, y: fl + 2, z: o.z, color: 0x9aa4b4, reach: 6, power: 0.7 });
        break;
      }
      default:
        break;
    }
  }
  // the hoard and the hidden room carry a little light of their own: the reward is seen before it is reached
  for (const o of rooms) if (o.role === "treasure" || o.role === "secret") glowAt(o, r() * 6.28, def.biome === "ember" ? 0xffb040 : 0xffd86a, 0.6, 0.4);
  // glowing ore lights the rock round it
  for (const s of seams) {
    if (!oreGlows(s.ore)) continue;
    const big = ORES[s.ore].rarity === "legendary" || ORES[s.ore].rarity === "epic";
    lights.push({ x: X + s.x, y: L.floor(s.x, s.z) + 1, z: s.z, color: ORES[s.ore].color, reach: big ? 7 : 4.5, power: big ? 1.6 : 1.1 });
    ctx.glows.push({ x: X + s.x, y: L.floor(s.x, s.z) + 1.2, z: s.z, size: big ? 3 : 1.8, color: ORES[s.ore].color });
  }
  for (const c of clusters) {
    const y = L.floor(c.x, c.z) + 0.7 * c.scale;
    lights.push({ x: X + c.x, y, z: c.z, color: c.color, reach: 5.5 + 3.5 * Math.min(c.scale, 1.6), power: 1.5 + 0.5 * Math.min(c.scale, 1.6) });
    ctx.glows.push({ x: X + c.x, y: y + 0.2, z: c.z, size: 2.2 + 1.6 * Math.min(c.scale, 2), color: c.color });
  }
  for (const s of spores) {
    const y = L.floor(s.x, s.z) + 0.3;
    lights.push({ x: X + s.x, y, z: s.z, color: s.color, reach: 3.2, power: 0.8 });
    ctx.glows.push({ x: X + s.x, y, z: s.z, size: 1.3, color: s.color });
  }
  if (lift) lights.push(...lift.lights);
  for (const v of [sight, deeper, hollow]) if (v) { lights.push(...v.lights); ctx.glows.push(...v.glows); }
  for (const p of ctx.lamps) lights.push({ x: p.x, y: p.y, z: p.z, color: LAMP, reach: 12, power: 1.7 });
  // lakes: the water's own light (molten rock lights the whole room)
  for (const o of rooms) {
    if (!L.lakeLevel.has(o.i) || look.waterSelf < 0.5) continue;
    lights.push({ x: X + o.x, y: L.lakeLevel.get(o.i)! + 0.6, z: o.z, color: 0xff6a20, reach: o.r + 6, power: 2.2 });
  }

  // ---------------------------------------------------------------- the rock itself
  const shell = buildCaveShell({ ox: X, bounds: Z.bounds, step: low ? 1 : 0.75, seed: def.seed, inside: L.inside, floor: L.floor, headroom: L.headroom, rock, lights });
  root.add(shell.floorMesh, shell.roofMesh);
  for (const o of rooms) {
    const level = L.lakeLevel.get(o.i);
    if (level === undefined) continue;
    root.add(caveWater(shell.lightAt, X + o.x, o.z, o.r + 1.3, level, look.water, look.waterGlow, look.waterSelf));
  }
  sight?.build(root, shell);
  deeper?.build(root, shell);
  hollow?.build(root, shell);
  lift?.build(root, shell, ctx.glows);
  // solid rock all round: where the camera is pressed into a wall it sees dark stone, not the open sky
  {
    const b = Z.bounds, w = b.maxX - b.minX + 60, d = b.maxZ - b.minZ + 60;
    const dark = tag(new THREE.Mesh(new THREE.BoxGeometry(w, 60, d), new THREE.MeshBasicMaterial({ color: look.fog, side: THREE.BackSide, fog: false })), "terrain");
    dark.position.set(X + (b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);
    dark.name = "cave-bedrock";
    root.add(dark);
  }
  const overhead = lowRoof(shell.roofAt, Z.bounds);
  const ceiling = (x: number, z: number) => {
    const f = L.floor(x - X, z);
    return f + Math.max(2.4, shell.roofAt(x - X, z) - f - 0.5);
  };

  // webs: a sheet of silk across the wall
  if (webs.length) {
    const mat = new THREE.MeshBasicMaterial({ map: webTexture(), transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, color: 0xdfe4ea });
    for (const w of webs) {
      const m = tag(new THREE.Mesh(new THREE.PlaneGeometry(w.s, w.s), mat), "prop");
      m.position.set(X + w.x, w.y, w.z);
      m.rotation.set((r() - 0.5) * 0.5, w.yaw, r() * 6.28);
      m.name = "cave-web";
      root.add(m);
    }
  }

  // columns hold the big rooms up
  const columns: [number, number, number][] = [];
  for (const o of rooms) {
    if (o.r < 5.2 || o.role === "lake" || o.role === "falls" || o.role === "heart" || o.role === "ruin" || o.role === "mouth") continue;
    const a = r() * 6.28, d = o.r * 0.45;
    const x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d;
    if (!freeAt(x, z, 2) || shell.wallDist(x, z) < 1.2) continue;
    const s = 0.9 + r() * 0.35;
    columns.push([x, z, s]);
    col.circle(X + x, z, 0.5 * s);
  }

  void Promise.all([loadModel(KIT.rock), loadModel(KIT.crystals)]).then(([rockKit, crystalKit]) => {
    const rockP = pieces(rockKit.scene), gem = pieces(crystalKit.scene);
    const need = (m: Map<string, THREE.BufferGeometry>, k: string) => {
      const g = m.get(k);
      if (!g) throw new Error(`cave kit: missing piece ${k}`);
      return g;
    };
    const rr = rng(def.seed * 13 + 5);
    const stone = new Dressing(), glow = new Dressing();
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), at = new THREE.Vector3();
    const tintOf = new THREE.Color();
    const set = (x: number, y: number, z: number, yaw: number, sx: number, sy = sx, tiltX = 0, tiltZ = 0) =>
      m.compose(at.set(X + x, y, z), q.setFromEuler(e.set(tiltX, yaw, tiltZ, "YXZ")), s.set(sx, sy, sx));
    const stoneTint = (x: number, z: number, k: number) => tintOf.copy(rock(x, z)).multiplyScalar(k);
    const dripTint = (x: number, z: number) => look.drip ? tintOf.setHex(look.drip).multiplyScalar(0.9) : stoneTint(x, z, 1.15);
    const B = Z.bounds;
    const scatter = (want: number, tries: number, ok: (x: number, z: number, d: number) => boolean, place: (x: number, z: number, d: number) => void) => {
      for (let i = 0, n = 0; i < tries && n < want; i++) {
        const x = B.minX + rr() * (B.maxX - B.minX), z = B.minZ + rr() * (B.maxZ - B.minZ);
        const d = shell.wallDist(x, z);
        if (d > 0 && ok(x, z, d)) { place(x, z, d); n++; }
      }
    };
    const area = (B.maxX - B.minX) * (B.maxZ - B.minZ);
    const k = Math.min(1.6, area / 3000);
    for (const [x, z, sc] of columns) {
      const f = L.floor(x, z), h = shell.roofAt(x, z) - f + 0.5;
      stone.add(need(rockP, "column_a"), set(x, f - 0.1, z, rr() * 6.28, sc, h / 5.2), stoneTint(x, z, 1.25), shell.lightAt);
    }
    scatter(Math.round((low ? 40 : 95) * k), 4000, (x, z, d) => d > 0.7 && shell.roofAt(x, z) - L.floor(x, z) > 3.5, (x, z) => {
      const room = shell.roofAt(x, z) - L.floor(x, z) - 2.7;
      const long = rr() < 0.45 && room > 1.2;
      const sc = Math.min((long ? 0.55 : 0.6) + rr() * 0.9, room / (long ? 2.1 : 1.05));
      stone.add(need(rockP, long ? "stalactite_a" : "stalactite_b"), set(x, shell.roofAt(x, z) + 0.3 - (long ? 2.1 : 1.05) * sc, z, rr() * 6.28, sc * (0.8 + rr() * 0.5), sc), dripTint(x, z), shell.lightAt);
    });
    const clear = (x: number, z: number) => !L.tight(x, z) && !nearSeam(x, z, 1.7) && x * x + (z - 3) * (z - 3) > 16 && !usedSpots.some(([a, b]) => Math.hypot(a - x, b - z) < 1.2) && !L.water(x, z)
      && !(gate && L.roomAt(x, z).role === "mouth"); // ice stands there instead
    scatter(Math.round((low ? 30 : 70) * k), 6000, (x, z, d) => d > 0.25 && d < 1.3 && clear(x, z), (x, z, d) => {
      const tall = rr() < 0.4, sc = 0.55 + rr() * 0.85;
      stone.add(need(rockP, tall ? "stalagmite_a" : "stalagmite_b"), set(x, L.floor(x, z) - 0.08, z, rr() * 6.28, sc), dripTint(x, z), shell.lightAt);
      if (d > 0.7 && sc > 0.95) col.circle(X + x, z, 0.24 * sc);
    });
    // the crawl to the hidden room starts behind a stand of stalagmites and a fall of rock
    for (const t of L.tunnels) {
      if (!t.crawl) continue;
      const [x0, z0] = t.pts[0], [x1, z1] = t.pts[1];
      const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz) || 1, nx = -dz / len, nz = dx / len;
      for (const [u, v, sc] of [[0.6, 0.55, 1.2], [0.9, -0.6, 0.9], [1.3, 0.1, 0.7]] as const) {
        const x = x0 + dx / len * u + nx * v, z = z0 + dz / len * u + nz * v;
        stone.add(need(rockP, "stalagmite_a"), set(x, L.floor(x, z) - 0.08, z, rr() * 6.28, sc), dripTint(x, z), shell.lightAt);
      }
      for (let u = 1.5; u < len - 1; u += 1.4) {
        const x = x0 + dx / len * u + nx * (rr() - 0.5), z = z0 + dz / len * u + nz * (rr() - 0.5);
        stone.add(need(rockP, "rubble_a"), set(x, L.floor(x, z) - 0.05, z, rr() * 6.28, 0.5 + rr() * 0.4), stoneTint(x, z, 1.2), shell.lightAt);
      }
    }
    scatter(Math.round((low ? 20 : 45) * k), 4000, (x, z, d) => d > 0.2 && d < 1.7 && clear(x, z), (x, z) =>
      stone.add(need(rockP, "rubble_a"), set(x, L.floor(x, z) - 0.03, z, rr() * 6.28, 0.7 + rr() * 1.1), stoneTint(x, z, 1.2), shell.lightAt));
    // a collapse: the floor is all fallen roof
    for (const o of rooms) {
      if (o.role !== "collapse") continue;
      for (let i = 0; i < (low ? 8 : 16); i++) {
        const a = rr() * 6.28, d = rr() * o.r * 0.8, x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d;
        if (!L.inside(x, z) || nearSeam(x, z, 1.5)) continue;
        stone.add(need(rockP, "rubble_a"), set(x, L.floor(x, z) - 0.05, z, rr() * 6.28, 0.9 + rr() * 1.3), stoneTint(x, z, 1.2), shell.lightAt);
      }
    }

    grotto?.dress({ stone, glow, rock: (k) => need(rockP, k), caplet: need(gem, "mushroom_a"), set, tint: dripTint, shell });
    hollow?.dress({ glow, caplet: need(gem, "mushroom_a"), set });
    const gemTint = new THREE.Color();
    for (const c of clusters) {
      const f = L.floor(c.x, c.z) - 0.05, lean = c.big ? 0 : 0.2 + rr() * 0.25;
      gemTint.setHex(c.color);
      const tx = Math.sin(c.away) * lean, tz = -Math.cos(c.away) * lean;
      glow.add(need(gem, c.scale > 1.05 ? "crystal_b" : "crystal_a"), set(c.x, f - 0.06 * c.scale, c.z, rr() * 6.28, c.scale, c.scale, tz, tx), gemTint, null, c.big ? 1.6 : 1.25);
      for (let i = 0, n = c.big ? 8 : c.scale > 1 ? 3 : 2; i < n; i++) {
        const a = rr() * 6.28, d = (0.35 + rr() * 0.5) * c.scale, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
        if (shell.wallDist(x, z) < -0.5) continue;
        glow.add(need(gem, i % 2 ? "crystal_c" : "crystal_a"), set(x, L.floor(x, z) - 0.04, z, rr() * 6.28, Math.min(1.4, c.scale * (0.4 + rr() * 0.4))), gemTint, null, 1.05);
      }
    }
    // glowing ore grows crystal out of the seam, in its own colour; a legendary seam stands tall
    for (const sm of seams) {
      if (!oreGlows(sm.ore)) continue;
      const big = ORES[sm.ore].rarity === "legendary";
      gemTint.setHex(ORES[sm.ore].color);
      for (let i = 0; i < (big ? 5 : 3); i++) {
        const a = rr() * 6.28, d = 0.7 + rr() * 0.5, x = sm.x + Math.cos(a) * d, z = sm.z + Math.sin(a) * d;
        if (shell.wallDist(x, z) < -0.6) continue;
        glow.add(need(gem, i ? "crystal_c" : "crystal_a"), set(x, L.floor(x, z) - 0.04, z, rr() * 6.28, (big ? 0.9 : 0.55) + rr() * 0.3), gemTint, null, big ? 1.5 : 1.15);
      }
    }
    for (const sp of spores) {
      gemTint.setHex(sp.color);
      glow.add(need(gem, "mushroom_a"), set(sp.x, L.floor(sp.x, sp.z) - 0.02, sp.z, sp.away, sp.scale), gemTint, null, 0.95);
    }
    const stoneMesh = stone.mesh(selfLit(painted(surface({ vertexColors: true }), 0.7)), "cave-dressing");
    stoneMesh.castShadow = stoneMesh.receiveShadow = true;
    root.add(stoneMesh, glow.mesh(new THREE.MeshBasicMaterial({ vertexColors: true }), "cave-crystals"));
    for (const g of [...rockP.values(), ...gem.values()]) g.dispose();
  }, (err) => console.warn(`${def.id}: cave kit failed to load`, err));

  const nodes = seamNodes(root, def.id as CaveId, groundAt);
  const here = () => players().filter((p) => p.zone === def.id && !p.dead);
  const oreAt = solidOre(nodes, col, here), rockAt = caveWall((x, z) => L.inside(x - X, z), here);
  batch.build(root);

  // ---------------------------------------------------------------- dangers
  const collapse = rooms.filter((o) => o.role === "collapse");
  let hazardT = 0;
  const regions: Record<string, [string, string]> = {};
  for (const o of rooms) regions[`r${o.i}`] = o.role === "mouth"
    ? [def.name, `${CAVE_TIERS[def.tier].name} · ${levelText(def)}`]
    : [o.name, def.name];
  for (const v of [grotto, deeper, lift]) if (v) regions[`r${v.sketch.room}`] = [v.sketch.title, "Sketched in your journal"];
  if (hollow) regions[`r${hollow.sketch.room}`] = [hollow.sketch.title, "Where the light was going"];
  if (gate) regions.outer = ["Out of the ash-wind", regions.r0[1]];
  void tierColor;
  return {
    root, groundAt: lift ? (x, z) => groundAt(x, z) + lift.under(x - X, z) : groundAt, ceiling, nodes, anchors: {}, interacts: lift?.interacts,
    // ore stands to the roof as far as the camera goes: it comes in front of a deposit, never behind one
    rock: {
      floor: (x, z) => { const w = lift?.walls(); return (w && Math.hypot(x - X - w.x, z - w.z) > w.r) || oreAt(x, z) ? Infinity : groundAt(x, z); },
      // the shaft of the lift goes up through the roof
      roof: (x, z) => lift?.walls()?.top ?? overhead(x - X, z),
    },
    blocked: (x, z) => !lift?.aboard() && rockAt(x, z),
    waterAt: (x, z) => (look.burns ? 0 : L.water(x - X, z)),
    surfaceAt: () => "stone",
    // a sight is named where it opens up in front of you, not back in the tunnel
    regionAt: (x, z) => {
      const i = L.roomAt(x - X, z).i;
      if (sight && i === sight.sketch.room && !sight.inSight(x - X, z)) return gate ? "outer" : "r0";
      for (const v of [deeper, lift]) if (v && i === v.sketch.room && !v.inSight(x - X, z)) return `r${i - 1}`;
      return `r${i}`;
    },
    regions,
    fires: ctx.lamps, lamps: [], glows: ctx.glows,
    fog: { color: look.fog, density: look.density },
    update: (dt) => {
      hazardT = Math.max(0, hazardT - dt);
      const p = players().find((pl) => !pl.dead);
      if (p && p.zone === def.id) { sight?.update(p.x - X, p.z); deeper?.update(p.x - X, p.z); hollow?.update(p.x - X, p.z, deeper!.full()); lift?.update(p.x - X, p.z, p.hp, p === players()[0] ? p : null); }
      if (!p || hazardT > 0 || p.zone !== def.id) return;
      const lx = p.x - X;
      if (look.burns && L.water(lx, p.z) > 0.2) {
        hazardT = 0.8;
        hurt(9, p.x, p.z);
        say("The molten rock sears you. Get out of it.");
        return;
      }
      for (const o of collapse) {
        if (Math.hypot(lx - o.x, p.z - o.z) < o.r * 0.8) {
          hazardT = 7;
          hurt(8 + 2 * CAVE_TIERS[def.tier].skulls, p.x, p.z - 1);
          shake(0.3);
          say("The roof comes down around you. Keep moving.");
          return;
        }
      }
    },
  };
}
