import * as THREE from "three";
import { BOSSES } from "../data/bosses";
import { mineCenter } from "../data/mining";
import { ZONES } from "../data/zones";
import { Decal } from "../engine/fx";
import { loadModel } from "../engine/models";
import { tag } from "../engine/tag";
import { mineFloor } from "./mineLayout";
import { DIAL, LANDING, SHAFT, ShaftRun, along, blow, needle, under } from "./shift-approach-run";
import type { ZoneBuild, ZoneEnv } from "./zone";
import { buildMine } from "./zones/mine";

/**
 * The way down to the Shift Below. While Bram stands, the lift at the old landing is on the floor with his roots round it
 * and the haulage line is dark. Once he has fallen the roots let go, and the cable runs with nobody at the crank: its
 * lamps wake ahead of you from the Cart Hall, and at the landing three bells ring and an empty cage comes down on the red
 * ring, as it will in the fight. Step back during the bells and it is called off; walk away and it is hauled up again.
 *
 * It wraps the mine's own builder and changes nothing in it. The rules are in shift-approach-run.ts. It saves nothing: it
 * reads the world's flag for Bram. When the Shift Below itself is registered it comes up at this very spot, so then this
 * leaves the landing to it and keeps only the lamps that lead there.
 */

const X = ZONES.mine.ox;
const MODEL = "/models/shared_shift_cage_a.glb"; // Blender, scripts/shift-below/make_shift_cage.py
const DANGER = 0xd8452a; // the red the coach teaches, and the fight's own
const CAGE_H = 2.73;

/** What a part of the line does, besides the lamps along it (above 0: the share of the line it waits for). */
const STILL = 0, ROOT = -1, SAP = -2, NEEDLE = -3, SIGNAL = -4;

/** Boxes and tubes in one mesh, each part with what it does. */
class Line {
  private pos: number[] = [];
  private col: number[] = [];
  private at: number[] = [];
  private c = new THREE.Color();
  add(g: THREE.BufferGeometry, color: number, at: number) {
    const f = g.index ? g.toNonIndexed() : g;
    f.computeVertexNormals();
    const p = f.getAttribute("position"), n = f.getAttribute("normal");
    this.c.setHex(color);
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      // painted light from above: nothing down here casts it
      const k = at > 0 ? 1 : 0.55 + 0.45 * n.getY(i);
      this.col.push(this.c.r * k, this.c.g * k, this.c.b * k);
      this.at.push(at);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("aAt", new THREE.Float32BufferAttribute(this.at, 1));
    return g;
  }
}

const tube = (pts: THREE.Vector3[], r: number, sides = 5, steps = pts.length * 3) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), steps, r, sides);
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/** The lift's dial at the mouth: two posts, a plate, a bone face with its marks, the needle, and a signal lamp under a hood. */
function drawDial(line: Line) {
  const f = mineFloor(DIAL.x, DIAL.z), at = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(X + DIAL.x + x, f + y, DIAL.z + z);
  const wood = 0x6b4a36, iron = 0x3a3130, y = 1.62;
  for (const s of [-1, 1]) line.add(at(new THREE.BoxGeometry(0.13, 2.3, 0.13), s * 0.62, 1.1, 0.06), wood, STILL);
  line.add(at(new THREE.BoxGeometry(1.62, 0.12, 0.3), 0, 2.28, 0), wood, STILL);
  line.add(at(new THREE.BoxGeometry(1.16, 1.12, 0.07), 0, y, 0.02), 0x4b3427, STILL);
  line.add(at(new THREE.CylinderGeometry(DIAL.r + 0.05, DIAL.r + 0.05, 0.05, 20).rotateX(Math.PI / 2), 0, y, -0.03), iron, STILL);
  line.add(at(new THREE.CylinderGeometry(DIAL.r, DIAL.r, 0.05, 20).rotateX(Math.PI / 2), 0, y, -0.045), 0xe8d3a6, STILL);
  // the marks run from the bottom of the shaft round to the top; the two ends are the ones to read
  for (let i = 0; i <= 6; i++) {
    const a = needle(i / 6), end = i === 0 || i === 6, r = DIAL.r * 0.8;
    // seen from the mouth, which looks along +z, right is -x
    line.add(at(new THREE.BoxGeometry(end ? 0.07 : 0.03, end ? 0.15 : 0.1, 0.02).rotateZ(a), -Math.sin(a) * r, y + Math.cos(a) * r, -0.08), end ? 0x8c2a18 : iron, STILL);
  }
  line.add(at(new THREE.BoxGeometry(0.045, DIAL.r * 0.95, 0.025).translate(0, DIAL.r * 0.33, 0), 0, y, -0.1), 0x1a1210, NEEDLE);
  line.add(at(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 8).rotateX(Math.PI / 2), 0, y, -0.11), 0xb98a3c, STILL);
  line.add(at(new THREE.ConeGeometry(0.2, 0.13, 6), 0, 2.68, -0.02), 0x4a3526, STILL);
  line.add(at(new THREE.CylinderGeometry(0.1, 0.125, 0.24, 6), 0, 2.49, -0.02), 0xffb060, SIGNAL);
  return `vec2(${(X + DIAL.x).toFixed(3)}, ${(f + y).toFixed(3)})`;
}

