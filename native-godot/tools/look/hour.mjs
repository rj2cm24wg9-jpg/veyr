// The light of the browser game by the hour, worked out by its own code, for the native game to be held to.
//   WEB=<checkout>/web node tools/look/hour.mjs
// updateLighting is cut out of Game.ts and run in a room of stand-ins, with the real tables and functions round it. It writes
//   data/hour.json                what the light needs beyond data/world.json: airs, grades, lenses, rooms, how bright the sky is
//   tests/look/hour_golden.json   every half hour in each land, and a few kinds of weather, for tests/look/hour_tests.gd
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), WEB = process.env.WEB;
if (!WEB) throw new Error("set WEB");
const need = createRequire(resolve(WEB, "package.json")), esbuild = need("esbuild"), G = resolve(WEB, "src/game");
const read = (f) => readFileSync(join(G, f), "utf8");
const between = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); if (i < 0 || j < 0) throw new Error(`not found: ${a}`); return s.slice(i, j); };

// the real functions
const dir = mkdtempSync(join(tmpdir(), "hour-"));
const FROM = { "look/daylight.ts": "daylight,keyShare,lens,roomLight,SKY_FILL,MOON_KEY", "engine/sky-phase.ts": "skyPhase,sunLook,moonPhase,moonlight,waterLight,gloomLamps,underlight", "engine/atmosphere.ts": "ATMOSPHERE",
  "engine/post.ts": "ZONE_GRADES,DEFAULT_GRADE", "engine/ibl.ts": "iblIntensity,iblSpecular,skyEnvGain,skyEnvLift,equirectMeanLum,moonlight as nightSky", "look/clouds.ts": "skyMood,cloudEdge,cloudShade", "engine/sky-dusk.ts": "MOON_DIR,MOON_GLINT" };
const entry = Object.entries(FROM).map(([f, n]) => `export { ${n} } from ${JSON.stringify(join(G, f))};`).join("\n") + `\nexport * as THREE from "three"; export { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js";`;
await esbuild.build({ stdin: { contents: entry, resolveDir: WEB, loader: "ts" }, bundle: true, format: "esm", platform: "node", outfile: join(dir, "o.mjs"), define: { "import.meta.url": '"file:///x/y/"', "import.meta.env": "{}" }, loader: { ".hdr": "empty", ".png": "empty", ".webp": "empty", ".glb": "empty" }, logLevel: "error" });
globalThis.window ??= globalThis; globalThis.document ??= { createElement: () => ({ getContext: () => null, style: {} }) };
const O = await import(pathToFileURL(join(dir, "o.mjs")).href), { THREE } = O;
rmSync(dir, { recursive: true });
const hdr = readFileSync(join(G, "assets/toposcope_sunset_1k.hdr"));
const img = new O.RGBELoader().parse(hdr.buffer.slice(hdr.byteOffset, hdr.byteOffset + hdr.length));
const HDR_MEAN = O.equirectMeanLum({ image: img }), HDR_COLOR = [0, 1, 2].map((c) => {
  let s = 0, n = 0;
  for (let y = 0; y < img.height; y += 2) for (let x = 0, w = Math.cos(((y + 0.5) / img.height - 0.5) * Math.PI); x < img.width; x += 2) { s += w * THREE.DataUtils.fromHalfFloat(img.data[(y * img.width + x) * 4 + c]); n += w; }
  return s / n;
});

