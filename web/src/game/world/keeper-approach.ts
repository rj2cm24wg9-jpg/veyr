import * as THREE from "three";
import { BOSSES } from "../data/bosses";
import { ZONES } from "../data/zones";
import { Decal } from "../engine/fx";
import { ChunkBatch, Scatter } from "../engine/kit";
import { loadModel } from "../engine/models";
import { tag } from "../engine/tag";
import { GATE, HANG, PANS, PRICE, REACH, RUTS, TOLL, TollRun, from, kept, panAt, place, type Spot } from "./keeper-approach-run.ts";
import type { ZoneBuild, ZoneEnv } from "./zone";
import { buildKingdom } from "./zones/kingdom";

/**
 * The Keeper of Tolls, met on the Kingsroad before he is ever fought. His balance stands over the wheat with him under it,
 * dark against his own accounts, and its bell tolls once as you come up the road. A painted board has the price for those
 * who cannot read and he has it for the rest: two stamps, one from each pan, and no crowns. Stand on a pan and it sinks
 * under you, the beam tips, and a red seal is struck on his board. Give both and the bell rings twice, the lamps burn gold,
 * he bows, and gold runs along the wheel ruts to the customs gate they go under, which is bricked up. Turn back instead and
 * the beam comes level, the lamps go pale, and nothing is owed. No fight begins here, and the road is never barred.
 *
 * It wraps the kingdom's own builder. The rules are in keeper-approach-run.ts; where people stand decides all of it, so a
 * friend beside you sees the same. It saves nothing. When his fight is registered it has the yard behind, and this gives way.
 */
const X = ZONES.kingdom.ox;
const BALANCE = "/models/kingdom_toll_balance_a.glb"; // Blender, scripts/keeper-approach/make_keeper_toll.py
const KEEPER = "/models/kingdom_toll_keeper_a.glb"; // the same script
const SAFE = 0x4fbf9a, GOLD = 0xffc35a;
/** what a part does: stands, is the beam, either pan, a lamp, either seal, the man, the bell, or the ruts (3 and up: 9 at the road to 10 at the bricks) */
const STILL = 0, BEAM = 1, PAN = 2, LAMP = 4, SEAL = 5, MAN = 7, BELL = 8, RUT = 9;
const BEHIND = -0.3, DAIS = 0.95, BELL_AT = { y: 6.02, z: -0.4 };

