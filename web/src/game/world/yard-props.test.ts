// The smithy yard's loose crates and barrels: what stops a walker, the village's meshes, and two players agreeing.
//   node --experimental-strip-types --test src/game/world/yard-props.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as THREE from "three";
import { skipsAhead } from "../play/npc-movement.ts";
import { Colliders } from "./collide.ts";
import { axes } from "../systems/tumble.ts";
import { LOFT, YARD_PROPS, YardProps, type YardEv } from "./yard-props.ts";

const h = (x: number) => 0.02 * x;
class Client {
  col = new Colliders();
  yard = new YardProps({ col: this.col, h });
  at = { x: 0, y: 0, z: 0 };
  go: [number, number] = [0, 0];
  id: string;
  inbox: { due: number; ev: YardEv; from: string }[] = [];
  constructor(id: string, x: number, z: number) { this.id = id; this.at = { x, y: h(x), z }; }
  walk(dt: number) {
    const p = this.col.resolve(this.at.x + this.go[0] * dt, this.at.z + this.go[1] * dt, 0.42);
    this.at = { x: p.x, y: h(p.x), z: p.z };
  }
}
/** Two or more clients joined by a link that takes `lag` seconds and loses some of what is sent. */
class Link {
  now = 0; sent = 0; n = 0;
  all: Client[]; lag: number; loss: number;
  constructor(all: Client[], lag = 0.15, loss = 0) { this.all = all; this.lag = lag; this.loss = loss; }
  run(secs: number, each?: () => void) {
    for (const end = this.now + secs; this.now < end; this.now += 1 / 60) {
      for (const c of this.all) {
        c.walk(1 / 60);
        for (const m of c.inbox.filter((m) => m.due <= this.now)) c.yard.receive(m.ev, c.id);
        c.inbox = c.inbox.filter((m) => m.due > this.now);
        c.yard.update(1 / 60, c.id, { ...c.at, vx: c.go[0], vz: c.go[1] }, this.all.filter((o) => o !== c).map((o) => ({ id: o.id, ...o.at })), (ev) => {
          this.sent++;
          for (const o of this.all) if (o !== c && (this.loss === 0 || Math.abs(Math.sin(++this.n * 12.9898) * 43758.5) % 1 > this.loss)) o.inbox.push({ due: this.now + this.lag, ev: JSON.parse(JSON.stringify(ev)), from: c.id });
        });
      }
      each?.();
    }
  }
}
const places = (c: Client) => c.yard.tumble.bodies.map((b) => [...b.p]);
const apart = (a: Client, b: Client) => Math.max(...places(a).map((p, i) => Math.hypot(...p.map((v, j) => v - places(b)[i][j]))));
const moved = (c: Client) => Math.max(...places(c).map((p, i) => Math.hypot(...p.map((v, j) => v - places(new Client("fresh", 0, 0))[i][j]))));

test("yard: alone, a walker shifts the crates; untouched they never move", () => {
  const a = new Client("a", 14, -1), l = new Link([a]);
  l.run(2);
  assert.equal(moved(a), 0);
  a.go = [0, 3.4];
  l.run(2.5);
  assert.ok(moved(a) > 0.4, `moved ${moved(a)}`);
  a.go = [0, -3.4];
  l.run(4);
  assert.equal(a.yard.tumble.awake, false);
});

test("yard: two players see the same yard after one pushes, over a slow link that loses a fifth of it", () => {
  const a = new Client("a", 14, -1), b = new Client("b", 11, -2), l = new Link([a, b], 0.25, 0.2);
  a.go = [0, 3.4];
  l.run(2.5);
  a.go = [0, -3.4];
  l.run(12);
  assert.ok(moved(a) > 0.4 && moved(b) > 0.4);
  assert.ok(apart(a, b) < 0.003, `apart ${apart(a, b)}`);
});

test("yard: both pushing at once, from two sides and starting on the same frame, still ends the same for both", () => {
  const a = new Client("a", 14, -1), b = new Client("b", 9.7, 0.4), l = new Link([a, b], 0.2);
  a.go = [0, 3.4]; b.go = [0.4, 3.4];
  l.run(3);
  a.go = [0, -3.4]; b.go = [0, -3.4];
  l.run(12);
  assert.ok(apart(a, b) < 0.003, `apart ${apart(a, b)}`);
  assert.deepEqual(a.yard.claims.map((c) => c.keeper), b.yard.claims.map((c) => c.keeper));
});

test("yard: turn about, and someone who comes late or comes back is told how it stands", () => {
  const a = new Client("a", 14, -1), b = new Client("b", 11.5, 0), l = new Link([a, b], 0.15);
  a.go = [0, 3.4]; l.run(2); a.go = [0, -3.4]; l.run(5);
  b.go = [0, 3.4]; l.run(2); b.go = [0, -3.4]; l.run(5);
  assert.ok(a.yard.claims.some((c) => c.keeper === "b"));
  const c = new Client("c", 5, -6);
  l.all.push(c);
  l.run(6);
  assert.ok(apart(a, b) < 0.003 && apart(a, c) < 0.003, `${apart(a, b)} ${apart(a, c)}`);
  l.all.splice(1, 1); // the keeper leaves; another comes, and still hears
  const d = new Client("d", 5, -6);
  l.all.push(d);
  l.run(14);
  assert.ok(apart(a, d) < 0.003, `after the keeper left ${apart(a, d)}`);
  const again = new Client("b", 5, -6);
  l.all.push(again);
  l.run(14);
  assert.ok(apart(a, again) < 0.003, `come back ${apart(a, again)}`);
});

test("yard: if the one pushing drops out mid-push, the others let it settle and agree", () => {
  const a = new Client("a", 14, -1), b = new Client("b", 5, -6), c = new Client("c", 6, -6), l = new Link([a, b, c], 0.15);
  a.go = [0, 3.4]; l.run(1.6);
  l.all.shift();
  l.run(14);
  assert.ok(!b.yard.tumble.awake && !c.yard.tumble.awake && apart(b, c) < 0.003, `apart ${apart(b, c)}`);
});

test("yard: idle it says next to nothing, and rubbish from the wire is dropped", () => {
  const a = new Client("a", 14, -1), b = new Client("b", 5, -6), l = new Link([a, b]);
  l.run(10);
  assert.equal(l.sent, 0);
  a.go = [0, 3.4]; l.run(2); a.go = [0, -3.4]; l.run(8);
  const n = l.sent, was = JSON.stringify(places(b));
  l.run(20);
  assert.ok(l.sent - n <= 6, `${l.sent - n} in 20 s`);
  const row = [0, 99, "z", 0, 0, 325, 0, 0, 0, 0, 10000], swap = (k: number, v: unknown) => ({ k: "yd", b: [row.map((o, n) => (n === k ? v : o))] });
  for (const bad of [{}, { k: "yd", b: 4 }, { k: "yd", b: [row.slice(1)] }, swap(0, 9), swap(0, "0"), swap(1, 0.5), swap(1, 2 ** 40), swap(2, 5), swap(4, 9000), swap(5, 4900), swap(5, -4900), swap(5, NaN), swap(10, 0), swap(10, null)]) b.yard.receive(bad, "b");
  l.run(1);
  assert.equal(JSON.stringify(places(b)), was);
});