// three's own Sky and the changes engine/sky.ts makes to it, for one direction (no clouds in it: look/clouds.ts draws them)
const lerp = (a, b, t) => a + (b - a) * t, step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function physical(d, sun, night) {
  const turb = lerp(8, 2.4, 1 - night), ray = lerp(0.035, 1.1, 1 - night), mie = lerp(0.0002, 0.004, 1 - night), g = lerp(0.55, 0.7, 1 - night);
  const E = 1000 * Math.max(0, 1 - Math.exp(-((1.6110731556870734 - Math.acos(sun.y)) / 1.5)));
  const fade = 1 - Math.min(1, Math.max(0, 1 - Math.exp(sun.y * 1000 / 450000))), rc = ray - (1 - fade);
  const bR = [5.804542996261093e-6, 1.3562911419845635e-5, 3.0265902468824876e-5].map((v) => v * rc);
  const bM = [1.8399918514433978e14, 2.7798023919660528e14, 4.0790479543861094e14].map((v) => 0.434 * 0.2 * turb * 10e-18 * v * mie);
  const z = Math.acos(Math.max(0, d.y)), inv = 1 / (Math.cos(z) + 0.15 * (93.885 - z * 180 / Math.PI) ** -1.253);
  const mu = d.dot(sun), rp = 0.05968310365946075 * (1 + (mu * 0.5 + 0.5) ** 2), mp = 0.07957747154594767 * (1 - g * g) / (1 - 2 * g * mu + g * g) ** 1.5;
  const k = Math.min(1, Math.max(0, (1 - sun.y) ** 5));
  const c = bR.map((r, i) => {
    const F = Math.exp(-(r * 8400 * inv + bM[i] * 1250 * inv)), b = E * (r * rp + bM[i] * mp) / (r + bM[i]);
    const L = (b * (1 - F)) ** 1.5 * lerp(1, Math.sqrt(b * F), k);
    return (L + 0.1 * F) * 0.04 + 760 * Math.min(1, Math.max(0, (mu - 0.9999566769464484) * 50000)) * Math.min(E * F, 80) + [0, 0.0003, 0.00075][i];
  });
  const peak = Math.max(...c), from = 0.6, room = lerp(1.1, 4 - from, step(60, 600, peak));
  if (peak <= from) return c;
  const over = 1 - Math.exp(-(peak - from) / (room * 2));
  return c.map((v, i) => v * (from + room * over) / peak * lerp(1, [1.05, 0.97, 0.8][i], over * 0.9));
}
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
// the 96 places the browser game reads the sky back at: a cube of four by four
const UPPER = [];
for (let f = 0; f < 6; f++) for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
  const u = (x + 0.5) / 2 - 1, v = (y + 0.5) / 2 - 1, d = [[1, v, u], [-1, v, u], [u, 1, v], [u, -1, v], [u, v, 1], [u, v, -1]][f];
  if (d[1] > 0) UPPER.push(new THREE.Vector3(...d).normalize());
}
const upperMean = (sun, night) => { const s = [0, 0, 0]; for (const d of UPPER) physical(d, sun, night).forEach((v, i) => (s[i] += v / UPPER.length)); return s; };

// updateLighting itself
const src = read("Game.ts");
const KEYS = new Function(esbuild.transformSync(between(src, "const TIME_KEYS", "];") + "]; ", { loader: "ts" }).code + "return TIME_KEYS;")();
const code = esbuild.transformSync(between(src, "  const sunDir = new THREE.Vector3();\n  const sunNdc", "    // point lights: nearest fires") + "\n}\n", { loader: "ts" }).code;
const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === "length" ? 0 : k === Symbol.iterator ? undefined : nothing), apply: () => nothing, set: () => true });
const zoneText = (f, what) => { const m = read(`world/zones/${f}.ts`).match(new RegExp(`\\b${what}: (\\{[^}]*\\}),`)); return m ? new Function(`return ${m[1]}`)() : undefined; };
const LANDS = ["over", "kingdom", "hunt", "mire", "keep", "waste", "burger"], AIRS = {}, SKIES = {};
for (const z of LANDS.slice(2)) { AIRS[z] = zoneText(z, "fog"); SKIES[z] = zoneText(z, "sky"); }
const SKY_KINDS = JSON.parse(readFileSync(resolve(here, "../../data/world.json"), "utf8")).skies;