/** One mesh of everything, in the balance's own space, moved and lit by its own shader. */
function drawToll(base: number, ground: (x: number, z: number) => number) {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], part: number[] = [];
  const v = new THREE.Vector3(), n3 = new THREE.Matrix3();
  const add = (src: THREE.BufferGeometry, m: THREE.Matrix4, at: number, lift = 1) => {
    const g = src.index ? src.toNonIndexed() : src, p = g.getAttribute("position"), n = g.getAttribute("normal"), c = g.getAttribute("color");
    n3.getNormalMatrix(m);
    for (let i = 0; i < p.count; i++) {
      pos.push(...v.fromBufferAttribute(p, i).applyMatrix4(m).toArray());
      nor.push(...v.fromBufferAttribute(n, i).applyMatrix3(n3).normalize().toArray());
      col.push(c.getX(i) * lift, c.getY(i) * lift, c.getZ(i) * lift);
      part.push(at);
    }
    if (g !== src) g.dispose();
  };
  const u = { uTilt: { value: 0 }, uTurn: { value: 0 }, uBow: { value: 0 }, uSwing: { value: 0 }, uLamp: { value: new THREE.Color(0.9, 0.42, 0.12) }, uSeal: { value: new THREE.Vector2() }, uGold: { value: -1 }, uT: { value: 0 } };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const f = (x: number) => x.toFixed(3);
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aPart;\nuniform float uTilt, uTurn, uBow, uSwing, uGold, uT;\nuniform vec2 uSeal;\nuniform vec3 uLamp;\nvarying vec3 vGlow;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        // his lanterns light what is near them, whatever the hour
        vec3 dl = vec3(abs(transformed.x) - 1.42, transformed.y - 3.5, transformed.z + 0.2);
        vGlow = aPart < 8.5 ? vColor.rgb * uLamp * 0.42 / (1.0 + 0.55 * dot(dl, dl)) : vec3(0.0);
        if (aPart > 8.99) {
          float k = aPart - 9.0, on = step(k, uGold);
          vGlow = vec3(1.0, 0.5, 0.08) * (on * (0.55 + 0.25 * sin(uT * 3.0 - k * 22.0)) + step(0.0, uGold) * 1.2 * exp(-pow((k - uGold) * 7.0, 2.0)));
        } else if (aPart > 7.5) {
          vec2 q = transformed.yz - vec2(${f(BELL_AT.y + 0.62)}, ${f(BELL_AT.z)});
          float c = cos(uSwing), s = sin(uSwing);
          transformed.yz = vec2(${f(BELL_AT.y + 0.62)}, ${f(BELL_AT.z)}) + vec2(q.x * c - q.y * s, q.x * s + q.y * c);
        } else if (aPart > 6.5) {
          vec3 q = transformed - vec3(0.0, ${f(DAIS + 1.25)}, ${f(BEHIND)});
          float up = smoothstep(-0.15, 0.25, q.y), b = uBow * up, c = cos(b), s = sin(b);
          q.yz = vec2(q.y * c - q.z * s, q.y * s + q.z * c);
          float a = uTurn * (0.35 + 0.65 * up);
          q.xz = vec2(q.x * cos(a) + q.z * sin(a), -q.x * sin(a) + q.z * cos(a));
          transformed = q + vec3(0.0, ${f(DAIS + 1.25)}, ${f(BEHIND)});
        } else if (aPart > 4.5) {
          float k = aPart > 5.5 ? uSeal.y : uSeal.x;
          vec3 h = vec3(aPart > 5.5 ? 0.66 : -0.66, 3.56, -0.92);
          transformed = h + (transformed - h) * k;
          vGlow += vec3(0.28, 0.02, 0.01) + step(0.0, uGold) * vec3(0.35, 0.16, 0.0);
        } else if (aPart > 3.5) vGlow = uLamp;
        else if (aPart > 2.5) transformed.y -= uTilt * ${f(HANG.dip)};
        else if (aPart > 1.5) transformed.y += uTilt * ${f(HANG.dip)};
        else if (aPart > 0.5) {
          float a = -uTilt * ${f(HANG.dip / HANG.out)}, c = cos(a), s = sin(a);
          vec2 q = transformed.xy - vec2(0.0, ${f(HANG.beam)});
          transformed.xy = vec2(0.0, ${f(HANG.beam)}) + vec2(q.x * c - q.y * s, q.x * s + q.y * c);
        }`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vGlow;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow;");
  };
  mat.customProgramCacheKey = () => "keeper-toll";
  const mesh = tag(new THREE.Mesh(new THREE.BufferGeometry(), mat), "prop");
  mesh.name = "keeper-toll";
  mesh.visible = false;
  mesh.position.set(X + TOLL.x, base, TOLL.z);
  mesh.rotation.y = TOLL.yaw;
  mesh.updateMatrixWorld(true);
  const home = mesh.matrixWorld.clone().invert(), m = new THREE.Matrix4();

  /** the ruts lie on the land as it is: two dark ribbons, each a little lighter at its lip */
  const ruts = () => {
    const path = new THREE.CatmullRomCurve3(RUTS.map((p) => new THREE.Vector3(p.x, 0, p.z))), steps = 22;
    for (const side of [-0.62, 0.62]) for (const [a, b, dark] of [[-0.17, 0.17, 1], [-0.26, -0.17, 0], [0.17, 0.26, 0]] as const) {
      const row = (i: number) => {
        const p = path.getPointAt(i / steps), t = path.getTangentAt(i / steps);
        return [a, b].map((w) => {
          const x = p.x - t.z * (side + w), z = p.z + t.x * (side + w);
          return v.set(X + x, ground(X + x, z) + 0.05, z).applyMatrix4(home).toArray();
        });
      };
      for (let i = 0; i < steps; i++) {
        const [p, q] = row(i), [r, s] = row(i + 1), k0 = RUT + i / steps, k1 = RUT + (i + 1) / steps;
        for (const [w, k] of [[p, k0], [q, k0], [s, k1], [p, k0], [s, k1], [r, k1]] as const) {
          pos.push(...w);
          nor.push(0, 1, 0);
          col.push(...(dark ? [0.085, 0.055, 0.035] : [0.3, 0.21, 0.12]));
          part.push(dark ? k : STILL);
        }
      }
    }
  };
  const dress = (kit: (n: string) => THREE.BufferGeometry, man: THREE.BufferGeometry) => {
    const at = (x: number, y: number, z: number) => m.makeTranslation(x, y, z);
    add(kit("stand"), m.identity(), STILL);
    add(kit("beam"), m.identity(), BEAM);
    add(kit("glass"), m.identity(), LAMP);
    for (const i of [0, 1]) {
      const s = i ? 1 : -1;
      add(kit("pan"), at(s * HANG.out, HANG.pan, HANG.fore), PAN + i);
      add(kit("seal"), at(s * 0.66, 3.56 - 0.27, -0.92), SEAL + i);
    }
    add(kit("bell"), at(0, BELL_AT.y, BELL_AT.z), BELL);
    add(man, at(0, DAIS, BEHIND), MAN, 1.15);
    for (const [name, o] of [["price", PRICE], ["gate", GATE]] as const)
      add(kit(name), m.makeRotationY(o.yaw).setPosition(X + o.x, ground(X + o.x, o.z) - 0.12, o.z).premultiply(home), STILL);
    ruts();
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute("aPart", new THREE.Float32BufferAttribute(part, 1));
    mesh.geometry.dispose();
    mesh.geometry = g;
    mesh.castShadow = mesh.receiveShadow = true;
    return true;
  };
  return { mesh, u, dress };
}

type ZonePlayer = ReturnType<ZoneEnv["players"]>[number];
const { bounds: B } = ZONES.kingdom;
const inKingdom = (p: ZonePlayer) => p.zone === "kingdom" && p.x - X > B.minX - 10 && p.x - X < B.maxX + 10;
const LAMPS = { wait: new THREE.Color(0.95, 0.42, 0.1), offer: new THREE.Color(1.15, 0.5, 0.1), paid: new THREE.Color(1.5, 0.95, 0.25), back: new THREE.Color(0.32, 0.36, 0.42) };

export function addKeeperApproach(b: ZoneBuild, env: ZoneEnv): ZoneBuild {
  const run = new TollRun(), ground = b.groundAt;
  const base = Math.min(...[[0, 0], [1.4, 0.5], [-1.4, 0.5], [0, -1.3]].map(([x, z]) => { const p = place(x, z); return ground(X + p.x, p.z); }));
  const { mesh, u, dress } = drawToll(base, ground);
  const time = { value: 0 }, rings = [new Decal(time), new Decal(time)];
  b.root.add(mesh, ...rings.map((r) => r.mesh));
  let ready = false;
  void Promise.all([loadModel(BALANCE), loadModel(KEEPER)]).then(([kit, man]) => {
    const geo = (from: THREE.Object3D, n: string) => {
      const o = from.getObjectByName(n) as THREE.Mesh | undefined;
      if (!o?.geometry) throw new Error(`keeper approach: missing piece ${n}`);
      return o.geometry;
    };
    ready = dress((n) => geo(kit.scene, n), geo(man.scene, "keeper"));
  }, (err) => console.warn("keeper approach: the balance failed to load", err));

  // solid: the counter and his dais, the post, the board's legs, the gate
  const c = place(0, -0.3);
  env.col.box(X + c.x, c.z, 2.8, 1.9, TOLL.yaw);
  for (const s of [-0.62, 0.62]) { const p = place(s, 0, PRICE); env.col.circle(X + p.x, p.z, 0.14); }
  env.col.box(X + GATE.x, GATE.z, 5, 0.9, GATE.yaw);
  // his lanterns carry over the wheat at night
  for (const s of [-1, 1]) { const p = place(s * 1.42, -0.45); b.glows.push({ x: X + p.x, y: base + 3.5, z: p.z, size: 1.5, color: 0xffa648 }); }

  // you stand on a pan, and go down with it
  const panY = (i: number) => base + HANG.pan + 0.13 + (i ? -1 : 1) * run.tilt * HANG.dip;
  b.groundAt = (x, z) => {
    const i = ready ? panAt({ x: x - X, z }) : -1;
    return i < 0 ? ground(x, z) : Math.max(ground(x, z), panY(i));
  };

  let last = -9, asked = false, told = -99, rung = Infinity, strokes = 0, looked = 0;
  const update = (dt: number, t: number) => {
    if (t - last > 1 || t < last) {
      run.leave();
      asked = false;
    }
    last = t;
    time.value = u.uT.value = t;
    const me = env.players()[0], here = !!me && !me.dead && me.zone === "kingdom";
    const mine: Spot | null = here ? { x: me.x - X, z: me.z } : null, away = mine ? from(mine) : 99;
    mesh.visible = ready && away < 110;
    if (!ready) return;
    const spots = env.players().filter((p) => !p.dead && inKingdom(p)).map((p) => ({ x: p.x - X, z: p.z }));
    const wasPaid = run.st === "paid", given = run.given;
    const events = run.step(dt, spots);
    rung += dt;
    const ring = (vol: number, note: number, n = 1) => {
      if (away < 40) env.audio.bell(vol * Math.min(1, 14 / Math.max(6, away)), note);
      rung = 0;
      strokes = n - 1;
    };
    if (strokes && rung > 0.55) ring(0.3, 294, strokes);
    for (const e of events) {
      if (e === "hail") {
        ring(0.3, 220);
        if (away < REACH.heard + 2 && !wasPaid && t - told > 60) env.say("A bell tolls ahead. Somebody keeps a toll on this road.");
      } else if (e === "stamp0" || e === "stamp1") {
        if (away < 16) {
          env.audio.thud();
          env.shake(0.12);
        }
        const yours = !!mine && panAt(mine) === (e === "stamp1" ? 1 : 0);
        if (away < 16 && run.given < 2) env.say(yours ? "One stamp. Now the other pan." : "Your friend gave one stamp. One more, other pan.");
      } else if (e === "paid") {
        ring(0.3, 294, 2);
        if (away < 16) env.say("Paid. Gold runs along the ruts to the bricked gate.");
      }
    }
    // the price is told to each as they come up to it, and each is let go by themselves
    if (mine && run.st !== "paid" && !asked && away < REACH.price) {
      asked = true;
      told = t;
      env.say(run.given ? "Your friend gave one stamp. One more, other pan." : "Toll: two stamps. Stand on each pan, or turn back.");
    } else if (asked && away > REACH.leave) {
      asked = false;
      if (!wasPaid) {
        ring(0.2, 165);
        env.say(given ? "You turn back. He wipes the stamp. Nothing owed: the road is open." : "You turn back. Nothing owed: the road is open.");
      }
    }

    // the man: he follows whoever is nearest, bends to his book, and bows once he is paid
    const near = spots.reduce<Spot | null>((a, p) => (from(p) < (a ? from(a) : 14) ? p : a), null);
    let goal = 0;
    if (near) goal = THREE.MathUtils.clamp(Math.atan2(Math.sin(Math.atan2(near.x - TOLL.x, near.z - TOLL.z) - TOLL.yaw), Math.cos(Math.atan2(near.x - TOLL.x, near.z - TOLL.z) - TOLL.yaw)), -0.85, 0.85);
    looked += (goal - looked) * Math.min(1, dt * 3);
    u.uTurn.value = looked;
    const paid = run.st === "paid";
    u.uBow.value = paid && run.since < 2.4 ? 0.6 * Math.sin(Math.min(1, run.since / 2.4) * Math.PI) : near ? 0.03 : 0.16 + 0.02 * Math.sin(t * 0.8);
    u.uTilt.value = run.tilt;
    u.uSwing.value = rung < 5 ? Math.sin(rung * 6.5) * 0.55 * Math.exp(-rung * 0.9) : 0;
    for (const i of [0, 1] as const) {
      const k = run.stamp[i] >= 1 ? 1 : 0, s = u.uSeal.value;
      const was = i ? s.y : s.x, now = was + (k - was) * Math.min(1, dt * (k ? 16 : 5));
      if (i) s.y = now; else s.x = now;
    }
    u.uGold.value = paid ? Math.min(1.2, run.since * 0.6) : -1;
    const glow = paid ? LAMPS.paid : run.back < 3 ? LAMPS.back : run.st === "offer" ? LAMPS.offer : LAMPS.wait;
    u.uLamp.value.lerp(glow, Math.min(1, dt * 4));

    // where to stand, and how nearly it is struck
    rings.forEach((r, i) => {
      const p = PANS[i], y = panY(i) - 0.06;
      if (run.st === "offer" && run.stamp[i] < 1 && away < 12) r.show(0, X + p.x, y, p.z, 0, HANG.r, Math.max(0.06, run.stamp[i]), { color: SAFE });
      else if (paid && run.since < 1.4 && away < 16) r.show(0, X + p.x, y, p.z, 0, HANG.r * (0.9 + run.since * 0.6), 0, { color: GOLD, alpha: 1 - run.since / 1.4 });
      else r.hide();
    });
  };

  const front = place(0, 1.1);
  b.interacts = [...(b.interacts ?? []), {
    x: X + front.x, z: front.z, r: 2.4,
    label: () => (!ready ? null : run.st === "paid" ? "Ask about his book" : "Ask the price"),
    act: () => env.say(run.st === "paid" ? "“Two families paid me. I wrote down one cart.” He does not look up." : "“One crossing, two stamps. One from each pan. Keep your crowns.”"),
  }, {
    x: X + PRICE.x, z: PRICE.z, r: 2.2,
    label: () => (ready ? "Read the toll board" : null),
    act: () => env.say("A cart is two red stamps. Under that, a crown, struck through."),
  }, {
    x: X + GATE.x, z: GATE.z - 1.2, r: 2.6,
    label: () => (ready ? "Look at the bricked gate" : null),
    act: () => env.say(run.st === "paid" ? "Two carts' ruts go under the bricks. Behind them, something heavy shifts its feet." : "The old customs yard, bricked up. The wheel ruts go straight under."),
  }];
  const before = b.update;
  b.update = (dt, t) => {
    before?.(dt, t);
    update(dt, t);
  };
  return b;
}

/** The kingdom, with the wheat kept off the Keeper's ground as it is sown, so nothing else in the fields changes. */
export function buildKingdomApproach(env: ZoneEnv): ZoneBuild {
  if (BOSSES.keeper_tolls) return buildKingdom(env);
  const sow = Scatter.prototype.add, plant = ChunkBatch.prototype.add;
  Scatter.prototype.add = function (...a) {
    if (!kept(a[0] - X, a[2])) sow.apply(this, a);
  };
  ChunkBatch.prototype.add = function (...a) {
    if (!kept(a[3] - X, a[5])) plant.apply(this, a);
  };
  try {
    return addKeeperApproach(buildKingdom(env), env);
  } finally {
    Scatter.prototype.add = sow;
    ChunkBatch.prototype.add = plant;
  }
}