test("yard: nothing leaves the yard or enters the smithy, however long it is pushed", () => {
  for (let k = 0; k < 10; k++) {
    const a = new Client("a", 12 + Math.cos(k) * 5, 1 + Math.sin(k) * 5 - 2), l = new Link([a]);
    for (let i = 0; i < 8; i++) {
      const b = a.yard.tumble.bodies[(k + i) % 6].p;
      l.run(1.5, () => { const x = b[0] - a.at.x, z = b[2] - a.at.z, d = Math.hypot(x, z) || 1; a.go = [(x / d) * 3.4, (z / d) * 3.4]; });
    }
    // the seventh waits up on the loft, out of reach from the ground
    assert.deepEqual(places(a)[6], places(new Client("fresh", 0, 0))[6]);
    for (const p of places(a).slice(0, 6)) {
      assert.ok(Math.hypot(p[0] - YARD_PROPS.x, p[2] - YARD_PROPS.z) < YARD_PROPS.r + 0.1 && p[1] - h(p[0]) > 0.25 && p[1] < 2.6, `run ${k} at ${p}`);
      assert.ok(!(p[0] > LOFT.x0 && p[0] < LOFT.x1 && p[2] > LOFT.z0 && p[2] < LOFT.z1), `run ${k} inside the loft at ${p}`);
      assert.ok(!(p[0] > 8.2 && p[0] < 12.8 && p[2] > 4.2), `run ${k} in the smithy at ${p}`);
    }
  }
});

test("yard: it moves its own corners of the merged meshes and nobody else's", () => {
  const list = new Map<string, THREE.BufferGeometry[]>(), other = new THREE.BoxGeometry(1, 1, 1);
  const batch = { add: (k: string, _m: unknown, g: THREE.BufferGeometry) => void list.set(k, [...(list.get(k) ?? [other.clone()]), g]) };
  const yard = new YardProps({ col: new Colliders(), h, batch, M: {} } as unknown as ConstructorParameters<typeof YardProps>[0]);
  const meshes = [...list].map(([name, geos]) => {
    const g = new THREE.BufferGeometry();
    for (const k of ["position", "normal"]) g.setAttribute(k, new THREE.Float32BufferAttribute([...geos, other].flatMap((o) => [...o.getAttribute(k).array]), 3));
    const m = new THREE.Mesh(g); m.name = name; return m;
  });
  const was = meshes.map((m) => Float32Array.from(m.geometry.getAttribute("position").array));
  yard.bind(meshes);
  const tris = [...list.values()].flat().filter((g) => g !== other).reduce((n, g) => n + (g.index?.count ?? g.getAttribute("position").count) / 3, 0) - 12 * list.size;
  assert.ok(tris <= 480, `${tris} triangles`);
  const at = { x: 14, y: h(14), z: 1.9 };
  for (let i = 0; i < 90; i++) { at.z = Math.min(at.z + 0.01, yard.tumble.bodies[0].p[2] - 0.67); yard.update(1 / 60, "a", at); }
  meshes.forEach((m, i) => {
    const now = m.geometry.getAttribute("position").array, n = now.length;
    assert.ok(now.slice(0, 72).every((v, k) => v === was[i][k]) && now.slice(n - 72).every((v, k) => v === was[i][n - 72 + k]), m.name);
    if (m.name === "planks") assert.ok(now.some((v, k) => v !== was[i][k]));
  });
});

test("yard: two players can each push their own at once, as freely as alone", () => {
  const shove = (both: boolean) => {
    const a = new Client("a", 14, 0.4), b = new Client("b", 9.7, -0.2), l = new Link(both ? [a, b] : [b], 0.15);
    a.go = [0, 3.4]; b.go = [0, 3.4];
    const from = b.at.z;
    l.run(1.4);
    const went = b.at.z - from;
    a.go = b.go = [0, -3.4];
    l.run(12);
    if (both) assert.ok(apart(a, b) < 0.003, `apart ${apart(a, b)}`);
    return went;
  };
  const alone = shove(false), together = shove(true);
  assert.ok(together > alone * 0.9, `${together} m against ${alone} m alone`);
});

test("yard: another world starts tidy, and does not take on the mess from the last one", () => {
  const a = new Client("solo", 14, -1), l = new Link([a]);
  a.yard.enter("mine");
  a.go = [0, 3.4]; l.run(2.5);
  a.yard.enter("mine");
  assert.ok(moved(a) > 0.4);
  a.yard.enter("theirs");
  assert.ok(moved(a) < 1e-9 && !a.yard.tumble.awake);
  a.id = "a2"; a.at = { x: 5, y: h(5), z: -6 }; a.go = [0, 0];
  const b = new Client("b", 6, -6), l2 = new Link([a, b]);
  l2.run(15);
  assert.ok(moved(b) < 1e-9 && l2.sent === 0);
});

test("yard: no turn a message can carry stops the next push from being heard", () => {
  for (const turn of [2 ** 31 - 1, -(2 ** 31), 1e9]) {
    const a = new Client("a", 14, -1), b = new Client("b", 5, -6), l = new Link([a, b]);
    for (const c of [a, b]) c.yard.receive({ k: "yd", b: [[0, turn, "!", 0, 1400, 320, 1400, 0, 0, 0, 10000]] }, c.id);
    a.go = [0, 3.4]; l.run(2.5); a.go = [0, -3.4]; l.run(12);
    assert.ok(apart(a, b) < 0.003 && moved(b) > 0.4, `turn ${turn}: apart ${apart(a, b)}`);
  }
});

test("yard: someone standing against a wedged crate does not keep it awake", () => {
  const a = new Client("a", 12.7, 1.4), l = new Link([a]);
  a.go = [0, 3.4];
  l.run(4); // up against the smithy's step
  let awake = 0;
  a.go = [0, 0];
  l.run(3);
  l.run(4, () => (awake += a.yard.tumble.awake ? 1 : 0));
  assert.equal(awake, 0);
  const was = places(a)[3][0];
  a.at = { x: was - 1.1, y: 0, z: places(a)[3][2] }; a.at.y = h(a.at.x); a.go = [3.4, 0];
  l.run(1.5);
  assert.ok(places(a)[3][0] > was + 0.2, "and it still shifts when next shoved");
});

test("yard: tidy, it keeps out of the way of the villagers' rounds", () => {
  const src = readFileSync(new URL("../play/npcs.ts", import.meta.url), "utf8") + readFileSync(new URL("../play/village-life.ts", import.meta.url), "utf8");
  let rounds = 0;
  for (const [, list] of src.matchAll(/stops: \[(.*?)\]/g)) {
    const at = [...list.matchAll(/x: (-?[\d.]+), z: (-?[\d.]+)/g)].map((m) => [+m[1], +m[2]]);
    rounds++;
    at.forEach(([x, z], i) => {
      const [X, Z] = at[(i + 1) % at.length], l = (X - x) ** 2 + (Z - z) ** 2 || 1;
      for (const p of places(new Client("a", 0, 0))) {
        const t = Math.max(0, Math.min(1, ((p[0] - x) * (X - x) + (p[2] - z) * (Z - z)) / l));
        assert.ok(Math.hypot(x + (X - x) * t - p[0], z + (Z - z) * t - p[2]) > 0.8, `${p} is on the way from ${x}, ${z} to ${X}, ${Z}`);
      }
    });
  }
  assert.ok(rounds > 5, `${rounds} rounds read`);
});

