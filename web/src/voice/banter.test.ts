import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Banter, lintScenes, type Body, type Scene, type Spot, type Stage } from "./banter.ts";
import { roundYou } from "../game/play/npc-movement.ts";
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
  /** corners to walk round, by who; null when there is no way */
  corners: Record<string, Spot[] | null> = {};
  asked = 0;
  way(id: string, to: Spot): Spot[] | null { this.asked++; const c = this.corners[id]; return c === null ? null : [...(c ?? []), to]; }
  send(id: string, to: Spot) { this.people.get(id)!.to = to; }
  hold(id: string, to: Spot, say: string) { this.held.set(id, { to: { x: to.x, z: to.z }, say }); }
  release(id: string) { this.held.delete(id); this.people.get(id)!.to = null; }
  speak(id: string, text: string) { this.said.push(`${id}: ${text}`); return this.seconds; }
  hush() { this.hushed++; }
  coming: string[] = [];
  soon(lines: Scene["lines"]) { for (const [, text] of lines) if (!this.coming.includes(text)) this.coming.push(text); }
  /** walk everyone who has been sent somewhere, as Npc.update does: round you, and to a step short of the spot */
  walk(dt: number) {
    for (const [id, p] of this.people) {
      if (p.to === null || this.held.has(id)) continue;
      const t = p.to, d = Math.hypot(t.x - p.x, t.z - p.z);
      if (d <= 0.35) continue;
      const go = roundYou((t.x - p.x) / d, (t.z - p.z) / d, p.x - this.me.x, p.z - this.me.z);
      p.x += go.x * p.pace * dt;
      p.z += go.z * p.pace * dt;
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
  it("walks them round what stands between, corner by corner", () => {
    const b = new Banter([TWO], [], stream());
    const v = new Village({ a: { x: 0, z: 0 }, b: { x: 18, z: 0 } }), at = v.people.get("b")!;
    v.corners.b = [{ x: 16, z: 6 }, { x: 6, z: 6 }];
    let z = 0;
    run(b, v, 60, ctx(), () => { if (at.x < 15 && at.x > 7) z = Math.max(z, at.z); });
    assert.ok(z > 5.4, `${z}: straight through the house`);
    assert.equal(v.said.length, 3);
    assert.equal(v.asked, 2, "the way is worked out once for each of them");
  });
  it("is not begun when somebody has no way there, or too long a one, and another is", () => {
    const other: Scene = { id: "other", cast: ["a", "c"], lines: [["a", "New."], ["c", "News."]] };
    for (const way of [null, [{ x: 18, z: 20 }, { x: 2, z: 20 }]]) {
      const b = new Banter([TWO, other], [], stream()), told: string[] = [];
      b.onStart = (id) => told.push(id);
      const v = new Village({ a: { x: 0, z: 0 }, b: { x: 18, z: 0 }, c: { x: 1, z: 2 } });
      v.corners.b = way;
      run(b, v, 40);
      assert.deepEqual(told, ["other"]);
      assert.equal(v.said.length, 2);
    }
  });
  it("gives up soon on somebody who is held up, and leaves nobody walking on the spot", () => {
    const b = new Banter([TWO], [], stream());
    const v = new Village({ a: { x: 0, z: 0 }, b: { x: 18, z: 0 } }), at = v.people.get("b")!;
    v.corners.b = [{ x: 10, z: 0 }];
    let held = 0;
    run(b, v, 60, ctx(), () => {
      if (at.x < 12) at.x = 12; // a cart in the way that was not there when they set off
      if (b.state.on === "walk" && at.x === 12) held += 0.1;
    });
    assert.deepEqual(v.said, []);
    assert.ok(held > 3 && held < 6.5, `${held.toFixed(1)} s`);
  });
  it("is spoken by people who have both stopped a step short, wherever the script lets them meet", () => {
    // the furthest apart it allows (lintScenes), and each of them stops on the far side of their own spot
    const far = (d: number): Scene => ({ ...TWO, id: "far", at: [[0, 0], [d, 0]] });
    const ok = (d: number) => !lintScenes([far(d)], (id) => ROUNDS[id] ?? null).length;
    let d = 2;
    while (ok(d + 0.05)) d += 0.05;
    assert.ok(d >= 3.4, `${d.toFixed(2)} m: the village's own meeting places are up to that far apart`);
    const b = new Banter([far(d)], [], stream()), v = new Village({ a: { x: -6, z: 0 }, b: { x: d + 6, z: 0 } });
    v.me = { x: 1, z: 6 };
    run(b, v, 60);
    assert.equal(v.said.length, 3);
  });
  it("is spoken beside you when you stand where they were to meet, and by somebody who had to turn a corner round you", () => {
    for (const [corner, me] of [[null, { x: 2, z: 0 }], [{ x: 10, z: 5 }, { x: 10, z: 5 }], [{ x: 10, z: 5 }, { x: 14, z: 2.4 }]] as [Spot | null, Spot][]) {
      const b = new Banter([TWO], [], stream()), v = new Village({ a: { x: 0, z: -1 }, b: { x: 18, z: 0 } }), at = v.people.get("b")!;
      if (corner) v.corners.b = [corner];
      v.me = me;
      let near = Infinity, turns = 0, yaw = NaN;
      run(b, v, 60, ctx(), () => {
        near = Math.min(near, Math.hypot(at.x - me.x, at.z - me.z));
        const now = Math.atan2(at.z - me.z, at.x - me.x);
        if (near < 2 && !Number.isNaN(yaw)) turns += Math.abs(Math.atan2(Math.sin(now - yaw), Math.cos(now - yaw)));
        yaw = now;
      });
      assert.equal(v.said.length, 3, `you at ${me.x},${me.z}`);
      assert.ok(near > 0.7, `${near.toFixed(2)} m, in steps of 14 cm: through you`);
      assert.ok(turns < 4, `${turns.toFixed(1)}: round and round you`);
    }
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
  it("joins in with a scene another player has started, and answers once with how long its own people need", () => {
    const b = new Banter([TWO], ["two"], stream());
    const told: [string, number][] = [];
    b.onStart = (id, need) => told.push([id, need]);
    const v = new Village({ a: { x: 0, z: 0 }, b: { x: 9, z: 0 } });
    b.cue("nobody_knows_this_one", 0);
    run(b, v, 0.2);
    b.cue("two", 0);
    run(b, v, 20);
    assert.equal(v.said.length, 3);
    assert.deepEqual(told.map(([id]) => id), ["two"]);
    assert.ok(Math.abs(told[0][1] - 7 / 1.4) < 0.3, `${told[0][1]} s for seven metres`);
  });
  it("is not said twice over because a friend who was held up starts it when it has just been heard here", () => {
    const b = new Banter([TWO], [], stream()), v = near();
    b.cue("two", 0);
    run(b, v, 12);
    assert.equal(v.said.length, 3);
    b.cue("two", 0);
    run(b, v, 12);
    assert.equal(v.said.length, 3);
  });
  it("joins a friend's scene a little late when somebody was busy, and not once it is half over", () => {
    for (const busy of [4, 12]) {
      const b = new Banter([TWO], ["two"], stream()), v = near(), a = v.people.get("a")!;
      a.free = false;
      b.cue("two", 0);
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
      b.cue("two", 0);
      run(b, v, 12, ctx({ said: () => mine }));
      assert.equal(v.said.length, mine ? 3 : 0);
    }
  });
});

describe("friends side by side", () => {
  /** everybody's game with its own people in its own places; what one says reaches the others a tenth of a second later */
  const together = (homes: number[]) => {
    const post: { at: number; run: () => void }[] = [];
    let t = 0;
    const games = homes.map((x, i) => {
      const b = new Banter([TWO], [], stream(i + 1)), v = new Village({ a: { x: 0, z: 0 }, b: { x, z: 0 } }), at: number[] = [];
      v.speak = () => { at.push(t); return 2; };
      return { b, v, at };
    });
    let sent = 0;
    for (const g of games) g.b.onStart = (id, need) => { sent++; for (const o of games) if (o !== g) post.push({ at: t + 0.1, run: () => o.b.cue(id, need) }); };
    for (; t < 60; t += 0.05) {
      for (const g of games) { g.b.update(0.05, g.v, ctx()); g.v.walk(0.05); }
      for (let i = post.length - 1; i >= 0; i--) if (post[i].at <= t) post.splice(i, 1)[0].run();
    }
    return { games, sent };
  };
  it("hear it together from the first line to the last, whoever's people had furthest to come", () => {
    for (const homes of [[2, 18], [18, 2], [2, 9, 18], [12, 3, 2, 18]]) {
      const { games, sent } = together(homes);
      for (const g of games) assert.equal(g.at.length, 3);
      for (let line = 0; line < 3; line++) {
        const at = games.map((g) => g.at[line]);
        assert.ok(Math.max(...at) - Math.min(...at) <= 0.3, `${homes}: line ${line} at ${at.map((x) => x.toFixed(1))}`);
      }
      assert.equal(sent, homes.length, "a word from each and no more");
    }
  });
  it("wait for nobody when there is nobody to wait for", () => {
    const { games: [g] } = together([18]);
    // sixteen metres, less the few it takes to be in earshot of each other
    assert.ok(g.at[0] < 16 + (18 - 4.8) / 1.4 + 2, `${g.at[0]}`);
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
