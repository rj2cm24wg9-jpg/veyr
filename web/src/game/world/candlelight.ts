import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { edgePiece, homesteadBed, piecePoint, type Homestead, type Piece, type PieceKind } from "../systems/homestead.ts";

/** Where the candle's flame stands beside the bed, in the bed's own space. */
export const FLAME = new THREE.Vector3(0.77, 0.455, 0.66);
/** A vertex this red is a flame itself: it burns in its own green and blue whatever light falls on it. */
export const FLAME_RED = 2;
/** How far a flame lights, how many burn at once, and how finely the walls round each are known. */
export const REACH = 6, SLOTS = 6, BINS = 256;

/** A slow, uneven breath of a few percent; never a blink. */
export const flicker = (seconds: number) => 1 + 0.035 * Math.sin(seconds * 5.1) + 0.025 * Math.sin(seconds * 8.7 + 1.3) + 0.02 * Math.sin(seconds * 13.9 + 0.4);
/** Firelight is lost in sunlight: whole at night, most of it at dusk, a faint warm patch at noon. */
export const inDaylight = (sun: number) => 1 - 0.8 * THREE.MathUtils.smoothstep(sun, 1.2, 2.4);

type Fire = {
  /** where the light is cast from, in the piece's own space: beside or above the flame, or it would only skim what lies level with it */
  from: readonly [number, number, number];
  bright: number;
  /** the painted colours that burn, and what they burn as */
  burns: readonly (readonly [painted: number, burning: number])[];
};
export const FIRES: Partial<Record<PieceKind, Fire>> = {
  torch: { from: [0, 1.8, 0], bright: 3.4, burns: [[0xffb347, 0xffb347]] },
  // its flame is shut inside the glass, so the glass glows
  lantern: { from: [0.48, 1.72, 0], bright: 3, burns: [[0x9fc6d4, 0xffb95e]] },
  campfire: { from: [0, 0.85, 0], bright: 3.6, burns: [[0xef701c, 0xef701c], [0xffd261, 0xffd261]] },
  base_furnace: { from: [0, 0.6, 0.8], bright: 2.2, burns: [[0xff8c3a, 0xff8c3a]] },
  base_forge: { from: [0, 1.1, 0.3], bright: 3, burns: [] },
};
const CANDLE: Fire = { from: [FLAME.x, FLAME.y + 0.25, FLAME.z], bright: 2.2, burns: [] };

/** What light passes, in the wall's own space: half its width, sill and head. Any other edge piece but a fence is solid. */
const OPENING: Partial<Record<PieceKind, readonly [half: number, sill: number, head: number]>> = { doorway: [0.565, -1, 2.08], window: [0.5, 0.79, 1.61] };

/** Sets a piece's own flames burning, once, when its geometry is made. The forge is built cold, so it is given its coals. */
export function kindle(kind: PieceKind, geo: THREE.BufferGeometry) {
  if (kind === "base_forge") {
    const coals = new THREE.PlaneGeometry(0.72, 0.34).rotateX(-Math.PI / 2).translate(0, 0.7, 0.25);
    const { g, b } = new THREE.Color(0xf0601e);
    coals.setAttribute("color", new THREE.Float32BufferAttribute([0, 1, 2, 3].flatMap(() => [FLAME_RED, g, b]), 3));
    const lit = mergeGeometries([geo, coals]);
    geo.dispose();
    coals.dispose();
    return lit;
  }
  const rgb = geo.attributes.color;
  for (const [painted, burning] of FIRES[kind]?.burns ?? []) {
    const was = new THREE.Color(painted), now = new THREE.Color(burning);
    let lit = 0;
    for (let i = 0; i < rgb.count; i++)
      if (Math.abs(rgb.getX(i) - was.r) + Math.abs(rgb.getY(i) - was.g) + Math.abs(rgb.getZ(i) - was.b) < 1e-4) { rgb.setXYZ(i, FLAME_RED, now.g, now.b); lit++; }
    if (!lit) console.error(`candlelight: ${kind} has no flame painted ${painted.toString(16)}`);
  }
  return geo;
}

export type Lamp = { key: string; x: number; y: number; z: number; bright: number; phase: number };
export type Wall = { x: number; z: number; foot: number; /** stands along z */ side: boolean; gap?: readonly [number, number, number] };