/** How far each has yet to fall, in degrees: what stirring it now would turn it. */
const tilt = (c: Client) => {
  const up = () => c.yard.tumble.bodies.map((b) => axes(b.q).map((a) => a[1])), was = up();
  c.yard.tumble.held.fill(false);
  c.yard.tumble.wake();
  for (let i = 0; i < 240; i++) c.yard.tumble.update(1 / 60, []);
  return Math.max(...up().map((a, i) => (Math.acos(Math.min(1, a.reduce((n, v, k) => n + v * was[i][k], 0) + (1 - Math.hypot(...a) * Math.hypot(...was[i])))) * 180) / Math.PI));
};
test("yard: what leans on somebody drops back when they walk off", () => {
  let held = 0;
  for (let k = 0; k < 30; k++) {
    const i = k % 6, a = new Client("a", 0, 0), l = new Link([a]), b = a.yard.tumble.bodies[i].p, way = k * 0.7;
    a.at = { x: b[0] - Math.cos(way) * 1.3, y: 0, z: b[2] - Math.sin(way) * 1.3 };
    a.at.y = h(a.at.x);
    a.go = [Math.cos(way) * 3.4, Math.sin(way) * 3.4];
    l.run(0.4 + (k % 5) * 0.2);
    a.go = [0, 0];
    l.run(2);
    const leaning = a.yard.tumble.bodies.map((o) => Math.max(...axes(o.q).map((x) => Math.abs(x[1])))).some((u) => u < 0.99 && u > 0.2);
    if (leaning) held++;
    a.at = { x: 0, y: 0, z: -20 };
    l.run(6);
    assert.equal(a.yard.tumble.awake, false);
    assert.ok(tilt(a) < 4, `run ${k}: ${tilt(a)} degrees still to fall`);
  }
  assert.ok(held > 0, "none leant on anybody");
});

test("yard: a crate somebody else only nudged is as easy to push as any", () => {
  const push = (nudge: boolean) => {
    const a = new Client("a", 12.7, nudge ? 4.1 : -6), b = new Client("b", 12.7, 5.2), l = new Link([a, b], 0.15);
    if (nudge) a.go = [0, -3.4];
    l.run(0.35);
    a.go = [3.4, 0]; b.go = [0, -3.4];
    l.run(2.2);
    b.go = [0, 3.4];
    l.run(10);
    assert.ok(apart(a, b) < 0.003, `apart ${apart(a, b)}`);
    return places(new Client("c", 0, 0))[3][2] - places(b)[3][2];
  };
  const alone = push(false), after = push(true);
  assert.ok(alone > 0.5 && after > alone * 0.8, `${after} m against ${alone} m`);
});

test("yard: the guard goes on with his round when crates are left on his stop, whoever is about", () => {
  const stops = [[25, -1.5], [8.5, 1.2]];
  for (const watcher of [{ x: 12, z: -4 }, { x: -30, z: 0 }]) {
    const a = new Client("a", 0, -20), l = new Link([a]);
    a.yard.tumble.bodies.forEach((b, i) => { b.p = [8.2 + (i % 3) * 0.75, h(8.5) + 0.45 + (i > 2 ? 0.8 : 0), 1.2 + (i > 2 ? 0.2 : 0)]; });
    a.yard.claims.forEach((c) => Object.assign(c, { turn: 1, keeper: "a", moving: true, heard: 0 }));
    a.yard.tumble.held.fill(false);
    a.yard.tumble.wake();
    l.run(6);
    // his walk, as Npc.update has it
    let x = 25, z = -1.5, i = 1, stuck = 0, last = 0, rounds = 0, blocked = 0;
    for (let f = 0; f < 30 * 120; f++) {
      const [tx, tz] = stops[i], d = Math.hypot(tx - x, tz - z), dt = 1 / 30;
      const next = () => { i = 1 - i; if (i === 1) rounds++; };
      if (d <= 0.35) { next(); continue; }
      stuck = d > last - 0.2 * dt ? stuck + dt : Math.max(0, stuck - dt);
      last = d;
      if (stuck > 2.5) {
        stuck = 0;
        blocked++;
        if (skipsAhead(d, Math.hypot(watcher.x - x, watcher.z - z))) { x = tx; z = tz; } else next();
      }
      const p = a.col.resolve(x + ((tx - x) / d) * 1.35 * dt, z + ((tz - z) / d) * 1.35 * dt, 0.38);
      x = p.x; z = p.z;
    }
    assert.ok(blocked > 0, "nothing in his way");
    assert.ok(rounds >= 3, `${rounds} rounds in two minutes`);
  }
});

/** Two crates in line in the open, the rest out of the way, `a` at the near end of them. */
const inLine = (yaw: number, others: Client[] = []) => {
  const a = new Client("a", 10.2, -2);
  for (const c of [a, ...others]) {
    const at = [[11.3, -2], [12.3, -2], [16.5, 0], [16.5, 2.5]];
    at.forEach(([x, z], i) => Object.assign(c.yard.tumble.bodies[i], { p: [x, h(x) + 0.325, z], q: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] }));
    c.yard.claims.slice(0, 4).forEach((q) => Object.assign(q, { turn: 1, keeper: "a" }));
    c.yard.update(0, c.id, null);
  }
  a.yard.claims.slice(0, 4).forEach((q) => (q.moving = true)); // so that it lays its blocks where they now are
  return a;
};
const height = (c: Client, i: number) => { const p = c.yard.tumble.bodies[i].p; return p[1] - h(p[0]); };
const level = (c: Client, i: number) => Math.max(...axes(c.yard.tumble.bodies[i].q).map((x) => Math.abs(x[1])));

test("yard: a crate kept shoved against another goes up on it, stays, and comes down when shoved again, for both players", () => {
  for (const [yaw, lag, loss] of [[0, 0.1, 0], [0.25, 0.2, 0.2], [0.785, 0.15, 0.1]]) {
    const b = new Client("b", 12, 0.6), a = inLine(yaw, [b]), l = new Link([a, b], lag, loss), what = `yaw ${yaw}`;
    let quick = 0, was = height(b, 0);
    a.go = [3.4, 0];
    l.run(5, () => { quick = Math.max(quick, Math.abs(height(b, 0) - was)); was = height(b, 0); });
    // the stick is still held, and it stands
    for (const c of [a, b]) assert.ok(Math.abs(height(c, 0) - 0.975) < 0.03 && level(c, 0) > 0.99, `${what}: ${c.id} has it at ${height(c, 0)}, ${level(c, 0)}`);
    assert.ok(quick < 0.12, `${what}: jumps ${quick} for the other player`);
    // let go, stand a moment, then back away: that must not bring it down either
    a.go = [0, 0];
    l.run(1);
    const stood = places(a)[0];
    a.go = [-3.4, 0];
    l.run(0.4);
    a.go = [0, 0];
    l.run(12);
    assert.ok(Math.hypot(places(a)[0][0] - stood[0], places(a)[0][2] - stood[2]) < 0.01, `${what}: backing away shifts it`);
    assert.ok(Math.abs(height(b, 0) - 0.975) < 0.03 && !a.yard.tumble.awake && apart(a, b) < 0.003, `${what}: apart ${apart(a, b)}`);
    const [x, , z] = places(a)[1], d = Math.hypot(x - a.at.x, z - a.at.z);
    a.go = [((x - a.at.x) / d) * 3.4, ((z - a.at.z) / d) * 3.4];
    l.run(3.5);
    a.go = [-3.4, 0];
    l.run(12);
    for (const c of [a, b]) assert.ok(height(c, 0) < 0.4 && height(c, 1) < 0.4, `${what}: ${c.id} still has it at ${height(c, 0)}`);
    assert.ok(apart(a, b) < 0.003 && !a.yard.tumble.awake && !b.yard.tumble.awake, `${what}: apart ${apart(a, b)} at the end`);
  }
});

