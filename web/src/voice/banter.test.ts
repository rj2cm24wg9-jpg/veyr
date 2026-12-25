import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Banter, lintScenes, type Body, type Scene, type Spot, type Stage } from "./banter.ts";
import type { DialogueCtx } from "../game/systems/dialogue/dialogue.ts";

const ctx = (o: Partial<DialogueCtx> = {}): DialogueCtx => ({
  flag: () => false, said: () => false, questDone: () => false, questActive: () => false, night: false, count: () => 0, kills: () => 0, level: 1, ...o,
});
/** a fixed stream, so every run is the same */
const stream = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const ROUNDS: Record<string, Spot[]> = { a: [{ x: 0, z: 0 }, { x: 30, z: 0 }], b: [{ x: 20, z: 0 }, { x: 2, z: 0 }], c: [{ x: 1, z: 2 }] };

class Village implements Stage {
  me = { x: 3, z: 3 };
  people = new Map<string, Body & { to: Spot | null }>();
  said: string[] = [];
  held = new Map<string, { to: Spot; say: string }>();
  hushed = 0;
  seconds = 2;
  constructor(at: Record<string, Spot>) {
    for (const [id, p] of Object.entries(at)) this.people.set(id, { ...p, free: true, pace: 1.4, to: null });
  }
  body(id: string) { return this.people.get(id) ?? null; }
  stop(id: string, i: number) { return ROUNDS[id]?.[i] ?? null; }
  send(id: string, to: number | Spot) { this.people.get(id)!.to = typeof to === "number" ? ROUNDS[id][to] : to; }
  hold(id: string, to: Spot, say: string) { this.held.set(id, { to: { x: to.x, z: to.z }, say }); }
  release(id: string) { this.held.delete(id); }
  speak(id: string, text: string) { this.said.push(`${id}: ${text}`); return this.seconds; }
  hush() { this.hushed++; }
  coming: string[] = [];
  soon(lines: Scene["lines"]) { for (const [, text] of lines) if (!this.coming.includes(text)) this.coming.push(text); }
  /** walk everyone who has been sent somewhere */
  walk(dt: number) {
    for (const [id, p] of this.people) {
      if (p.to === null || this.held.has(id)) continue;
      const t = p.to, d = Math.hypot(t.x - p.x, t.z - p.z);
      if (d < 0.1) continue;
      const k = Math.min(1, (p.pace * dt) / d);
      p.x += (t.x - p.x) * k;
      p.z += (t.z - p.z) * k;
    }
  }
}
const run = (b: Banter, v: Village, secs: number, c = ctx(), each?: () => void) => {
  for (let t = 0; t < secs; t += 0.1) {
    b.update(0.1, v, c);
    v.walk(0.1);
    each?.();
  }
};

const TWO: Scene = { id: "two", cast: ["a", "b"], at: [0, 1], lines: [["a", "One."], ["b", "Two."], ["a", "Three."]] };

describe("a scene", () => {
  it("is played in order by people standing together, who are let go afterwards and it counts as heard once", () => {
    const heard: string[] = [], started: string[] = [];
    const b = new Banter([TWO], [], stream());
    b.onHeard = (id) => heard.push(id);
    b.onStart = (id) => started.push(id);
    const v = new Village({ a: { x: 0, z: 0 }, b: { x: 2, z: 0 } });
    run(b, v, 40);
    assert.deepEqual(v.said, ["a: One.", "b: Two.", "a: Three."]);
    assert.deepEqual(heard, ["two"]);
    assert.deepEqual(started, ["two"]);
    assert.equal(v.held.size, 0);
    assert.equal(b.state.on, "rest");
  });
  it("fetches somebody who is across the village before it starts", () => {
    const b = new Banter([TWO], [], stream());
    const v = new Village({ a: { x: 0, z: 0 }, b: { x: 18, z: 0 } });
    run(b, v, 18);
    assert.deepEqual(v.said, [], "still on the way");
    assert.deepEqual(v.coming, ["One.", "Two.", "Three."], "and the first words can be made ready");
    assert.equal(b.state.on, "walk");
    run(b, v, 30);
    assert.equal(v.said.length, 3);
  });
  it("sends a visitor to a spot that is not on their round", () => {
    const visit: Scene = { id: "visit", cast: ["a", "b"], at: [0, [1.5, 1]], lines: [["b", "I came over."], ["a", "So I see."]] };
    const b = new Banter([visit], [], stream());
    const v = new Village({ a: { x: 0, z: 0 }, b: { x: 9, z: 0 } });
    run(b, v, 40);
    assert.equal(v.said.length, 2);
    assert.ok(Math.hypot(v.people.get("b")!.x - 1.5, v.people.get("b")!.z - 1) < 4.8);
  });
  it("gives up on somebody who never arrives", () => {
    const b = new Banter([TWO], [], stream());
    const v = new Village({ a: { x: 0, z: 0 }, b: { x: 18, z: 0 } });
    v.send = () => {}; // they will not budge
    run(b, v, 60);
    assert.deepEqual(v.said, []);
  });
  it("faces the speaker, and shows only the speaker's words", () => {
    const b = new Banter([TWO], [], stream());
    const v = new Village({ a: { x: 0, z: 0 }, b: { x: 2, z: 0 } });
    let seen = 0;
    run(b, v, 40, ctx(), () => {
      const s = b.state;
      if (s.on !== "talk" || v.held.get("a")?.say !== "One.") return;
      seen++;
      assert.deepEqual(v.held.get("a"), { to: { x: 2, z: 0 }, say: "One." });
      assert.deepEqual(v.held.get("b"), { to: { x: 0, z: 0 }, say: "" });
    });
    assert.ok(seen > 5);
  });
});

