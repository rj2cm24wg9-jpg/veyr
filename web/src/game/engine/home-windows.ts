import * as THREE from "three";

/**
 * Lamplight in Hearthfen's homes. Every pane in the village is one mesh with one material, so a home's
 * panes carry a marker in their vertex colour (which that material otherwise ignores): each home then
 * lights at its own moment as the dusk deepens, with a candle's gradient behind a leaded pane.
 * No geometry and no draw calls are added; lantern glass and every other window are left as they were.
 */

/**
 * Dusk spreads outward from the noticeboard: its lantern first (turn 0), then the well and market lanterns
 * (hearthfen-lanterns.ts), then your own window, then each neighbour by how far their door is from the board.
 * Dawn runs it backwards.
 */
export const NOTICE_TURN = 0;

/** the house seed of the player's own home (world/overworld.ts) */
export const OWN_HOME = 1;
/** the neighbours' seeds, nearest the board first */
const OUTWARD = [5, 3, 2, 6, 4, 8, 9];

/** A lamp's place in the evening, 0 first to 1 last, from its house seed; other hamlets keep golden-ratio steps. */
export function homeTurn(seed: number) {
  if (seed === OWN_HOME) return 0.2;
  const i = OUTWARD.indexOf(seed);
  return 0.44 + 0.56 * (i < 0 ? (seed * 0.618034) % 1 : i / (OUTWARD.length - 1));
}

/** `wakeTurn` for the shaders, mixed in by the shared uniform. A negative turn (no lamp of its own) stays negative. */
export const TURN_GLSL = `
  uniform float uWaking;
  float litTurn(float turn) {
    return turn == 0.0 ? turn : mix(turn, 0.25 + 0.75 * turn, uWaking);
  }`;

/** Which order the lamps are keeping: 0 the evening's, 1 the morning's. One uniform, shared by panes and halos. */
export const waking = { value: 0 };

/**
 * The order only changes where it cannot be seen: with every lamp full (so the next thing is waking) or every
 * lamp out (so the next thing is evening). Between the two it is left alone, whatever rain does to the light.
 */
export function armWaking(lamps: number) {
  if (lamps >= 0.99) waking.value = 1;
  else if (lamps <= 0.01) waking.value = 0;
}

/**
 * A lamp's place in the morning, by its evening turn. A lamp goes out sooner the later its place, so the
 * neighbours darken first, your own window after them and the noticeboard's lantern last of all.
 */
export const wakeTurn = (turn: number) => (turn === NOTICE_TURN ? 0 : 0.25 + 0.75 * turn);

/** The vertex colour that marks a home's pane: full red, no green, its turn in the blue. */
export function homePaneColor(seed: number) {
  return paneColor(homeTurn(seed));
}

const paneColor = (turn: number) => new THREE.Color().setRGB(1, 0, turn);

export const noticePaneColor = () => paneColor(NOTICE_TURN);

/** Where on the game's lamp level (0 to 1) a home with this turn starts and finishes lighting. */
export const homeLightsAt = (turn: number) => [0.02 + turn * 0.9, 0.08 + turn * 0.9] as const;

/** A halo that comes up with its own window or lantern, not with the sky: `turn` as the glass has it. */
export const turnGlow = (at: { x: number; y: number; z: number }, size: number, turn: number) => ({ x: at.x, y: at.y, z: at.z, size, color: 0xffa040, turn });

/**
 * For the halos' vertex shader: how far on a halo with this turn is (1 for any without one, turn < 0).
 * The game sets the halos' intensity as `0.15 + lamps * 1.1` out of doors (Game.ts).
 */
export const HALO_ON = `
  float haloOn(float turn, float intensity) {
    float due = ${homeLightsAt(0)[0]} + turn * ${(homeLightsAt(1)[0] - homeLightsAt(0)[0]).toFixed(2)};
    return turn < 0.0 ? 1.0 : smoothstep(due, due + ${(homeLightsAt(0)[1] - homeLightsAt(0)[0]).toFixed(2)}, (intensity - 0.15) / 1.1);
  }`;