test("yard: walked away from half way up, or its keeper gone, a crate drops and settles", () => {
  for (const gone of [false, true]) {
    const b = new Client("b", 12, 0.6), a = inLine(0, [b]), l = new Link([a, b], 0.1);
    a.go = [3.4, 0];
    for (let k = 0; k < 300 && height(a, 0) < 0.6; k++) l.run(1 / 60);
    assert.ok(height(a, 0) >= 0.6, "never went up");
    if (gone) l.all = [b]; else a.at = { x: 0, y: 0, z: -20 };
    l.run(16);
    const c = gone ? b : a;
    assert.equal(c.yard.tumble.awake, false);
    assert.ok(height(c, 0) < 0.4 || Math.abs(height(c, 0) - 0.975) < 0.03, `left at ${height(c, 0)}`);
    assert.ok(tilt(c) < 4, "left hanging");
  }
});

test("yard: a shove that is not at another crate, or at one with something on it, lifts nothing", () => {
  const a = inLine(0), l = new Link([a]);
  a.yard.tumble.bodies[1].p[2] = 1;
  a.go = [3.4, 0];
  l.run(3, () => assert.ok(height(a, 0) < 0.45));
  const c = new Client("c", 12.6, 2.6), m = new Link([c]);
  c.go = [3.4, 0];
  m.run(3, () => assert.ok(height(c, 0) < 0.6 && height(c, 1) < 0.6));
});

test("yard: whoever put a crate up can back away at once, or after standing a while, without bringing it down", () => {
  for (const wait of [0, 6, 90]) for (const rest of [0, 10, 30]) {
    const a = inLine(0), l = new Link([a]);
    // easing in and out of a walk, as the game does
    const walk = (want: number, frames: number, until = () => false) => {
      for (let k = 0; k < frames && !until(); k++) { a.go = [a.go[0] + (want - a.go[0]) * (1 - Math.exp(-(want ? 10 : 14) / 60)), 0]; l.run(1 / 60.01); }
    };
    walk(3.4, 400, () => height(a, 0) > 0.95 && level(a, 0) > 0.999 && height(a, 0) < 0.99);
    walk(3.4, wait);
    walk(0, rest);
    walk(-3.4, 24);
    walk(0, 200);
    assert.ok(Math.abs(height(a, 0) - 0.975) < 0.03 && !a.yard.tumble.awake, `held on ${wait}, stood ${rest}: at ${height(a, 0)}`);
  }
});

/** `inLine` with a barrel in place of the near crate: standing, on its side across the way, or end on. */
const barrelInLine = (how: number, others: Client[] = []) => {
  const a = inLine(0.2, others), r = Math.SQRT1_2;
  for (const c of [a, ...others]) {
    const [x, , z] = c.yard.tumble.bodies[0].p;
    Object.assign(c.yard.tumble.bodies[0], { p: [16.4, h(16.4) + 0.325, -2] });
    Object.assign(c.yard.tumble.bodies[4], { p: [x, h(x) + (how ? 0.36 : 0.45), z], q: how === 0 ? [0, 0, 0, 1] : how === 1 ? [r, 0, 0, r] : [0, 0, r, r] });
    Object.assign(c.yard.claims[4], { turn: 1, keeper: "a" });
  }
  a.yard.claims[4].moving = true;
  return a;
};

test("yard: a barrel shoved at a crate is stood on it, stays, and is knocked off and settles, for both players", () => {
  for (const how of [0, 1, 2]) for (const [lag, loss] of [[0.1, 0], [0.2, 0.2]]) {
    const b = new Client("b", 12, 0.6), a = barrelInLine(how, [b]), l = new Link([a, b], lag, loss), what = `barrel ${how}, lag ${lag}`;
    a.go = [3.4, 0];
    for (let k = 0; k < 300 && height(a, 4) < 1; k++) l.run(1 / 60.01);
    l.run(1.5);
    a.go = [0, 0];
    l.run(0.5);
    a.go = [-3.4, 0];
    l.run(0.4);
    a.go = [0, 0];
    l.run(12);
    for (const c of [a, b]) assert.ok(Math.abs(height(c, 4) - 1.1) < 0.03 && level(c, 4) > 0.99 && !c.yard.tumble.awake, `${what}: ${c.id} has it at ${height(c, 4)}, ${level(c, 4)}`);
    assert.ok(apart(a, b) < 0.003, `${what}: apart ${apart(a, b)}`);
    // the other one knocks it off
    const [x, , z] = places(b)[4], d = Math.hypot(x - b.at.x, z - b.at.z);
    b.go = [((x - b.at.x) / d) * 3.4, ((z - b.at.z) / d) * 3.4];
    for (let k = 0; k < 300 && height(b, 4) > 0.9; k++) l.run(1 / 60.01);
    b.go = [0, 3.4];
    l.run(0.4);
    b.go = [0, 0];
    l.run(16);
    for (const c of [a, b]) assert.ok(height(c, 4) < 0.6 && !c.yard.tumble.awake, `${what}: ${c.id} still has it at ${height(c, 4)}`);
    assert.ok(apart(a, b) < 0.003, `${what}: apart ${apart(a, b)} at the end`);
  }
});

test("yard: shoved up to 25 degrees and a hand's breadth off, it still goes up", () => {
  for (const barrel of [false, true]) for (const turn of [-0.43, 0, 0.43]) for (const off of [-0.12, 0.12]) {
    const a = barrel ? barrelInLine(1) : inLine(0.2), l = new Link([a]), i = barrel ? 4 : 0, [x, , z] = places(a)[i], c = a.yard.tumble.bodies[1];
    c.p = [x + Math.cos(turn) * 0.95, 0, z + Math.sin(turn) * 0.95];
    c.p[1] = h(c.p[0]) + 0.325;
    a.at.z = z + off;
    a.go = [3.4 * Math.cos(turn / 2), 3.4 * Math.sin(turn / 2)];
    for (let k = 0; k < 240 && height(a, i) < 0.9; k++) l.run(1 / 60.01);
    assert.ok(height(a, i) >= 0.9, `${barrel ? "barrel" : "crate"}, ${turn} round, ${off} off: at ${height(a, i)}`);
  }
});

test("yard: knocking one off and walking on does not put it straight back up", () => {
  const a = new Client("a", 14.14, 1), l = new Link([a]);
  let low = false;
  a.go = [0, 3.4];
  l.run(6, () => { if (height(a, 2) < 0.6) low = true; assert.ok(!low || Math.max(height(a, 0), height(a, 1), height(a, 2)) < 0.75, "back up again"); });
  assert.ok(low, "never came down");
});