function light(hour, zone, region = "hearthfen", weather = "clear", day = 0) {
  const got = {}, C = () => new THREE.Color();
  const room = {
    THREE, ...O, TIME_KEYS: KEYS, world: { root: { children: [] }, shafts: [] }, mode: "play", hour, region, quality: "high", P: { zone, x: 0, y: 0, z: 0 },
    ZONES: { over: {}, kingdom: {}, hunt: {}, mire: {}, waste: {}, burger: {}, keep: { indoor: true } }, zones: new Map(LANDS.map((z) => [z, { fog: AIRS[z], sky: SKIES[z], ceiling: () => 20 }])),
    sun: { color: C(), intensity: 0 }, hemi: { color: C(), groundColor: C(), intensity: 0 }, zen: C(), hor: C(), fogC: C(), cA: C(), cB: C(), wxGrey: C(), wxTint: C(), wxCool: new THREE.Color(0xdde6f0),
    scene: { fog: new THREE.FogExp2(0, 0), environmentIntensity: 0, environmentRotation: { y: 0 } }, renderer: { toneMappingExposure: 1 }, lightCut: true, FREEZE: true, BENCH: true, CALM_FLASH: false,
    requestedWeather: weather, CLEAR: SKY_KINDS.clear, wx: {}, fixedWeather: (l) => SKY_KINDS[l], online: { day }, wxWraps: 0, wxCold: false, boltT: 99, thunderIn: -1, boltGlow: 0, wxLabel: "",
    WATER: nothing, hdrEnv: { userData: { meanLum: HDR_MEAN } }, skyEnv: null, envGain: 1, gfx: { clouds: 1 }, frameN: 0, wallT: () => 0, shared: { wind: { value: 1 } }, CLIMATE: {}, WX_LAND: {},
    sky: { set: (o) => (got.sky = { ...o, sunDir: o.sunDir.clone() }), mesh: { position: C() } }, clouds: { mesh: { visible: true }, update: (o) => (got.clouds = o) },
    createSkyEnv: () => ({ update: ({ sunDir, dayK, ground }) => {
      const dim = Math.min(1, got.sky.exposure ** -0.85), w = got.sky, n = 1 - dayK, up = upperMean(sunDir, n).map((v) => v * dim);
      if (w.cloud > 0.02) {
        const deck = new THREE.Color(0x8d959f).lerp(new THREE.Color(0x4b5159), Math.min(1, w.storm)).lerp(new THREE.Color(0x0c0e13), Math.min(1, n * 1.05)).lerp(new THREE.Color(0x4a3f66), O.skyPhase(n, w.cloud, w.morning).dusk * 0.55);
        const o = Math.min(1, w.cloud * 0.94 + w.storm * 0.06);
        deck.toArray().forEach((v, i) => (up[i] = lerp(up[i], v, o))); // the painted billows are as often lighter as darker
      }
      O.nightSky(dayK, C()).toArray().forEach((v, i) => (up[i] += v));
      got.env = { up, mean: (lum(up) + lum(ground.toArray())) / 2 };
      return { texture: null, sunAzimuth: 0, meanLum: got.env.mean };
    }, dispose() {} }),
    setAir: (d, glow, k, blue, spec, fill) => (got.air = { glow: glow.toArray(), k, fill }), setSkyShade: (k) => (got.under = k), alignEnvironment() {}, camera: new THREE.PerspectiveCamera(), introCam: 0,
    post: { settleGrade() {}, setDaylight() {}, setSun() {}, flash() {}, setGrade: (g) => (got.grade = { ...g }), setWeatherGrade: (g) => (got.wet = g) },
    sunShadows: { follow: (d) => (got.key = d.toArray()) }, glowI: { value: 0 }, lantern: { position: C(), intensity: 0 }, stage: { intensity: 0, position: C() }, env: {}, DUN: {}, camTgt: C(), last: 0,
  };
  delete room.THREE.window;
  const S = new Proxy(room, { has: (t, k) => typeof k === "string" && k !== "arguments" && (k in t || !(k in globalThis)), get: (t, k) => (k === Symbol.unscopables ? undefined : k in t ? t[k] : nothing), set: (t, k, v) => ((t[k] = v), true) });
  new Function("S", `with (S) { ${code}; updateLighting(1 / 60); this.lamps = hearthLamps; }`).call(got, S);
  const g = new THREE.Color().setHex(got.grade.tint, THREE.LinearSRGBColorSpace);
  return {
    hour, zone, region, weather, day, night: got.sky.night, to_sun: got.sky.sunDir.toArray(), key: got.key, sun: room.sun.color.toArray(), sun_i: room.sun.intensity, sky: room.hemi.color.toArray(), ground: room.hemi.groundColor.toArray(), hemi_i: room.hemi.intensity,
    env_i: room.scene.environmentIntensity, env_up: got.env?.up ?? HDR_COLOR, fill: got.air.fill, exposure: room.renderer.toneMappingExposure, fog: room.scene.fog.color.toArray(), density: room.scene.fog.density, glow: got.air.glow, glow_k: got.air.k,
    moon_angle: got.sky.moonAngle, moon_lit: O.moonPhase(day, hour).lit, phase: O.skyPhase(got.sky.night, got.sky.cloud, got.sky.morning), disc: O.sunLook(got.sky.sunDir.y, got.sky.cloud), lamps: got.lamps, mood: got.clouds.day,
    grade: { ...got.grade, tint: got.wet.tint === undefined ? g.toArray() : new THREE.Color().setHex(got.wet.tint, THREE.LinearSRGBColorSpace).toArray(), lift: got.wet.lift ?? got.grade.lift },
  };
}