/**
 * The game sets the windows' brightness as `0.15 + lamps * 1.6` (Game.ts); the lamp level is read back
 * from that, so this needs no hook of its own there.
 */
export function homeWindows<M extends THREE.Material>(mat: M): M {
  // the village's glass is drawn every frame it is in view, so it watches the lamp level for the whole village
  mat.onBeforeRender = () => armWaking(((mat as unknown as THREE.MeshStandardMaterial).emissiveIntensity - 0.15) / 1.6);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaking = waking;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 color;\nvarying vec4 vPane;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
  vPane = vec4(uv, step(0.99, color.r) * step(color.g, 0.01), color.b);`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec4 vPane;${TURN_GLSL}`)
      // a leaded pane (uv past 10, look/homes.ts): small quarrels of old glass, no two alike or quite flat
      .replace("#include <color_fragment>", `#include <color_fragment>
  float lampy = step(15.0, vPane.x), leaded = step(5.0, vPane.x) - lampy;
  vec2 pane = vec2(vPane.x - 10.0 * leaded - 20.0 * lampy, vPane.y);
  // a lantern (uv past 20): iron at the corners, a rail across, and the glass between
  vec2 rim = abs(pane - 0.5) * 2.0, soft = fwidth(pane) * 2.0 + 0.02;
  float iron = lampy * clamp(max(max(smoothstep(0.8 - soft.x, 0.8, rim.x), smoothstep(0.86 - soft.y, 0.86, rim.y)), 1.0 - smoothstep(0.035, 0.035 + soft.y, abs(pane.y - 0.7))), 0.0, 1.0);
  vec2 quarrel = vec2(pane.x * 3.2 + pane.y * 3.0, pane.x * 3.2 - pane.y * 3.0), edge = abs(fract(quarrel) - 0.5);
  float blur = max(fwidth(quarrel.x), fwidth(quarrel.y));
  float came = leaded * smoothstep(0.42 - blur, 0.46, max(edge.x, edge.y)) * clamp(1.4 - blur * 2.0, 0.0, 1.0);
  float glassy = fract(sin(dot(floor(quarrel), vec2(12.9898, 78.233))) * 43758.5453);
  diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 + leaded * (glassy - 0.25) * 1.6), vec3(0.028), max(came, iron));`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor + leaded * glassy * 0.2, 0.75, max(came, iron));`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
  normal = normalize(normal + leaded * (1.0 - came) * 0.14 * vec3(glassy - 0.5, fract(glassy * 7.31) - 0.5, 0.0));`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  if (vPane.z > 0.5) {
    // emissive arrives multiplied by its intensity, and its red is full
    float lamps = clamp((emissive.r - 0.15) / 1.6, 0.0, 1.0);
    float due = ${homeLightsAt(0)[0]} + litTurn(vPane.w) * ${(homeLightsAt(1)[0] - homeLightsAt(0)[0]).toFixed(2)};
    float on = smoothstep(due, due + ${(homeLightsAt(0)[1] - homeLightsAt(0)[0]).toFixed(2)}, lamps);
    // a flame low in the room: gold by the sill, deepening to orange under the eaves and at the sides
    float side = abs(pane.x - 0.5) * 2.0;
    float near = clamp(1.0 - length(vec2(side * 0.75, pane.y - 0.3)), 0.0, 1.0);
    vec3 lamp = mix(vec3(0.5, 0.11, 0.02), vec3(2.0, 0.82, 0.16), near);
    // one bar across and the lead down each quarter
    float bar = 1.0 - 0.75 * (1.0 - step(0.045, abs(pane.y - 0.56)));
    bar *= 1.0 - 0.6 * (1.0 - step(0.05, abs(side - 0.5)));
    bar = mix(bar, 1.0 - 0.85 * came, leaded);
    totalEmissiveRadiance = mix(emissive * (0.15 / max(emissive.r, 0.15)), lamp * bar, on);
  }
  if (lampy > 0.5) {
    // a small bright flame behind smoked glass that is amber near it and brown at the corners
    vec2 wick = vec2((pane.x - 0.5) * 4.6, (pane.y - 0.36) * (pane.y > 0.36 ? 2.7 : 6.5));
    float tongue = exp(-dot(wick, wick) * 1.6), warm = exp(-dot(pane - vec2(0.5, 0.4), pane - vec2(0.5, 0.4)) * 5.0);
    float burn = max(totalEmissiveRadiance.r, 0.0) / 1.75;
    if (vPane.z > 0.5) burn = clamp(burn, 0.0, 1.0);
    totalEmissiveRadiance = burn * (mix(vec3(0.2, 0.045, 0.008), vec3(0.62, 0.21, 0.04), warm) + vec3(1.5, 0.95, 0.38) * tongue) * (1.0 - iron);
  }`);
  };
  mat.customProgramCacheKey = () => "home-windows2";
  return mat;
}

/** Which chimney belongs to which home: its turn in the evening, the same one its windows keep. */
const chimneys = new WeakMap<object, number>();

export function homeChimney(at: object, seed: number) {
  chimneys.set(at, homeTurn(seed));
}

const ease = (x: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const COLD = new THREE.Color(0x9a928a), DUSK = new THREE.Color(0x9c8884), NIGHT = new THREE.Color(0x464858), mixed = new THREE.Color();

/** The grey of any other smoke out of doors (the forge, a camp fire): what it is by day, dimmed as the lamps come on. */
export const smokeTone = (lamps: number) => mixed.copy(COLD).lerp(NIGHT, ease(lamps, 0.35, 1)).getHex();

/** how long a home's breakfast fire smokes hard after its window goes dark, in seconds */
export const BREAKFAST = 45;
const MORNING = new THREE.Color(0xa69b9c);
/** when each chimney's home got up, this morning */
const woke = new WeakMap<object, number>();

/** 1 as a home gets up (its window just dark on a morning), falling to 0 as its fire settles. */
function breakfast(at: object, lamps: number, due: number, time: number) {
  if (lamps > due + 0.12) woke.delete(at); // still asleep
  else if (waking.value && lamps < due && !woke.has(at)) woke.set(at, time);
  const since = woke.get(at);
  return since === undefined ? 0 : Math.max(0, 1 - (time - since) / BREAKFAST);
}

/**
 * One puff from a home's chimney, or null for any other smoke (left as it was). The fire is built up
 * just before the windows light and banked again with the lamps at dawn: a thin grey thread by day, then
 * a thicker curl, warm grey at dusk and dim blue-grey against the night, and a fuller, paler plume when its home
 * gets up at dawn. Only the look of the puff changes;
 * the game emits them at the same rate from the same particles, so nothing is added to draw.
 * Two limits keep it smoke. No light falls on a particle, so the colours are what each hour would leave of it. And
 * some fourteen puffs lie over one another half way up, so past about 0.24 each the column is a solid balloon.
 */
export function hearthPuff(at: object, lamps: number, time: number) {
  const turn = chimneys.get(at);
  if (turn === undefined) return null;
  const due = homeLightsAt(waking.value ? wakeTurn(turn) : turn)[0];
  const lit = ease(lamps, Math.max(0, due - 0.12), due + 0.1);
  const sway = time * 1.4 + turn * Math.PI * 2;
  const up = breakfast(at, lamps, due, time);
  const a = 0.1 + 0.115 * lit - 0.01 * lit * ease(lamps, 0.5, 1);
  return {
    color: mixed.copy(COLD).lerp(DUSK, lit).lerp(NIGHT, lit * ease(lamps, 0.5, 1)).lerp(MORNING, up).getHex(),
    a: a + (0.23 - a) * up,
    // about 4.5 s, no two alike: the top of the column frays where puffs of one age would end it in a dome
    life: 3.24 + 2.52 * (Math.abs(Math.sin(time * 78.233 + turn * 12.9898) * 43758.5453) % 1),
    size: 0.8 + 0.3 * lit + 0.5 * up,
    grow: 3 + 0.6 * lit + up,
    vx: 0.3 + 0.45 * lit * Math.sin(sway),
    vz: 0.15 + 0.3 * lit * Math.cos(sway),
  };
}