describe("it stops", () => {
  const mid = () => {
    const b = new Banter([TWO], [], stream());
    const v = new Village({ a: { x: 0, z: 0 }, b: { x: 2, z: 0 } });
    while (v.said.length < 2) run(b, v, 0.1);
    assert.deepEqual([b.state.on, b.state.scene], ["talk", "two"]);
    return { b, v };
  };
  it("when you speak to one of them", () => {
    const { b, v } = mid();
    v.people.get("b")!.free = false;
    run(b, v, 5);
    assert.equal(v.said.length, 2);
    assert.equal(v.hushed, 1);
    assert.equal(v.held.size, 0);
  });
  it("when you walk away", () => {
    const { b, v } = mid();
    v.me = { x: 60, z: 0 };
    run(b, v, 5);
    assert.equal(v.said.length, 2);
  });
  it("when told to, and it is safe to say so twice", () => {
    const { b, v } = mid();
    b.stop(v);
    b.stop(v);
    assert.equal(v.hushed, 1);
    assert.equal(b.state.on, "rest");
  });
});

describe("choosing", () => {
  const near = () => new Village({ a: { x: 0, z: 0 }, b: { x: 2, z: 0 }, c: { x: 1, z: 2 } });
  it("waits for what it is about", () => {
    const b = new Banter([{ ...TWO, when: { flag: "cookie" } }], [], stream());
    const v = near();
    run(b, v, 60);
    assert.deepEqual(v.said, []);
    run(b, v, 60, ctx({ flag: (f) => f === "cookie" }));
    assert.equal(v.said.length, 3);
  });
  it("says something new before repeating itself, and does not repeat itself soon", () => {
    const other: Scene = { id: "other", cast: ["b", "c"], lines: [["b", "New."], ["c", "News."]] };
    const b = new Banter([TWO, other], ["two"], stream());
    const v = near();
    run(b, v, 30);
    assert.deepEqual(v.said, ["b: New.", "c: News."]);
    run(b, v, 240);
    assert.ok(v.said.filter((s) => s === "b: New.").length === 1, "not again within minutes");
  });
  it("leaves alone people you are too far away to hear, or who are busy with you", () => {
    const far = new Banter([TWO], [], stream()), v = near();
    v.me = { x: 80, z: 0 };
    run(far, v, 60);
    assert.deepEqual(v.said, []);
    const busy = new Banter([TWO], [], stream()), w = near();
    w.people.get("a")!.free = false;
    run(busy, w, 60);
    assert.deepEqual(w.said, []);
  });
  it("is not begun by people who are still too far from you to be waited for, however near the place is", () => {
    const b = new Banter([TWO], [], stream()), told: string[] = [];
    b.onStart = (id) => told.push(id);
    const v = new Village({ a: { x: 0, z: -24 }, b: { x: 28, z: 0 } });
    run(b, v, 30);
    assert.deepEqual([told, b.state.on], [[], "rest"], "or your friends would be told of a talk that is dropped at once");
    v.people.get("a")!.z = -18;
    run(b, v, 5);
    assert.deepEqual([told, b.state.on], [["two"], "walk"]);
  });
  it("does not ask somebody over who could not get there in time", () => {
    const b = new Banter([TWO], [], stream()), v = near();
    Object.assign(v.people.get("b")!, { x: 26, pace: 0.7 });
    run(b, v, 60);
    assert.equal(b.state.on, "rest");
    assert.deepEqual(v.said, []);
  });
  it("joins in with a scene another player has started, and does not announce it again", () => {
    const b = new Banter([TWO], ["two"], stream());
    const told: string[] = [];
    b.onStart = (id) => told.push(id);
    const v = near();
    b.cue("nobody_knows_this_one");
    run(b, v, 0.2);
    b.cue("two");
    run(b, v, 12);
    assert.equal(v.said.length, 3);
    assert.deepEqual(told, []);
  });
  it("joins a friend's scene a little late when somebody was busy, and not once it is half over", () => {
    for (const busy of [4, 12]) {
      const b = new Banter([TWO], ["two"], stream()), v = near(), a = v.people.get("a")!;
      a.free = false;
      b.cue("two");
      run(b, v, busy);
      assert.deepEqual(v.said, []);
      a.free = true;
      run(b, v, 1.5);
      assert.equal(v.said.length, busy === 4 ? 1 : 0, `${busy} s`);
    }
  });
  it("leaves a friend's scene to them when it is about something that has not happened to you", () => {
    const theirs = { ...TWO, when: { said: "goat_share" } };
    for (const mine of [false, true]) {
      const b = new Banter([theirs], ["two"], stream()), v = near();
      b.cue("two");
      run(b, v, 12, ctx({ said: () => mine }));
      assert.equal(v.said.length, mine ? 3 : 0);
    }
  });
});

describe("lintScenes", () => {
  const stops = (id: string) => ROUNDS[id] ?? null;
  it("passes a sound one and names what is wrong with a broken one", () => {
    assert.deepEqual(lintScenes([TWO], stops), []);
    const bad: Scene[] = [
      { id: "two", cast: ["a", "zed"], lines: [["a", "Hello."], ["b", " Hi."]] },
      { id: "two", cast: ["a", "b"], at: [1, 1], lines: [["a", "x"], ["b", "y"]] },
    ];
    const out = lintScenes(bad, stops).join("\n");
    for (const want of [/zed never speaks/, /b speaks and is not in the cast/, /untrimmed/, /nobody here is called zed/, /two scenes have this id/, /too far apart/]) assert.match(out, want);
  });
});
