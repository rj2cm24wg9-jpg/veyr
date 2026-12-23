// The smithy yard's loose crates and barrels: what stops a walker, the village's meshes, and two players agreeing.
//   node --experimental-strip-types --test src/game/world/yard-props.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { Colliders } from "./collide.ts";
import { YARD_PROPS, YardProps, type YardEv } from "./yard-props.ts";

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
        c.yard.update(1 / 60, c.id, c.at, this.all.filter((o) => o !== c).map((o) => ({ id: o.id, ...o.at })), (ev) => {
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
  const a = new Client("a", 14, -1), b = new Client("b", 8.6, 0.5), l = new Link([a, b], 0.2);
  a.go = [0, 3.4]; b.go = [0.4, 3.4];
  l.run(3);
  a.go = [0, -3.4]; b.go = [0, -3.4];
  l.run(12);
  assert.ok(apart(a, b) < 0.003, `apart ${apart(a, b)}`);
  assert.equal(a.yard.keeper, b.yard.keeper);
});

test("yard: turn about, and someone who comes late or comes back is told how it stands", () => {
  const a = new Client("a", 14, -1), b = new Client("b", 11.5, 0), l = new Link([a, b], 0.15);
  a.go = [0, 3.4]; l.run(2); a.go = [0, -3.4]; l.run(5);
  b.go = [0, 3.4]; l.run(2); b.go = [0, -3.4]; l.run(5);
  assert.equal(a.yard.keeper, "b");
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
  const ok = { k: "yd", e: 99, o: "z", m: 0, b: Array(42).fill(0) };
  for (const bad of [{ ...ok }, { ...ok, e: "9" }, { ...ok, e: NaN }, { ...ok, o: 5 }, { ...ok, b: [1] }, { ...ok, b: Array(42).fill(1e7) }, { ...ok, b: Array(42).fill(null) }, {}]) b.yard.receive(bad, "b");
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
    for (const p of places(a)) {
      assert.ok(Math.hypot(p[0] - YARD_PROPS.x, p[2] - YARD_PROPS.z) < YARD_PROPS.r + 0.1 && p[1] - h(p[0]) > 0.25 && p[1] < 2.6, `run ${k} at ${p}`);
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