export function lampsOf(plot: Homestead, yOf: (p: Piece) => number): Lamp[] {
  const home = homesteadBed(plot);
  return plot.pieces.flatMap((p) => {
    const fire = p === home ? CANDLE : FIRES[p.kind];
    if (!fire) return [];
    const at = piecePoint(p), c = Math.cos(p.turn * Math.PI / 2), s = Math.sin(p.turn * Math.PI / 2), [x, y, z] = fire.from;
    return [{ key: `${p.kind}:${p.i}:${p.j}:${p.turn}`, x: at.x + x * c + z * s, y: yOf(p) + y, z: at.z - x * s + z * c, bright: fire.bright, phase: p.i * 7.3 + p.j * 3.1 }];
  });
}
export const wallsOf = (plot: Homestead, yOf: (p: Piece) => number): Wall[] => plot.pieces
  .filter((p) => edgePiece(p.kind) && p.kind !== "fence")
  .map((p) => ({ ...piecePoint(p), foot: yOf(p), side: p.turn % 2 === 1, gap: OPENING[p.kind] }));

/**
 * What stands round a lamp, one texel to a direction: 1/distance to a solid wall, 1/distance to a wall with an opening,
 * and the slopes from the lamp to that opening's sill and head. Directions run round a diamond and distances are
 * |x| + |z|, because along a straight wall 1/distance is then exactly linear, which is what the texture filter draws.
 */
export function wallsRound(lamp: Pick<Lamp, "x" | "y" | "z">, walls: readonly Wall[], out: Float32Array) {
  out.fill(0);
  for (const w of walls) {
    const dx = w.x - lamp.x, dz = w.z - lamp.z, ahead = w.side ? dx : dz;
    if (Math.hypot(dx, dz) > REACH + 1 || Math.abs(ahead) < 0.01) continue;
    for (let k = 0; k < BINS; k++) {
      const u = k / BINS, px = u < 0.5 ? 1 - 4 * u : 4 * u - 3, pz = (u < 0.5 ? 1 : -1) * (1 - Math.abs(px));
      const near = (w.side ? px : pz) / ahead; // 1/distance to the wall's line; negative behind the lamp
      if (near < 1e-3) continue;
      const along = Math.abs(w.side ? pz / near - dz : px / near - dx), o = k * 4;
      if (along > 1.001) continue; // neighbours meet on the corner of the grid
      if (!w.gap || along > w.gap[0]) out[o] = Math.max(out[o], near);
      if (w.gap && near > out[o + 1]) {
        out[o + 1] = near;
        out[o + 2] = (w.foot + w.gap[1] - lamp.y) * near;
        out[o + 3] = (w.foot + w.gap[2] - lamp.y) * near;
      }
    }
  }
}

/** The glow at a pixel, added to what the material has already worked out: `paint` is the colour it falls on. */
const glow = (paint: string) => `{
		// a row vector times viewMatrix undoes its turn: back to world space, where the walls are known
		vec3 here = cameraPosition - ( vec4( vViewPosition, 0.0 ) * viewMatrix ).xyz;
		vec3 hearth = here - uHearth.xyz;
		if ( dot( hearth, hearth ) < uHearth.w ) {
			vec3 up = ( vec4( normal, 0.0 ) * viewMatrix ).xyz;
			float pool = 0.0;
			for ( int i = 0; i < ${SLOTS}; i ++ ) {
				vec3 ray = here - uLamp[ i ].xyz;
				float far = dot( ray, ray );
				if ( uLamp[ i ].w <= 0.0 || far >= ${(REACH * REACH).toFixed(1)} ) continue;
				float facing = 0.2 - dot( up, ray ) * inversesqrt( far + 1e-4 );
				if ( facing <= 0.0 ) continue;
				float run = abs( ray.x ) + abs( ray.z ) + 1e-4;
				float turn = ray.z < 0.0 ? 0.75 + 0.25 * ray.x / run : 0.25 - 0.25 * ray.x / run;
				vec4 wall = textureLod( uWalls, vec2( turn + ${(0.5 / BINS).toFixed(8)}, ( float( i ) + 0.5 ) * ${(1 / SLOTS).toFixed(8)} ), 0.0 );
				vec2 past = smoothstep( 0.0, 0.05, run - 1.0 / max( wall.rg, 1e-4 ) );
				float rise = ray.y / run;
				float open = smoothstep( -0.02, 0.02, min( rise - wall.b, wall.a - rise ) );
				float fade = 1.0 - far * far * ${(1 / REACH ** 4).toFixed(8)};
				pool += uLamp[ i ].w * facing / 1.2 * fade * fade / ( 0.8 + far ) * ( 1.0 - past.x ) * ( 1.0 - past.y * ( 1.0 - open ) );
			}
			// amber by the flame, a dull dusk rose where it gives out
			outgoingLight += ${paint} * pool * mix( vec3( 0.72, 0.42, 0.34 ), vec3( 1.0, 0.56, 0.24 ), min( 1.0, pool * 4.0 ) );
		}
	}`;