/** The haulage cable over the rails with its lamps, and the roots round the landing. */
function drawLine(landing: boolean) {
  const line = new Line();
  const hub = landing ? drawDial(line) : "vec2(0.0)";
  const pts: THREE.Vector3[] = [];
  const over = (z: number) => {
    const x = z > LANDING.z - 4 ? THREE.MathUtils.lerp(mineCenter(LANDING.z - 4) - 1, LANDING.x, (z - LANDING.z + 4) / 4) : mineCenter(z) - 1;
    return new THREE.Vector3(X + x, mineFloor(x, z) + 3.2, z);
  };
  const n = 6, step = (LANDING.z - 1.4 - SHAFT.from) / n;
  for (let i = 0; i <= n; i++) {
    const z = SHAFT.from + i * step, p = over(z);
    pts.push(p);
    if (i < n) pts.push(over(z + step / 2).add(new THREE.Vector3(0, -0.14, 0)));
    // a miner's lamp: hood, glass, foot
    const at = Math.max(0.02, along(z)), y = p.y - 0.42;
    line.add(box(0.03, 0.3, 0.03, p.x, y + 0.27, z), 0x1c1512, 0);
    line.add(new THREE.ConeGeometry(0.19, 0.13, 6).translate(p.x, y + 0.17, z), 0x4a3526, 0);
    line.add(new THREE.CylinderGeometry(0.095, 0.12, 0.22, 6).translate(p.x, y, z), 0xffb060, at);
    line.add(new THREE.CylinderGeometry(0.14, 0.14, 0.05, 6).translate(p.x, y - 0.13, z), 0x4a3526, 0);
  }
  line.add(tube(pts, 0.028, 4), 0x2a201b, 0);
  if (landing) {
    // roots, like those of the shrine's door, over the cage from one side to the other, with a bead of sap in the front
    const f = mineFloor(LANDING.x, LANDING.z), v = (x: number, y: number, z: number) => new THREE.Vector3(X + LANDING.x + x, f + y, LANDING.z + z);
    const roots: [THREE.Vector3[], number][] = [
      [[v(-1.7, -0.1, -1.1), v(-1.05, 0.9, -0.95), v(0, 1.75, -0.98), v(1, 2.4, -0.85), v(0.9, 2.95, 0.3), v(0.2, 2.6, 1.05), v(-0.6, -0.1, 1.5)], 0.13],
      [[v(1.6, -0.1, -1.2), v(1, 0.7, -0.98), v(0.1, 1.35, -1.0), v(-0.95, 2.1, -0.9), v(-1.05, 2.6, 0.2), v(-0.9, 1.2, 1.0), v(-1.5, -0.1, 1.3)], 0.15],
      [[v(-1.3, -0.1, 0.9), v(-1.05, 1.1, 0.2), v(-0.98, 1.5, -0.8), v(0.2, 0.75, -1.02), v(1.05, 0.5, -0.5), v(1.6, -0.1, 0.4)], 0.1],
      [[v(1.7, -0.1, 0.9), v(1.08, 1.3, 0.5), v(1.02, 2, -0.5), v(0.7, 2.9, 0), v(-0.3, 2.95, 0.4), v(-1.5, -0.1, 0.2)], 0.11],
    ];
    for (const [p, r] of roots) line.add(tube(p, r, 6, 18), 0x5b4433, ROOT);
    line.add(new THREE.IcosahedronGeometry(0.2, 1).scale(1, 1.25, 0.6).translate(X + LANDING.x + 0.05, f + 1.5, LANDING.z - 1.1), 0xffa640, SAP);
  }
  const u = { uLit: { value: 0 }, uRed: { value: 0 }, uSeal: { value: 1 }, uSway: { value: 0 }, uT: { value: 0 }, uTurn: { value: needle(0) } };
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aAt;\nuniform float uLit, uRed, uSeal, uSway, uT, uTurn;")
      .replace("#include <color_vertex>", `#include <color_vertex>
        if (aAt > 0.0) {
          float on = smoothstep(aAt - 0.04, aAt, uLit) * step(0.001, uLit);
          float gut = 0.88 + 0.12 * sin(uT * 7.0 + aAt * 40.0);
          vColor.rgb = mix(vec3(0.055, 0.042, 0.036), mix(vec3(1.05, 0.42, 0.09) * gut, vec3(1.15, 0.045, 0.02), uRed), on);
        } else if (aAt < -3.5) {
          // the signal lamp by the dial: lit once the roots have let go, red while the bells ring
          vColor.rgb = mix(vec3(0.055, 0.042, 0.036), mix(vec3(1.05, 0.42, 0.09), vec3(1.15, 0.045, 0.02), uRed), 1.0 - uSeal);
        } else if (aAt < -1.5 && aAt > -2.5) vColor.rgb *= 1.0 + 0.45 * sin(uT * 1.6);`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        if (aAt < -3.5) {
        } else if (aAt < -2.5) {
          vec2 q = transformed.xy - ${hub};
          float c = cos(uTurn), s = sin(uTurn);
          transformed.xy = ${hub} + vec2(q.x * c - q.y * s, q.x * s + q.y * c);
        } else if (aAt < 0.0) transformed.y -= (1.0 - uSeal) * 3.6; // the roots draw back into the ground
        else if (position.z > 40.0) transformed.x += uSway * 0.05 * sin(uT * 31.0 + position.z * 2.3);`);
  };
  mat.customProgramCacheKey = () => "shift-line|" + hub;
  const mesh = tag(new THREE.Mesh(line.geometry(), mat), "prop");
  mesh.name = "shift-line";
  return { mesh, u };
}

export function addShiftApproach(b: ZoneBuild, env: ZoneEnv, fight = !!BOSSES.shift_below): ZoneBuild {
  const run = new ShaftRun();
  const { mesh: line, u } = drawLine(!fight);
  b.root.add(line);
  const x = X + LANDING.x, z = LANDING.z, floor = b.groundAt(x, z);
  const top = Math.min(floor + 8, b.ceiling?.(x, z) ?? floor + 7);
  const drumY = top - 0.55, high = Math.max(2.5, drumY - floor - CAGE_H - 0.9);
  const hoist = new THREE.Group();
  hoist.position.set(x, floor, z);
  let cage: THREE.Mesh | null = null, chain: THREE.Mesh | null = null, drum: THREE.Mesh | null = null;
  const time = { value: 0 };
  const ring = fight ? null : new Decal(time);
  if (!fight) {
    b.root.add(hoist, ring!.mesh);
    env.col.circle(x, z, 1.1, () => run.landed);
    for (const s of [-1, 0, 1]) env.col.circle(X + DIAL.x + s * 0.5, DIAL.z, 0.22);
    void loadModel(MODEL).then(({ scene }) => {
      const mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x120c08 });
      const piece = (n: string) => {
        const o = scene.getObjectByName(n) as THREE.Mesh | undefined;
        if (!o?.geometry) throw new Error(`shift approach: missing piece ${n}`);
        const m = tag(new THREE.Mesh(o.geometry, mat), "prop");
        m.name = "shift-approach-" + n;
        hoist.add(m);
        return m;
      };
      cage = piece("cage_b");
      cage.castShadow = cage.receiveShadow = true;
      chain = piece("chain");
      drum = piece("drum");
      drum.position.y = drumY - floor;
      pose();
    }, (err) => console.warn("shift approach: the cage failed to load", err));
  }

  const pose = () => {
    if (!cage || !chain || !drum) return;
    const y = run.lift * high, shake = run.st === "tell" ? Math.sin(time.value * 37) * 0.03 : 0;
    cage.position.set(shake, y, 0);
    cage.rotation.y = run.st === "sealed" ? 0.12 : Math.sin(time.value * 0.7) * 0.06 * run.lift;
    // the chain hangs from the drum: 8 m of links, drawn up to fit
    chain.position.set(shake, drumY - floor, 0);
    chain.scale.y = Math.max(0.05, (drumY - floor - y - CAGE_H + 0.1) / 8);
    drum.rotation.x = -y * 2.2;
  };

  let last = -9, cued = -99, click = 0, looked = false;
  const update = (dt: number, t: number) => {
    // it only runs while you are down here: a gap is a visit that ended
    if (t - last > 1 || t < last) run.leave();
    last = t;
    time.value = u.uT.value = t;
    const all = env.players().filter((p) => !p.dead && p.zone === "mine");
    const me = env.players()[0], here = !!me && !me.dead && me.zone === "mine";
    const mine = here ? { x: me.x - X, z: me.z } : null;
    const close = mine ? Math.hypot(mine.x - LANDING.x, mine.z - LANDING.z) : 99;
    const spots = all.map((p) => ({ x: p.x - X, z: p.z }));
    // with the fight in place nobody comes near this cage, because there is none
    const events = run.step(dt, env.flag("bram"), fight ? spots.filter((p) => Math.hypot(p.x - LANDING.x, p.z - LANDING.z) > SHAFT.leave) : spots);
    for (const e of events) {
      if (e === "wake" && mine && mine.z > SHAFT.from - SHAFT.ahead - 1) {
        env.audio.clack();
        if (t - cued > 25) env.say("The cable is running. There is nobody at the crank.");
        cued = t;
      } else if (e === "bell" && close > 16) {
        // heard up the shaft by whoever is reading the dial
        if (mine && Math.hypot(mine.x - DIAL.x, mine.z - DIAL.z) < 9) env.audio.bell(0.05, 330);
      } else if (close > 16) continue;
      else if (e === "bell") {
        env.audio.bell(0.22, 330);
        if (run.t < SHAFT.stroke) env.say("Three bells. Stand clear of the red.");
      } else if (e === "slack") {
        env.audio.clack();
        env.say("The bells stop. Whatever it was, it waits.");
      } else if (e === "land") {
        env.audio.thud();
        env.shake(close < 8 ? 0.4 : 0.15);
        const dmg = mine && under(mine) ? blow(me.hp) : 0;
        if (dmg) env.hurt(dmg, x, z);
      }
    }
    if (run.st === "rise" && close < 16 && (click -= dt) <= 0) {
      env.audio.clack();
      click = 0.42;
    }
    if (run.st === "up") looked = false;
    const stroke = run.st === "tell" ? Math.max(0, 1 - (run.t % SHAFT.stroke) / SHAFT.stroke) : 0;
    u.uLit.value = run.lit;
    u.uRed.value = run.st === "tell" ? 0.45 + 0.55 * stroke : run.st === "fall" ? 1 : 0;
    u.uSeal.value = run.seal;
    u.uSway.value = run.st === "tell" || run.st === "rise" ? 1 : run.lit * 0.25;
    if (ring) {
      if (run.warn > 0) ring.show(0, x, floor, z, 0, SHAFT.r, run.warn, { color: DANGER });
      else ring.hide();
    }
    // an old needle: it trembles while the drum is turning
    u.uTurn.value = needle(run.lift) + (run.st === "rise" || run.st === "tell" ? Math.sin(t * 23) * 0.025 : 0);
    pose();
  };

  if (!fight) {
    b.interacts = [...(b.interacts ?? []), {
      x: X + DIAL.x, z: DIAL.z, r: 2.2,
      label: () => "Read the lift's dial",
      act: () => env.say(
        run.st === "sealed" ? "The lift stands at the bottom. The needle is stiff with roots: a warden's work."
          : run.st === "down" ? "The lift is down, at the end of the rails."
            : run.st === "up" ? "The lift is up, past the Cart Hall. Nobody has wound it." : "The needle is moving."),
    }, {
      x, z, r: 2.6,
      label: () => (run.st === "sealed" ? "Look at the seal" : run.st === "down" ? "Look in the cage" : null),
      act: () => {
        if (run.st === "sealed") return env.say("A warden's roots, sealed with sap. Bram's. It will not move while he stands.");
        env.audio.clack();
        env.say(looked ? "Still empty. Leave it, and it will go back up." : "Empty. The bar is still warm, as if somebody had just stepped out.");
        looked = true;
      },
    }];
  }
  const before = b.update;
  b.update = (dt, t) => {
    before?.(dt, t);
    update(dt, t);
  };
  return b;
}

/** The mine, with the way down to the Shift Below in it. */
export const buildMineApproach = (env: ZoneEnv): ZoneBuild => addShiftApproach(buildMine(env), env);
