import {
  AdditiveBlending, InstancedBufferAttribute, InstancedBufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial, Vector3,
  type BufferAttribute, type DirectionalLight, type Object3D, type Points, type Scene,
} from "three";
import { codes, keyLabel, matches } from "../bindings.ts";
import { lowTier } from "../engine/lowTier.ts";
import { tag } from "../engine/tag.ts";
import { HALO_ON, NOTICE_TURN, TURN_GLSL, waking } from "../engine/home-windows.ts";
import type { Ctx } from "./props";

/**
 * Hearthfen's lantern round. As night comes on the village's lanterns are lit one after another, from Corrin's stall
 * outwards, and at dawn they go out in reverse. The hung ones can be put out and lit again by hand.
 *
 * The round is read off the world's clock, so everyone in a realm sees the same one. What a player does by hand is
 * theirs alone: it is not saved or sent, and the next dusk or dawn takes the lantern back.
 *
 * Draws: the flames, pools and moths share one instanced mesh with the village's halos, which it takes over from the
 * game's own halo points. One draw replaces one draw.
 */
// between the noticeboard's lantern and your own window (engine/home-windows.ts)
export const FIRST = 0.09, LAST = 0.18;
const REACH = 2.1;
const HALO = 0, FLAME = 1, POOL = 2, MOTH = 3;
const hung = new WeakSet<Vector3>();
/** Marks a lamp a player can reach up to. */
export const byHand = (p: Vector3) => void hung.add(p);

/** The order they are lit in: always on to the nearest one still dark. */
export function walk<T extends { x: number; z: number }>(lamps: readonly T[], from: { x: number; z: number }) {
  const left = [...lamps], out: T[] = [];
  for (let at = from; left.length; at = out[out.length - 1]) {
    const far = (p: T) => Math.hypot(p.x - at.x, p.z - at.z);
    out.push(...left.splice(left.indexOf(left.reduce((a, b) => (far(b) < far(a) ? b : a))), 1));
  }
  return out;
}

/** Which lanterns burn, and how brightly (0 to 1). `night` runs from 0 by day to 1. */
export class Round {
  readonly count: number;
  readonly lit: boolean[];
  readonly level: Float32Array;
  private due: boolean[] | null = null;
  constructor(count: number) {
    this.count = count;
    this.lit = Array(count).fill(false);
    this.level = new Float32Array(count);
  }
  /** true when a lantern was lit or put out */
  step(night: number, dt: number) {
    const due = this.lit.map((_, i) => night > FIRST + ((LAST - FIRST) * i) / Math.max(1, this.count - 1));
    let turned = !this.due;
    due.forEach((on, i) => {
      if (this.due && this.due[i] === on) return;
      turned = true;
      this.lit[i] = on;
      if (!this.due) this.level[i] = +on;
    });
    this.due = due;
    this.lit.forEach((on, i) => { this.level[i] = Math.min(1, Math.max(0, this.level[i] + (on ? dt / 0.9 : -dt / 0.5))); });
    return turned;
  }
  toggle(i: number) {
    this.lit[i] = !this.lit[i];
  }
}