/** Amber on true green is an acid yellow: by firelight the land is seen half in its own colour, half as plain warm earth. */
const TURF = "mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.4, 0.5, 0.1 ) ) ) * vec3( 1.5, 0.95, 0.7 ), 0.6 )";
const FLAMES = "\n\tif ( vColor.r > 1.5 ) outgoingLight = vec3( 1.0, vColor.gb * 0.85 ) * 1.25;";

/** The homestead now standing: the hands are drawn apart from the world, in a scene of their own, and ask here. */
let hearths: { reaching(at: THREE.Vector3, from: THREE.Vector3): number } | null = null;
const at = new THREE.Vector3(), turnBack = new THREE.Quaternion();
/** Turns the light in the hands' own scene towards the fires near the player, or puts it out. */
export function warmHands(light: THREE.DirectionalLight, camera: THREE.Camera) {
  const glow = hearths?.reaching(at.setFromMatrixPosition(camera.matrixWorld).setY(at.y - 0.3), light.position) ?? 0;
  light.intensity = glow * HANDS;
  if (!glow) return;
  // from a little above and behind as well: a fire straight ahead would leave the side that is seen in the dark
  light.position.normalize().applyQuaternion(turnBack.setFromRotationMatrix(camera.matrixWorld).invert()).add(at.set(0, 0.5, 0.7));
}
const HANDS = 6;

/**
 * The fires the player has built, worked out by the homestead's own material. Real lights would be paid for by every lit
 * surface on screen; these cost no draw and touch only the materials told to catch them. Walls stop them; furniture does not.
 */