/** Somebody who climbs, as the game moves them: the same object all along, a dodge of 0.46 s, and stopped by what is lower than they are not. */
class Climber {
  col = new Colliders();
  yard = new YardProps({ col: this.col, h });
  me = { x: 0, y: 0, z: 0, vx: 0, vz: 0, action: "none", dodgeX: 0, dodgeZ: 0, hitDone: true };
  want: [number, number] = [0, 0];
  left = 0;
  inbox: { due: number; ev: YardEv }[] = [];
  id: string;
  constructor(id: string, x: number, z: number) { this.id = id; Object.assign(this.me, { x, y: h(x), z }); }
  dodge(x: number, z: number) { const d = Math.hypot(x, z); Object.assign(this.me, { action: "dodge", dodgeX: x / d, dodgeZ: z / d }); this.left = 0.46; }
  walk(dt: number) {
    const m = this.me;
    m.vx += (this.want[0] - m.vx) * (1 - Math.exp(-dt * 10));
    m.vz += (this.want[1] - m.vz) * (1 - Math.exp(-dt * 10));
    if (m.action === "dodge") {
      m.x += m.dodgeX * 6.5 * dt; m.z += m.dodgeZ * 6.5 * dt;
      if ((this.left -= dt) <= 0) m.action = "none";
    } else { m.x += m.vx * dt; m.z += m.vz * dt; }
    const p = this.col.resolve(m.x, m.z, 0.42, m.y);
    m.x = p.x; m.z = p.z;
    m.y = h(m.x);
  }
  get up() { return this.me.y - h(this.me.x); }
}
const play = (all: Climber[], secs: number, each?: () => void, lag = 0.15, fps = 60) => {
  for (let t = 0; t < secs; t += 1 / fps) {
    for (const c of all) {
      c.walk(1 / fps);
      for (const m of c.inbox) if ((m.due -= 1 / fps) <= 0) c.yard.receive(m.ev, c.id);
      c.inbox = c.inbox.filter((m) => m.due > 0);
      c.yard.update(1 / fps, c.id, c.me, all.filter((o) => o !== c).map((o) => ({ id: o.id, x: o.me.x, y: o.me.y, z: o.me.z })), (ev) => { for (const o of all) if (o !== c) o.inbox.push({ due: lag, ev: JSON.parse(JSON.stringify(ev)) }); });
    }
    each?.();
  }
};
/** A barrel on a crate at (x, z), the same for everybody, with the rest of the yard out of the way. */
const stacked = (all: Climber[], x: number, z: number, yaw = 0) => {
  for (const c of all) {
    const b = c.yard.tumble.bodies;
    [0, 1, 2, 5].forEach((i, k) => Object.assign(b[i], { p: [8 + k * 0.9, h(8 + k * 0.9) + 0.325, -3.2], q: [0, 0, 0, 1] }));
    Object.assign(b[3], { p: [x, h(x) + 0.325, z], q: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] });
    Object.assign(b[4], { p: [x, h(x) + 0.65 + 0.45, z], q: [0, 0, 0, 1] });
    for (const i of [3, 4]) Object.assign(c.yard.claims[i], { turn: 1, keeper: all[0].id });
    c.yard.tumble.wake(3); c.yard.tumble.wake(4);
  }
  play(all, 1.5);
};
const stackAt = (c: Climber) => c.yard.tumble.bodies[4].p;

test("climb: a dodge gets up on a barrel on a crate from any side, stands there, and steps off by meaning to", () => {
  for (const fps of [60, 24]) for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2, c = new Climber("a", 12 - Math.cos(a) * 1.6, 0 - Math.sin(a) * 1.6), what = `from ${k * 30} degrees at ${fps}`;
    stacked([c], 12, 0, k * 0.2);
    c.want = [Math.cos(a) * 4.2, Math.sin(a) * 4.2];
    play([c], 0.12, undefined, 0.15, fps);
    c.dodge(Math.cos(a), Math.sin(a));
    play([c], 0.2, undefined, 0.15, fps);
    c.want = [0, 0];
    let last = c.me.y, most = 0;
    play([c], 1.5, () => { most = Math.max(most, Math.abs(c.me.y - last)); last = c.me.y; }, 0.15, fps);
    assert.ok(Math.abs(c.up - 1.55) < 0.03, `${what}: up ${c.up}`);
    assert.ok(most < 9 / fps, `${what}: jumped ${most} in a frame`);
    play([c], 4, () => assert.ok(Math.abs(c.up - 1.55) < 0.03, `${what}: did not stay up`), 0.15, fps);
    assert.ok(!c.yard.tumble.awake && Math.abs(stackAt(c)[1] - h(12) - 1.1) < 0.03, `${what}: the stack was disturbed`);
    c.want = [4.2, 0];
    play([c], 1.6, undefined, 0.15, fps);
    assert.ok(Math.abs(c.up) < 0.01 && c.me.x > 13, `${what}: still up at ${c.up}`);
  }
});

test("climb: a knock on the stick does not walk one off the top", () => {
  const c = new Climber("a", 12, 1.2);
  stacked([c], 12, 0);
  c.dodge(0, -1);
  play([c], 1.5);
  assert.ok(c.up > 1.5);
  for (const [x, z] of [[1, 0], [0, 1], [-1, 0], [0, -1], [0.7, 0.7]]) { c.want = [x * 4.2, z * 4.2]; play([c], 0.3); c.want = [0, 0]; play([c], 0.4); assert.ok(c.up > 1.5, `off at ${x}, ${z}`); }
});

test("climb: the loft is in reach from a barrel on a crate, and from nothing lower", () => {
  const tryFrom = (x: number, z: number, ready: (c: Climber) => void) => {
    const c = new Climber("a", x, z - 1.1);
    stacked([c], x, z);
    ready(c);
    c.dodge(0, 1);
    play([c], 1.4);
    const first = c.up;
    c.dodge(0, 1);
    play([c], 1.6);
    return [first, c.up];
  };
  for (const x of [13.7, 14, 14.4]) for (const gap of [0.36, 0.6, 0.85]) {
    const [first, then] = tryFrom(x, LOFT.z0 - gap, () => {});
    assert.ok(Math.abs(first - 1.55) < 0.05 && Math.abs(then - LOFT.up) < 0.1, `stack at ${x}, ${gap} off: ${first}, ${then}`);
  }
  const z = LOFT.z0 - 0.4;
  const lone = tryFrom(14, z, (c) => { c.yard.tumble.bodies[3].p = [8, h(8) + 0.325, -1]; c.yard.tumble.bodies[4].p = [14, h(14) + 0.45, z]; });
  assert.ok(Math.abs(lone[0] - 0.9) < 0.05 && lone[1] < 1, `from a barrel alone: ${lone}`);
  const two = tryFrom(14, z, (c) => { c.yard.tumble.bodies[4].p = [8, h(8) + 0.45, -1]; c.yard.tumble.bodies[0].p = [14, h(14) + 0.975, z]; });
  assert.ok(Math.abs(two[0] - 1.3) < 0.05 && two[1] < 1.4, `from two crates: ${two}`);
  const c = new Climber("a", 14, LOFT.z0 - 0.6);
  c.dodge(0, 1);
  play([c], 1.5);
  assert.ok(c.up < 0.01, "from the ground");
});

test("climb: whoever is up sees the stack the other sees; shoved from under them it goes, and they come down, over a slow link", () => {
  for (const lag of [0.1, 0.25]) {
    const a = new Climber("a", 12, -1.2), b = new Climber("b", 9.6, 0), all = [a, b];
    stacked(all, 12, 0);
    a.dodge(0, 1);
    play(all, 2, undefined, lag);
    assert.ok(a.up > 1.5 && b.up < 0.01);
    b.want = [3.4, 0];
    let most = 0, last = a.me.y;
    for (let k = 0; k < 40 && stackAt(b)[1] - h(stackAt(b)[0]) > 0.9; k++) play(all, 0.1, () => { most = Math.max(most, last - a.me.y); last = a.me.y; }, lag);
    b.want = [-3, 0];
    play(all, 0.6, () => { most = Math.max(most, last - a.me.y); last = a.me.y; }, lag);
    b.want = [0, 0];
    play(all, 12, () => { most = Math.max(most, last - a.me.y); last = a.me.y; }, lag);
    for (const c of all) assert.ok(stackAt(c)[1] - h(stackAt(c)[0]) < 0.6 && !c.yard.tumble.awake, `${c.id} has it at ${stackAt(c)}`);
    assert.ok(a.up < 1 && most < 0.12, `came down to ${a.up}, at most ${most} a frame`);
    const far = Math.max(...a.yard.tumble.bodies.map((p, i) => Math.hypot(...p.p.map((v, j) => v - b.yard.tumble.bodies[i].p[j]))));
    assert.ok(far < 0.003, `apart ${far}`);
  }
});