const VERT = /* glsl */ `${TURN_GLSL}${HALO_ON}
attribute vec4 spot; attribute vec4 tone; attribute float level; attribute float turn;
uniform float uScale; uniform float uI; uniform float uTime;
varying vec2 vP; varying vec4 vC;
void main() {
  vP = position.xy;
  float kind = tone.w, size = spot.w, night = clamp((uI - 0.15) / 1.1, 0.0, 1.0);
  float seed = spot.x * 3.1 + spot.z * 1.7;
  float flick = 0.88 + 0.12 * sin(uTime * 9.0 + seed);
  float gust = 0.9 + 0.06 * sin(uTime * 13.0 + seed) + 0.04 * sin(uTime * 23.0 + seed * 2.0);
  vec3 at = spot.xyz;
  float power = uI * flick * level, near = 0.0;
  vec3 rgb = abs(tone.rgb);
  if (kind == 0.0 && tone.x < 0.0) { near = 0.15; power = max(uI, 0.6) * flick * level; }
  if (kind == 0.0) {
    // from the road the village has to read as lamps, not specks: far off, a halo grows and holds its light
    float far = smoothstep(18.0, 50.0, distance(at, cameraPosition)) * smoothstep(0.02, 0.1, night);
    size *= 1.0 + 0.35 * far;
    power = max(power, 0.75 * far * flick * level);
    // a house window's halo, or the noticeboard's, is there only while its own glass is lit
    power *= haloOn(litTurn(turn), uI);
  }
  if (kind == 1.0) { power = 1.05 * gust * level; near = 0.16; size *= 0.7 + 0.3 * level + 0.8 * level * (1.0 - level); }
  // flame halos spread as the dark deepens
  if (kind == 0.0) size *= 1.0 + 0.28 * step(rgb.b * 2.0, rgb.r) * smoothstep(0.3, 0.95, night);
  // a lit lamp pools on the ground from the moment it is lit, and deepens with the dark
  if (kind == 2.0) { power = max(0.55, 0.8 * night) * gust * level * haloOn(litTurn(turn), uI); near = 0.3; rgb = vec3(1.0, 0.5, 0.17); }
  if (kind == 3.0) {
    float a = uTime * (1.3 + fract(seed) * 1.1) + seed * 5.0;
    at += vec3(cos(a) * 0.3, 0.12 * sin(a * 2.3) + 0.05 * sin(a * 7.0), sin(a * 1.17) * 0.3);
    power = 0.9 * night * step(0.6, level) * (0.45 + 0.55 * abs(sin(uTime * 19.0 + seed)));
  }
  // the flame reddens as it dies
  vC = vec4(rgb * power * (kind == 1.0 ? mix(vec3(1.0, 0.35, 0.2), vec3(1.0), level) : vec3(1.0)), kind);
  if (power <= 0.001) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (kind == 2.0) at += vec3(position.x, position.x * tone.x - position.y * tone.y, -position.y) * size * 0.5; // lies along the slope
  vec4 mv = viewMatrix * vec4(at, 1.0);
  float d = length(mv.xyz);
  if (kind != 2.0) mv.xy += position.xy * 0.5 * min(size, 300.0 * max(0.1, -mv.z) / uScale);
  mv.xyz *= 1.0 - min(0.5, near / d);
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */ `
varying vec2 vP; varying vec4 vC;
void main() {
  float r = dot(vP, vP);
  if (r > 1.0) discard;
  float a = abs(vC.w - 2.0) < 0.5 ? (1.0 - r) * (1.0 - r) * (1.0 - r) * 0.62 : vC.w > 0.5 ? exp(-r * 4.0) * 0.9 : (exp(-r * 13.0) * 0.5 + exp(-r * 4.5) * 0.12) * (1.0 - r);
  gl_FragColor = vec4(vC.rgb * a, a);
  #include <colorspace_fragment>
}`;

type Halos = Points<InstancedBufferGeometry, ShaderMaterial>;

export function buildLanterns(ctx: Ctx, from: { x: number; z: number }) {
  const lamps = walk(ctx.lamps, from), round = new Round(lamps.length);
  const cap = 256, moths = lowTier() ? 0 : 2;
  const spot = new InstancedBufferAttribute(new Float32Array(cap * 4), 4), tone = new InstancedBufferAttribute(new Float32Array(cap * 4), 4);
  const level = new InstancedBufferAttribute(new Float32Array(cap).fill(1), 1);
  const turn = new InstancedBufferAttribute(new Float32Array(cap).fill(-1), 1); // below 0: not tied to a home
  const owner: number[] = [];
  const add = (p: { x: number; y: number; z: number }, size: number, rgb: readonly number[], kind: number, lamp: number) => {
    if (owner.length >= cap) return;
    spot.setXYZW(owner.length, p.x, p.y, p.z, size);
    tone.setXYZW(owner.length, rgb[0], rgb[1], rgb[2], kind);
    owner.push(lamp);
  };
  /** the light a lamp throws on the ground beneath it, laid along the slope */
  const pool = (p: { x: number; z: number }, lamp: number) => {
    const slope = (x: number, z: number) => (ctx.h(p.x + x, p.z + z) - ctx.h(p.x - x, p.z - z)) / 2.4;
    add({ x: p.x, y: ctx.h(p.x, p.z) + 0.05, z: p.z }, 4.6, [slope(1.2, 0), slope(0, 1.2), 0], POOL, lamp);
  };
  lamps.forEach((p, i) => {
    add(p, 0.3, [0.7, 0.4, 0.15], FLAME, i);
    pool(p, i);
    if (hung.has(p)) for (let k = 0; k < moths; k++) add({ x: p.x + k * 0.04, y: p.y + 0.05, z: p.z }, 0.055, [1, 0.86, 0.6], MOTH, i);
  });

  const geo = new InstancedBufferGeometry();
  // one triangle round the unit circle
  geo.setAttribute("position", new Float32BufferAttribute([-Math.sqrt(3), -1, 0, Math.sqrt(3), -1, 0, 0, 2, 0], 3));
  geo.setAttribute("spot", spot);
  geo.setAttribute("tone", tone);
  geo.setAttribute("level", level);
  geo.setAttribute("turn", turn);
  geo.instanceCount = 0;
  const uniforms: Record<string, { value: number }> = { uScale: { value: 400 }, uI: { value: 0.15 }, uTime: { value: 0 }, uWaking: waking };
  const mesh = tag(new Mesh(geo, new ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: AdditiveBlending })), "fx");
  mesh.name = "hearthfen-lanterns";
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;

  let halos: Halos | undefined, sun: DirectionalLight | undefined, ready = false, last = 0, looked = 0;
  let panes: ReturnType<typeof findPanes> = [];
  const hand = handPrompt((i) => { round.toggle(i); settle(); });

  /** The game's own halo points hold every glow in the village: draw them from here instead, so a lantern's can go out. */
  const takeOver = (scene: Scene) => {
    halos = scene.children.find((o): o is Halos => {
      const at = (o as Halos).isPoints && (o as Halos).geometry.getAttribute("gsize") ? (o as Halos).geometry.getAttribute("position") : null;
      return !!at && lamps.every((p) => nearestSpot(at as BufferAttribute, p) >= 0);
    });
    if (!halos) return;
    const at = halos.geometry.getAttribute("position") as BufferAttribute, rgb = halos.geometry.getAttribute("gcolor"), size = halos.geometry.getAttribute("gsize");
    const turns = halos.geometry.getAttribute("gturn");
    const mine = lamps.map((p) => nearestSpot(at, p));
    if (owner.length + at.count > cap) return void (halos = undefined);
    for (let i = 0; i < at.count; i++) {
      const lamp = mine.indexOf(i), s = lamp < 0 ? 1 : -1; // a minus sign lifts a lantern's halo clear of its glass
      add({ x: at.getX(i), y: at.getY(i), z: at.getZ(i) }, size.getX(i), [s * rgb.getX(i), s * rgb.getY(i), s * rgb.getZ(i)], HALO, lamp);
      if (!turns) continue;
      turn.setX(owner.length - 1, turns.getX(i));
      // the noticeboard's lantern is not on the round, yet it is the evening's first light: it pools too, with its glass
      if (turns.getX(i) === NOTICE_TURN && owner.length < cap) {
        pool({ x: at.getX(i), z: at.getZ(i) }, -1);
        turn.setX(owner.length - 1, NOTICE_TURN);
      }
    }
    spot.needsUpdate = tone.needsUpdate = turn.needsUpdate = true;
    halos.visible = false;
    for (const k of ["uScale", "uI", "uTime"]) uniforms[k] = mesh.material.uniforms[k] = halos.material.uniforms[k] as { value: number };
    sun = scene.children.find((o): o is DirectionalLight => (o as DirectionalLight).isDirectionalLight);
    panes = findPanes(mesh.parent?.parent, lamps);
  };
  const nightNow = () => Math.min(1, Math.max(0, (uniforms.uI.value - 0.15) / 1.1));
  /** The game picks its few real lights from `ctx.lamps`, and lights every pane with the houses' windows: only burning ones may take part. */
  const settle = () => {
    lamps.forEach((p, i) => {
      const at = ctx.lamps.indexOf(p);
      if (round.lit[i] && at < 0) ctx.lamps.push(p);
      if (!round.lit[i] && at >= 0) ctx.lamps.splice(at, 1);
    });
  };

  mesh.onBeforeRender = (_r, scene) => {
    if (!halos) {
      takeOver(scene as Scene);
      return; // what was just written reaches the GPU before the next frame
    }
    if (!ready) {
      ready = true;
      geo.instanceCount = owner.length;
    }
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000), night = nightNow();
    if (dt <= 0) return;
    last = now;
    if (round.step(night, dt)) settle();
    let moved = false;
    owner.forEach((lamp, k) => {
      const to = lamp < 0 ? 1 : round.level[lamp];
      if (level.array[k] !== to) { level.array[k] = to; moved = true; }
    });
    level.needsUpdate ||= moved;
    panes.forEach((pane, i) => pane?.show(round.lit[i] || night < FIRST || !hung.has(lamps[i])));
    if (now - looked > 100 && sun) {
      looked = now;
      hand.look(sun.target.position, lamps, round.lit);
    }
  };
  return mesh;
}

function nearestSpot(at: BufferAttribute, p: Vector3) {
  for (let i = 0; i < at.count; i++) if (Math.abs(at.getX(i) - p.x) + Math.abs(at.getY(i) - p.y) + Math.abs(at.getZ(i) - p.z) < 0.01) return i;
  return -1;
}

/** The glass of each lamp inside the village's one window mesh, which can only glow all together: that of a hung one that is out is folded away. */
export function findPanes(root: Object3D | null | undefined, lamps: readonly Vector3[]) {
  const glass = (root?.children ?? []).filter((o): o is Mesh => o.name === "window" && (o as Mesh).isMesh);
  return lamps.map((p) => {
    for (const { geometry } of glass) {
      const at = geometry.getAttribute("position") as BufferAttribute, own: number[] = [];
      for (let i = 0; i < at.count; i++) if (Math.hypot(at.getX(i) - p.x, at.getZ(i) - p.z) < 0.15 && Math.abs(at.getY(i) - p.y) < 0.14) own.push(i);
      if (!own.length) continue;
      const was = own.map((i) => [at.getX(i), at.getY(i), at.getZ(i)]);
      let shown = true;
      return {
        count: own.length,
        show(on: boolean) {
          if (on === shown) return;
          shown = on;
          own.forEach((i, k) => (on ? at.setXYZ(i, was[k][0], was[k][1], was[k][2]) : at.setXYZ(i, p.x, p.y, p.z)));
          at.addUpdateRange(own[0] * 3, (own[own.length - 1] - own[0] + 1) * 3);
          at.needsUpdate = true;
        },
      };
    }
    return null;
  });
}

/** The lantern in reach, or -1. */
export function inReach(at: { x: number; z: number }, lamps: readonly Vector3[]) {
  let best = -1, near = REACH;
  lamps.forEach((p, i) => {
    const d = Math.hypot(p.x - at.x, p.z - at.z);
    if (hung.has(p) && d < near) { near = d; best = i; }
  });
  return best;
}

/**
 * The prompt for a lantern in reach, in the game's own button and on its own Interact key. The game knows nothing of it,
 * so it gives way: while the game offers anything itself (a talk, a pick-up), or the controls are off the screen, it is gone.
 */
function handPrompt(act: (lamp: number) => void) {
  let lamp = -1, button: HTMLButtonElement | undefined, timer = 0;
  const free = () => !!button?.isConnected && !document.querySelector(".vm-prompt:not([data-lantern])");
  const use = () => { if (lamp >= 0 && free()) act(lamp); };
  const key = (e: KeyboardEvent) => {
    if (e.repeat || !matches("interact", e.code) || (e.target as HTMLElement | null)?.closest?.("input, textarea")) return;
    use();
  };
  const hide = () => {
    if (lamp < 0) return;
    lamp = -1;
    button?.remove();
    removeEventListener("keydown", key);
  };
  return {
    look(at: { x: number; z: number }, lamps: readonly Vector3[], lit: readonly boolean[]) {
      clearTimeout(timer);
      const next = inReach(at, lamps), home = next < 0 ? null : document.querySelector(".vm-cluster");
      if (!home || document.querySelector(".vm-prompt:not([data-lantern])")) return hide();
      if (!button) {
        button = document.createElement("button");
        button.type = "button";
        button.className = "vm-btn vm-prompt";
        button.dataset.lantern = "";
        button.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 3c3 4 5 6 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 1 2 2 2 3-6z"/></svg><span aria-live="polite"></span><kbd aria-hidden="true"></kbd>';
        button.addEventListener("click", use);
      }
      if (lamp < 0) addEventListener("keydown", key);
      lamp = next;
      const text = lit[next] ? "Put out the lantern" : "Light the lantern", [, words, hint] = button.children;
      if (words.textContent !== text) words.textContent = text;
      const k = keyLabel(codes("interact")[0]);
      if (hint.textContent !== k) hint.textContent = k;
      if (button.parentNode !== home) home.append(button);
      timer = window.setTimeout(hide, 600); // the village stopped being drawn
    },
  };
}