export function candlelit(material: THREE.Material) {
  const half = new Uint16Array(BINS * SLOTS * 4), row = new Float32Array(BINS * 4);
  const map = new THREE.DataTexture(half, BINS, SLOTS, THREE.RGBAFormat, THREE.HalfFloatType);
  map.wrapS = THREE.RepeatWrapping;
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  /** world position, and how brightly it burns now (0: out) */
  const uLamp = { value: Array.from({ length: SLOTS }, () => new THREE.Vector4()) };
  /** a ball round every fire that burns, so that ground far from them all is told so by one test */
  const uHearth = { value: new THREE.Vector4() };
  const slots = Array.from({ length: SLOTS }, () => ({ lamp: null as Lamp | null, level: 0 }));
  let lamps: Lamp[] = [], wanted: Lamp[] = [], walls: Wall[] = [], built = false, before = 0;
  const mid = new THREE.Vector4(), chosenAt = new THREE.Vector3(Infinity, 0, 0);
  const know = (i: number) => {
    wallsRound(slots[i].lamp!, walls, row);
    for (let k = 0; k < row.length; k++) half[i * row.length + k] = THREE.DataUtils.toHalfFloat(row[k]);
    map.needsUpdate = true;
  };

  /** The nearest few burn. One that is burning keeps its place until another is a metre nearer, and they change over gently. */
  function aim(eye: THREE.Vector3, seconds: number, dim = 1) {
    const step = Math.max(0, seconds - before) / 0.35;
    before = seconds;
    if (built || eye.distanceToSquared(chosenAt) > 0.25) {
      const far = new Map(lamps.map((l) => [l, Math.hypot(l.x - eye.x, l.y - eye.y, l.z - eye.z) - (slots.some((s) => s.lamp === l) ? 1 : 0)]));
      wanted = lamps.length > SLOTS ? [...lamps].sort((a, b) => far.get(a)! - far.get(b)!).slice(0, SLOTS) : lamps;
      chosenAt.copy(eye);
    }
    slots.forEach((slot, i) => {
      const stays = !!slot.lamp && wanted.includes(slot.lamp);
      slot.level = THREE.MathUtils.clamp(slot.level + (stays ? step : -step), 0, 1);
      if (!stays && slot.level === 0) {
        slot.lamp = wanted.find((l) => !slots.some((s) => s.lamp === l)) ?? null;
        if (slot.lamp) {
          know(i);
          if (built) slot.level = 1; // just built, or just loaded: alight at once
        }
      }
      const l = slot.lamp;
      if (l) uLamp.value[i].set(l.x, l.y, l.z, l.bright * slot.level * dim * flicker(seconds + l.phase));
      else uLamp.value[i].w = 0;
    });
    built = false;
    const lit = uLamp.value.filter((l) => l.w > 0), ball = uHearth.value.set(0, 0, 0, 0);
    if (!lit.length) return;
    for (const l of lit) ball.add(mid.set(l.x, l.y, l.z, 0));
    ball.divideScalar(lit.length);
    ball.w = (Math.max(...lit.map((l) => Math.hypot(l.x - ball.x, l.y - ball.y, l.z - ball.z))) + REACH) ** 2;
  }

  let frame = -1, sun: THREE.DirectionalLight | undefined;
  const eye = new THREE.Vector3();
  const undo: (() => void)[] = [];
  /** Lets a Lambert material catch the firelight. `flames` is for the one whose vertices may themselves be burning. */
  function light(mat: THREE.Material, flames = false) {
    const { onBeforeCompile, onBeforeRender, customProgramCacheKey } = mat, key = customProgramCacheKey.call(mat);
    // three calls this for every object drawn with the material, whichever is in view, before it sends the uniforms
    mat.onBeforeRender = (renderer, scene, camera, ...rest) => {
      onBeforeRender.call(mat, renderer, scene, camera, ...rest);
      if (renderer.info.render.frame === frame) return;
      frame = renderer.info.render.frame;
      if (sun?.parent !== scene) sun = scene.children.find((o): o is THREE.DirectionalLight => (o as THREE.DirectionalLight).isDirectionalLight);
      aim(eye.setFromMatrixPosition(camera.matrixWorld), performance.now() / 1000, inDaylight(sun?.intensity ?? 0));
    };
    mat.onBeforeCompile = (shader, renderer) => {
      onBeforeCompile.call(mat, shader, renderer);
      Object.assign(shader.uniforms, { uLamp, uHearth, uWalls: { value: map } });
      const swap = (from: string, to: string) => {
        if (!shader.fragmentShader.includes(from)) throw new Error("candlelight: no " + from);
        shader.fragmentShader = shader.fragmentShader.replace(from, to);
      };
      swap("#include <common>", `#include <common>
uniform vec4 uLamp[ ${SLOTS} ];
uniform vec4 uHearth;
uniform highp sampler2D uWalls;`);
      swap("#include <opaque_fragment>", (flames ? glow("diffuseColor.rgb") + FLAMES : glow(TURF)) + "\n\t#include <opaque_fragment>");
    };
    mat.customProgramCacheKey = () => key + "|firelight" + (flames ? 2 : 1);
    mat.needsUpdate = true;
    undo.push(() => { Object.assign(mat, { onBeforeCompile, onBeforeRender, customProgramCacheKey }); mat.needsUpdate = true; });
  }
  light(material, true);

  /** How much firelight reaches a point, whichever way it faces, and from where. The shader's sum, for what it cannot draw. */
  function reaching(at: THREE.Vector3, from: THREE.Vector3) {
    let sum = 0;
    from.set(0, 0, 0);
    uLamp.value.forEach((l, i) => {
      const x = at.x - l.x, y = at.y - l.y, z = at.z - l.z, far = x * x + y * y + z * z;
      if (l.w <= 0 || far >= REACH * REACH) return;
      const run = Math.abs(x) + Math.abs(z) + 1e-4, turn = z < 0 ? 0.75 + 0.25 * x / run : 0.25 - 0.25 * x / run;
      const o = (i * BINS + Math.round(turn * BINS) % BINS) * 4, [solid, wall, sill, head] = [0, 1, 2, 3].map((k) => THREE.DataUtils.fromHalfFloat(half[o + k]));
      if (run * solid > 1 || run * wall > 1 && (y / run < sill || y / run > head)) return;
      const fade = 1 - far * far / REACH ** 4, glow = l.w * fade * fade / (0.8 + far);
      sum += glow;
      from.x -= x * glow; from.y -= y * glow; from.z -= z * glow;
    });
    return sum;
  }
  const burning = { reaching };
  hearths = burning;
  return {
    aim, light, reaching, uLamp, uHearth, map,
    /** When the homestead itself is gone. Not tied to a material's dispose: changing quality calls that and keeps the material. */
    dispose() {
      map.dispose();
      for (const f of undo) f();
      if (hearths === burning) hearths = null;
    },
    /** After anything is built, taken down or chosen as home. A fire that is still there burns on; one that is gone is out. */
    refresh(plot: Homestead, yOf: (p: Piece) => number) {
      lamps = lampsOf(plot, yOf);
      walls = wallsOf(plot, yOf);
      slots.forEach((slot, i) => {
        slot.lamp = lamps.find((l) => l.key === slot.lamp?.key) ?? null;
        if (slot.lamp) know(i);
        else uLamp.value[i].w = slot.level = 0;
      });
      if (!lamps.length) uHearth.value.w = 0;
      built = true;
    },
  };
}