test("climb: up on the loft its crate is shoved over the edge, lands in the yard for both, and is one more to build with", () => {
  for (const [from, to] of [[[14.7, 6.45], [0, -3.4]], [[13.6, 5.4], [3.4, 0]]] as [[number, number], [number, number]][]) {
    const a = new Climber("a", 14, LOFT.z0 - 1.6), b = new Climber("b", 11, -2), all = [a, b];
    stacked(all, 14, LOFT.z0 - 0.4);
    a.dodge(0, 1); play(all, 1.5); a.dodge(0, 1); play(all, 1.5);
    assert.ok(a.up > 2.8);
    // round to the far side of it
    const go = (x: number, z: number) => { for (let k = 0; k < 60 && Math.hypot(x - a.me.x, z - a.me.z) > 0.12; k++) { const d = Math.hypot(x - a.me.x, z - a.me.z); a.want = [((x - a.me.x) / d) * 2, ((z - a.me.z) / d) * 2]; play(all, 1 / 20); } a.want = [0, 0]; play(all, 0.3); };
    go(13.6, 4.75); go(13.6, from[1]); go(from[0], from[1]);
    assert.ok(a.up > 2.8, `fell off on the way round, at ${a.me.x}, ${a.me.z}`);
    a.want = to;
    for (let k = 0; k < 40 && a.yard.tumble.bodies[6].p[1] > 2.5; k++) play(all, 0.1);
    a.want = [0, 0];
    play(all, 12);
    for (const c of all) {
      const p = c.yard.tumble.bodies[6].p;
      assert.ok(p[1] - h(p[0]) < 1.4 && p[1] - h(p[0]) > 0.3 && !(p[0] > LOFT.x0 && p[0] < LOFT.x1 && p[2] > LOFT.z0 && p[2] < LOFT.z1) && !c.yard.tumble.awake, `${c.id} has it at ${p}`);
    }
    assert.ok(Math.hypot(...a.yard.tumble.bodies[6].p.map((v, j) => v - b.yard.tumble.bodies[6].p[j])) < 0.003);
  }
});

test("climb: moved elsewhere, dead or in another world, one stands on the ground like anybody", () => {
  const c = new Climber("a", 12, 1.2);
  stacked([c], 12, 0);
  c.dodge(0, -1); play([c], 1.5);
  assert.ok(c.up > 1.5);
  c.me.x = 60; c.me.y = h(60);
  assert.equal(c.me.y, h(60));
  play([c], 0.2);
  assert.ok(Math.abs(c.up) < 1e-9);
  assert.deepEqual(Object.keys({ ...c.me }).includes("y"), true);
});

/** Up on the loft by way of a stack, everybody else looking on. */
const lofted = (all: Climber[]) => {
  stacked(all, 14, LOFT.z0 - 0.4);
  const [a] = all;
  a.dodge(14 - a.me.x, LOFT.z0 - 0.4 - a.me.z); play(all, 1.5); a.dodge(0, 1); play(all, 1.5);
  assert.ok(a.up > 2.8, `not up there, but at ${a.me.x}, ${a.up}, ${a.me.z}`);
};

test("climb: whoever left the world or fell up on the loft is up there again, not in the smithy's wall", () => {
  for (const [x, z] of [[13.6, 5], [13.9, 5.6], [14.3, 6.2]]) {
    const c = new Climber("a", 14, LOFT.z0 - 1.6);
    lofted([c]);
    c.me.x = x; c.me.z = z; play([c], 0.2);
    for (let k = 0; k < 60; k++) { c.me.y = h(c.me.x); c.yard.update(1 / 60, "a", null); }
    play([c], 0.5);
    assert.ok(c.up > 2.8 && Math.hypot(c.me.x - x, c.me.z - z) < 0.3, `after a fall: ${c.me.x}, ${c.up}, ${c.me.z}`);
    const again = new Climber("a", x, z);
    play([again], 0.5);
    assert.ok(again.up > 2.8 && Math.hypot(again.me.x - x, again.me.z - z) < 0.3, `come back: ${again.me.x}, ${again.up}, ${again.me.z}`);
  }
});

test("climb: nothing on the ground is heaved up through the loft onto its crate", () => {
  for (const i of [3, 4]) for (const z of [4.65, 4.8]) {
    const c = new Climber("a", 14.3, 2.4), b = c.yard.tumble.bodies;
    [0, 1, 2, 5, 7 - i].forEach((j, k) => Object.assign(b[j], { p: [8 + k * 0.9, h(8 + k * 0.9) + 0.45, -3.2], q: [0, 0, 0, 1] }));
    b[i].p = [14.3, h(14.3) + b[i].kind.half, 3.3]; b[i].q = [0, 0, 0, 1];
    b[6].p = [14.3, b[6].p[1], z]; b[6].q = [0, 0, 0, 1];
    for (const j of [i, 6]) { Object.assign(c.yard.claims[j], { turn: 1, keeper: "a" }); c.yard.tumble.wake(j); }
    let most = 0;
    play([c], 1);
    c.want = [0, 3.4];
    play([c], 5, () => { most = Math.max(most, b[i].p[1] - h(b[i].p[0])); });
    assert.ok(most < 1.2, `prop ${i} went up to ${most}`);
  }
});

test("climb: the loft's crate cannot be lost down the back of it", () => {
  for (const speed of [1.6, 2.6, 4.2]) for (const x of [14.5, 14.72, 14.9]) {
    const c = new Climber("a", 14, LOFT.z0 - 1.6);
    lofted([c]);
    c.me.x = x; c.me.z = 4.75; play([c], 0.2);
    c.want = [0, speed]; play([c], 4); c.want = [0, 0]; play([c], 4);
    const p = c.yard.tumble.bodies[6].p;
    assert.ok(!c.yard.tumble.awake && (p[2] < LOFT.z1 || p[1] - h(p[0]) < 1), `left at ${p}`);
    assert.ok(p[2] < LOFT.z1 || p[0] > LOFT.x1, `down the back at ${p}`);
  }
});

test("climb: the stack shoved from under somebody lets them down without a jump sideways", () => {
  for (let k = 0; k < 8; k++) {
    const w = (k / 8) * Math.PI * 2, ux = Math.sin(w), uz = Math.cos(w), a = new Climber("a", 12 - ux * 1.2, -uz * 1.2), b = new Climber("b", 12 + uz * 2.2, -ux * 2.2), all = [a, b];
    stacked(all, 12, 0);
    a.dodge(12 - a.me.x, -a.me.z); play(all, 1.5);
    assert.ok(a.up > 1.4, `not up, side ${k}`);
    let x = a.me.x, z = a.me.z, most = 0;
    b.want = [(12 - b.me.x) * 1.6, -b.me.z * 1.6];
    play(all, 4, () => { most = Math.max(most, Math.hypot(a.me.x - x, a.me.z - z)); x = a.me.x; z = a.me.z; });
    assert.ok(a.up < 1.2, `still up at ${a.up}, side ${k}`);
    assert.ok(most < 0.16, `${most} m in one frame, side ${k}`);
  }
});