const round = (_, v) => (typeof v === "number" ? +v.toPrecision(6) : v);
const golden = [];
for (const [zone, region] of [["over", "hearthfen"], ["over", "forest"], ["kingdom", "kingdom"], ["mire", "mire"], ["keep", "keep"], ["waste", "waste"]]) for (let h = 0; h < 24; h += 0.5) golden.push(light(h, zone, region, "clear", Math.floor(h * 2) % 8));
for (const w of ["overcast", "rain", "storm", "fog"]) for (const h of [2, 6.4, 13, 18.6, 19.8, 21.8]) golden.push(light(h, "over", "hearthfen", w, 3));
writeFileSync(resolve(here, "../../tests/look/hour_golden.json"), "[\n" + golden.map((g) => JSON.stringify(g, round)).join(",\n") + "\n]\n");

// how bright the upper half of the browser game's day sky is, by the hour, before its lens: worked out here so that no game has to
const upper = [];
for (let i = 0; i <= 96; i++) { const h = Math.min(23.9999, i / 4), s = light(h, "over"); upper.push(upperMean(new THREE.Vector3(...s.to_sun), s.night)); }
const layout = (n, k) => { const m = read("world/layout.ts").match(new RegExp(`export const ${n} = ([^;]*);`))[1].replace(" as const", ""); const v = new Function(`return (${m})`)(); return k ? v[k] : v; };
const hex = (o) => o && Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v > 255 ? v.toString(16).padStart(6, "0") : v]));
const only = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, hex(v)]));
writeFileSync(resolve(here, "../../data/hour.json"), JSON.stringify({
  _note: "How the light looks, from the browser game's own tables (tools/look/hour.mjs). Its hours are in world.json.", hdr_mean: HDR_MEAN, hdr_color: HDR_COLOR, lens: { kingdom: O.lens("kingdom") },
  rooms: Object.fromEntries(["castle", "keep", "citadel", "kennel", "other"].map((z) => [z, O.roomLight(z)])), air: only(O.ATMOSPHERE), own_air: only(AIRS), own_sky: only(Object.fromEntries(Object.entries(SKIES).filter(([, v]) => v))),
  forest: { village: [layout("VILLAGE", "x"), layout("VILLAGE", "z"), layout("VILLAGE", "r") + 4], river: layout("RIVER_X") - 10 }, grades: only({ ...O.ZONE_GRADES, menu: O.DEFAULT_GRADE }), sky_upper: upper,
}, round, "\t") + "\n");
console.log(`${golden.length} rows; the photographed sky's mean is ${HDR_MEAN.toFixed(4)}`);