test("climb: walking up to a stack and dodging at it, a moment sooner or later, gets one up it", () => {
  let up = 0, of = 0;
  for (const fps of [30, 60]) for (const first of [0, 0.05, 0.1, 0.15, 0.2, 0.25]) for (const from of [0.85, 1.1, 1.4]) for (let k = 0; k < 4; k++) {
    const w = k * 1.57 + 0.3, ux = Math.sin(w), uz = Math.cos(w), c = new Climber("a", 12 - ux * from, -uz * from);
    stacked([c], 12, 0);
    const dx = 12 - c.me.x, dz = -c.me.z, d = Math.hypot(dx, dz);
    c.want = [(dx / d) * 4.2, (dz / d) * 4.2]; play([c], first, undefined, 0.15, fps);
    c.dodge(dx, dz); play([c], 0.4, undefined, 0.15, fps); c.want = [0, 0]; play([c], 1.2, undefined, 0.15, fps);
    of++;
    if (c.up > 1.4) up++;
  }
  assert.ok(up / of > 0.97, `${up} of ${of}`);
});

test("climb: a dodge that would go by a crate goes by it", () => {
  for (const off of [0.72, 0.8, 1]) for (const from of [0.8, 1.4]) {
    const c = new Climber("a", 12 + off, -from);
    stacked([c], 12, 0);
    c.me.x = 12 + off; c.me.z = -from; play([c], 0.1);
    c.dodge(0, 1); play([c], 1);
    assert.ok(c.up < 0.05 && c.me.z > -from + 2, `off ${off} from ${from}: ${c.up}, ${c.me.z}`);
  }
});

test("climb: pressed again on the way up, it goes on to the loft from there", () => {
  const c = new Climber("a", 14, LOFT.z0 - 1.6);
  stacked([c], 14, LOFT.z0 - 0.4);
  c.dodge(14 - c.me.x, LOFT.z0 - 0.4 - c.me.z); play([c], 0.55);
  c.dodge(0, 1); play([c], 2);
  assert.ok(c.up > 2.8, `${c.up}`);
});

test("climb: forward held all the way up does not carry one off the far side, and held on, or pressed again, does", () => {
  for (const fps of [30, 60, 144]) {
    const c = new Climber("a", 12, -1.6);
    stacked([c], 12, 0);
    c.want = [0, 4.2]; play([c], 0.1, undefined, 0.15, fps); c.dodge(12 - c.me.x, -c.me.z);
    play([c], 1.7, undefined, 0.15, fps);
    assert.ok(c.up > 1.4, `carried off, ${fps} a second: ${c.up}`);
    c.want = [0, 0]; play([c], 0.5, undefined, 0.15, fps);
    c.want = [0, 4.2]; play([c], 1.5, () => c.yard.update(0, "a", c.me), 0.15, fps); // the game holds still now and then
    assert.ok(c.up < 1, `cannot get down, ${fps} a second: ${c.up}`);
  }
});

test("chalk: a barrel's arrowheads point up whichever end it is stood on, and sit on its staves", () => {
  for (const q of [[0, 0, 0, 1], [1, 0, 0, 0], [0, 0, 1, 0], [Math.SQRT1_2, 0, Math.SQRT1_2, 0]] as [number, number, number, number][]) {
    const list = new Map<string, THREE.BufferGeometry[]>();
    const yard = new YardProps({ col: new Colliders(), h, batch: { add: (k: string, _m: unknown, g: THREE.BufferGeometry) => void list.set(k, [...(list.get(k) ?? []), g]) }, M: {} } as unknown as ConstructorParameters<typeof YardProps>[0]);
    const meshes = [...list].map(([name, geos]) => {
      const g = new THREE.BufferGeometry();
      for (const k of ["position", "normal"]) g.setAttribute(k, new THREE.Float32BufferAttribute(geos.flatMap((o) => [...o.getAttribute(k).array]), 3));
      const m = new THREE.Mesh(g); m.name = name; return m;
    });
    yard.bind(meshes);
    const b = yard.tumble.bodies[4];
    b.q = [...q];
    Object.assign(yard.claims[4], { turn: 1, keeper: "a" }); yard.tumble.wake(4);
    for (let i = 0; i < 90; i++) yard.update(1 / 60, "a", null);
    // the barrel's own corners among the rest: eight strokes about its middle
    const p = meshes.find((m) => m.name === "flat")!.geometry.getAttribute("position").array, near: number[][] = [];
    for (let i = 0; i < p.length; i += 9) { const tri = [0, 3, 6].map((k) => [p[i + k] - b.p[0], p[i + k + 1] - b.p[1], p[i + k + 2] - b.p[2]]); if (tri.every((v) => Math.hypot(v[0], v[2]) < 0.4 && Math.abs(v[1]) < 0.45)) near.push(...tri); }
    assert.equal(near.length, 24);
    for (let i = 0; i < near.length; i += 3) {
      const [tip, arm] = [Math.max(...near.slice(i, i + 3).map((v) => v[1])), Math.min(...near.slice(i, i + 3).map((v) => v[1]))];
      assert.ok(tip > 0.2 && tip < 0.27 && arm > 0 && arm < 0.08, `from ${arm} up to ${tip}, stood as ${q}`);
    }
    for (const [x, , z] of near) assert.ok(Math.hypot(x, z) > 0.31, `sunk in at ${Math.hypot(x, z)}`);
  }
});

test("chalk: the ladder stops short of whoever and whatever is stacked under it, and does not stand up into the crate's way", () => {
  const flat: THREE.BufferGeometry[] = [];
  new YardProps({ col: new Colliders(), h: () => 0, batch: { add: (k: string, _m: unknown, g: THREE.BufferGeometry) => { if (k === "flat") flat.push(g); } }, M: {} } as unknown as ConstructorParameters<typeof YardProps>[0]);
  let seen = 0;
  for (const g of flat) {
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    if (min.z > LOFT.z0 - 0.07 || min.z < LOFT.z0 - 0.3 || max.x > LOFT.x0 + 0.9 || min.x < LOFT.x0) continue;
    seen++;
    assert.ok(min.y > 0.65 + 0.9 && max.y <= LOFT.up, `${min.y} to ${max.y}`);
  }
  assert.equal(seen, 5);
});

/** Swings what is in the hand, facing (x, z): the blow lands a third of a second in. */
const swing = (all: Climber[], c: Climber, x: number, z: number, main = "wpn_iron_sword", action = "light1") => {
  Object.assign(c.me, { yaw: Math.atan2(x - c.me.x, z - c.me.z), main, action, hitDone: false });
  play(all, 0.2);
  Object.assign(c.me, { hitDone: true });
  play(all, 0.3);
  c.me.action = "none";
};
const went = (c: Climber, i: number, from: readonly number[]) => Math.hypot(c.yard.tumble.bodies[i].p[0] - from[0], c.yard.tumble.bodies[i].p[2] - from[2]);

test("strike: a crate skids and a barrel goes over, away from whoever struck it, and both come to rest in the yard", () => {
  for (const [i, x, z] of [[3, 12.7, 1.2], [4, 9.7, 0.4]] as const) {
    const c = new Climber("a", x, z), from = [...c.yard.tumble.bodies[i].p], loud: number[] = [];
    c.yard.knocked = (_, v) => loud.push(v);
    swing([c], c, from[0], from[2], "wpn_iron_axe");
    play([c], 6);
    assert.ok(went(c, i, from) > 0.25, `${i} went ${went(c, i, from)}`);
    assert.ok(loud.length > 0 && loud[0] > 0.3);
    assert.ok(!c.yard.tumble.awake, `${i} still going`);
    if (i === 4) assert.ok(Math.abs(axes(c.yard.tumble.bodies[4].q)[1][1]) < 0.3, "the barrel stayed up");
  }
});

test("strike: a heavy mace sends it further than a knife, and no blow sends it far or fast enough to be lost", () => {
  const far = (main: string, action: string) => {
    const c = new Climber("a", 12, -1.6), b = c.yard.tumble.bodies[3];
    Object.assign(b, { p: [12, h(12) + 0.325, -0.6], q: [0, 0, 0, 1] });
    let fast = 0;
    swing([c], c, 12, -0.6, main, action);
    play([c], 3, () => { fast = Math.max(fast, Math.hypot(...b.v)); });
    assert.ok(fast < 6 && Math.hypot(b.p[0] - YARD_PROPS.x, b.p[2] - YARD_PROPS.z) < YARD_PROPS.r, `${main}: ${fast}`);
    return went(c, 3, [12, 0, -0.6]);
  };
  const knife = far("wpn_stone_knife", "light1"), sword = far("wpn_iron_sword", "light1"), mace = far("wpn_iron_mace", "heavy");
  assert.ok(knife > 0.02 && knife < sword && sword < mace && mace < 4, `${knife} ${sword} ${mace}`);
});

test("strike: the barrel is knocked off the crate it stands on, alike for both players", () => {
  const a = new Climber("a", 12, -1.5), b = new Climber("b", 9, -2);
  stacked([a, b], 12, 0);
  swing([a, b], a, 12, 0, "wpn_iron_mace", "heavy");
  play([a, b], 9);
  for (const c of [a, b]) assert.ok(stackAt(c)[1] - h(12) < 0.6, `${c.id}: still up at ${stackAt(c)[1]}`);
  a.yard.tumble.bodies.forEach((o, i) => assert.ok(Math.hypot(...o.p.map((v, k) => v - b.yard.tumble.bodies[i].p[k])) < 0.02, `prop ${i} apart`));
});

test("strike: out of reach, behind, from a bow, or cut short, a swing moves nothing; one swing is one blow", () => {
  const quiet = (x: number, z: number, tx: number, tz: number, main = "wpn_iron_sword", done = true) => {
    const c = new Climber("a", x, z);
    Object.assign(c.me, { yaw: Math.atan2(tx - x, tz - z), main, action: "light1", hitDone: false });
    play([c], 0.2);
    if (done) c.me.hitDone = true; else c.me.action = "hurt";
    play([c], 0.4);
    return !c.yard.claims.some((k) => k.turn);
  };
  assert.ok(quiet(12.7, -2, 12.7, 2.9), "out of reach");
  assert.ok(quiet(12.7, 1.5, 12.7, -5), "behind");
  assert.ok(quiet(12.7, 1.5, 12.7, 2.9, "wpn_hunting_bow"), "bow");
  assert.ok(quiet(12.7, 1.5, 12.7, 2.9, "wpn_iron_sword", false), "cut short");
  assert.ok(!quiet(12.7, 1.5, 12.7, 2.9), "and it does otherwise");
  const c = new Climber("a", 12.7, 1.5);
  swing([c], c, 12.7, 2.9);
  play([c], 4);
  const turn = c.yard.claims[3].turn;
  Object.assign(c.me, { action: "light1", hitDone: true });
  play([c], 1);
  assert.equal(c.yard.claims[3].turn, turn);
  assert.equal(c.yard.tumble.awake, false);
});

test("strike: whoever stands on a stack does not knock it from under themselves, and may strike what is beside it", () => {
  const c = new Climber("a", 12, -1.6);
  stacked([c], 12, 0);
  c.dodge(0, 1);
  play([c], 1.5);
  assert.ok(c.up > 1.5);
  swing([c], c, 12, 5, "wpn_iron_mace", "heavy");
  play([c], 2);
  assert.ok(c.up > 1.5 && Math.abs(stackAt(c)[1] - h(12) - 1.1) < 0.03, `up ${c.up}`);
});

test("strike: driven at the yard's edge, a crate stays in and lies on the ground", () => {
  for (let k = 22; k < 51; k += 2) for (const main of ["wpn_iron_mace", "wpn_iron_sword"]) for (const action of ["light1", "light2"]) for (const lunge of [2]) {
    const a = (k / 24) * Math.PI, ux = Math.cos(a), uz = Math.sin(a), x = YARD_PROPS.x + ux * 6.2, z = YARD_PROPS.z + uz * 6.2;
    const c = new Climber("a", x - ux, z - uz), b = c.yard.tumble.bodies[3];
    Object.assign(b, { p: [x, h(x) + 0.325, z] });
    play([c], 0.2);
    for (let n = 0; n < 2; n++) {
      const yaw = Math.atan2(b.p[0] - c.me.x, b.p[2] - c.me.z);
      Object.assign(c.me, { yaw, main, action, hitDone: false });
      play([c], 0.16);
      // each blow carries them forward a little
      Object.assign(c.me, { hitDone: true, vx: Math.sin(yaw) * lunge, vz: Math.cos(yaw) * lunge });
      play([c], 0.21);
      c.me.action = "none";
      play([c], 0.38);
    }
    play([c], 8);
    const low = b.p[1] - axes(b.q).reduce((m, v) => m + Math.abs(v[1]) * 0.325, 0) - h(b.p[0]);
    assert.ok(!c.yard.tumble.awake && Math.abs(low) < 0.03, `${k} ${main}: ${low} off the ground`);
    assert.ok(Math.hypot(b.p[0] - YARD_PROPS.x, b.p[2] - YARD_PROPS.z) < YARD_PROPS.r, `${k} ${main}: out of the yard`);
  }
});

test("strike: a crate struck off the loft is followed all the way down by the other player", () => {
  const a = new Climber("a", 13.7, 5.4), b = new Climber("b", 12, -2);
  play([a, b], 0.5);
  assert.ok(a.up > 2.8);
  let gap = 0;
  Object.assign(a.me, { yaw: Math.PI / 2, main: "wpn_iron_mace", action: "heavy", hitDone: false });
  play([a, b], 0.2);
  a.me.hitDone = true;
  play([a, b], 2, () => { const c = b.yard.claims[6]; if (c.goal && c.moving) gap = Math.max(gap, c.heard); });
  assert.ok(stackless(a) < 1, `it did not go over: ${stackless(a)}`);
  assert.ok(gap < 0.2, `not heard for ${gap}`);
  play([a, b], 6);
  assert.ok(Math.hypot(...a.yard.tumble.bodies[6].p.map((v, i) => v - b.yard.tumble.bodies[6].p[i])) < 0.02);
});
const stackless = (c: Climber) => c.yard.tumble.bodies[6].p[1] - h(c.yard.tumble.bodies[6].p[0]);

test("strike: a stack struck from under somebody lets them down without a jump sideways", () => {
  for (const lag of [0.1, 0.3]) for (let k = 0; k < 12; k++) {
    const t = (k / 12) * Math.PI * 2, a = new Climber("a", 12 + Math.sin(t) * 1.6, Math.cos(t) * 1.6), b = new Climber("b", 13.6, 0);
    stacked([a, b], 12, 0);
    b.dodge(-1, 0);
    play([a, b], 1.5, undefined, lag);
    if (b.up < 1.4) continue;
    Object.assign(a.me, { yaw: Math.atan2(12 - a.me.x, -a.me.z), main: "wpn_iron_mace", action: "heavy", hitDone: false });
    play([a, b], 0.1, undefined, lag);
    a.me.hitDone = true;
    let x = b.me.x, z = b.me.z, most = 0;
    play([a, b], 3, () => { most = Math.max(most, Math.hypot(b.me.x - x, b.me.z - z)); x = b.me.x; z = b.me.z; }, lag);
    assert.ok(most < 0.16, `${k * 30} degrees at ${lag}: ${most} in a frame`);
    assert.ok(b.up < 1.2, `still up at ${b.up}`);
  }
});
