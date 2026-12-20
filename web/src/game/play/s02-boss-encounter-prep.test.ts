import test from "node:test";
import assert from "node:assert/strict";
import { BOSSES } from "../data/bosses.ts";
import { bossTune, fightersOf, PRESS_MIN_TELL } from "../data/bosstune.ts";

// Proposed S01 anchors. Gaps model required progression without inventing boss identities.
const anchors = new Map([[1, "cookie"], [2, "bram"], [5, "boe"], [11, "finlay"], [14, "grave_king"], [15, "stevie"]]);
const order = Array.from({ length: 15 }, (_, i) => anchors.get(i + 1) ?? `slot-${i + 1}`);
function eligible(done: string[], id: string) {
  return done.length < order.length && done.every((boss, i) => boss === order[i]) && order[done.length] === id;
}

test("S01 anchors retain existing flags and Stevie is terminal", () => {
  for (const [slot, id] of anchors) assert.equal(BOSSES[id].flag, order[slot - 1]);
  assert.equal(new Set(order).size, 15);
  assert.equal(order.at(-1), "stevie");
});

test("every prefix admits only the next slot, including all nine gaps", () => {
  for (let n = 0; n <= order.length; n++) {
    const done = order.slice(0, n);
    for (const id of [...order, "optional"]) assert.equal(eligible(done, id), order.indexOf(id) === n);
  }
  assert.equal(eligible(["bram"], "bram"), false);
});

// World scope is provisional. These are symbolic access rights, never item IDs.
const unlock = (slot: number) => slot === 15 ? "endgame" : `tier-${slot + 1}`;
type Run = { id: string; attempt: number; phase: "tell" | "active" | "resolved" };
type World = {
  done: string[]; access: string[]; grants: [string, string][];
  serial: number; run?: Run;
};
const fresh = (): World => ({ done: [], access: ["tier-1"], grants: [], serial: 0 });
function start(w: World, id: string, source: "natural" | "summon", crafted = false): World {
  if (w.run || !eligible(w.done, id) || (source === "summon" && !crafted)) return w;
  const serial = w.serial + 1;
  return { ...w, serial, run: { id, attempt: serial, phase: "tell" } };
}

// Events and the eligible roster are supplied by authority, never the requesting client.
function advance(w: World, attempt: number, event: "warned" | "defeated" | "wipe"): World {
  const r = w.run;
  if (!r || r.attempt !== attempt || r.phase === "resolved") return w;
  if (event === "wipe") return { ...w, run: undefined };
  if (event === "warned" && r.phase === "tell") return { ...w, run: { ...r, phase: "active" } };
  if (event === "defeated" && r.phase === "active") return { ...w, run: { ...r, phase: "resolved" } };
  return w;
}
function settle(w: World, id: string, attempt: number, roster: string[], write = (_character: string) => {}) {
  const r = w.run;
  if (r?.phase !== "resolved" || r.id !== id || r.attempt !== attempt || !eligible(w.done, id)) return w;
  const next = structuredClone(w);
  next.done.push(id);
  next.access.push(unlock(next.done.length));
  for (const character of new Set(roster)) {
    if (next.grants.some(([boss, who]) => boss === id && who === character)) continue;
    write(character); // Failure injection only. No external effects.
    next.grants.push([id, character]);
  }
  delete next.run;
  return next;
}
const finish = (w: World) => advance(advance(w, w.serial, "warned"), w.serial, "defeated");

test("natural and crafted entries share the gate, warning and retry rules", () => {
  const w = fresh();
  for (const route of ["natural", "summon"] as const) assert.equal(start(w, "stevie", route, true), w);
  assert.equal(start(w, "cookie", "summon"), w);
  const first = start(w, "cookie", "summon", true);
  assert.equal(start(first, "cookie", "natural"), first);
  assert.equal(advance(first, 1, "defeated"), first);
  assert.equal(settle(first, "cookie", 1, ["a"]), first);
  const lost = advance(advance(first, 1, "warned"), 1, "wipe");
  assert.deepEqual(lost.access, ["tier-1"]);
  const retry = finish(start(lost, "cookie", "natural"));
  assert.equal(settle(retry, "cookie", 1, ["a"]), retry);
  assert.equal(settle(retry, "bram", 2, ["a"]), retry);
  assert.deepEqual(settle(retry, "cookie", 2, ["a"]).done, ["cookie"]);
});

test("duplicate roster, lost response, reconnect and replay never pay twice", () => {
  const resolved = finish(start(fresh(), "cookie", "natural"));
  const committed = settle(resolved, "cookie", 1, ["a", "b", "a"]);
  assert.deepEqual(committed.grants, [["cookie", "a"], ["cookie", "b"]]);
  const loaded: World = JSON.parse(JSON.stringify(committed));
  assert.equal(start(loaded, "cookie", "summon", true), loaded);
  assert.equal(settle(loaded, "cookie", 1, ["a", "late"]), loaded);
  const next = start(loaded, "bram", "natural");
  assert.equal(settle(next, "cookie", 1, ["a"]), next);
  assert.deepEqual(next.access, ["tier-1", "tier-2"]);
});

test("a failed second payout leaves victory, first payout and material access uncommitted", () => {
  const pending = finish(start(fresh(), "cookie", "natural"));
  const before = structuredClone(pending);
  assert.throws(() => settle(pending, "cookie", 1, ["a", "b"], who => {
    if (who === "b") throw new Error("grant failed");
  }), /grant failed/);
  assert.deepEqual(pending, before);
  assert.equal(settle(pending, "cookie", 1, ["a", "b"]).grants.length, 2);
});

test("each victory opens one new right, with all preparation available before Stevie", () => {
  let w = fresh();
  for (const [i, id] of order.entries()) {
    const pending = finish(start(w, id, "natural"));
    assert.deepEqual(pending.access, w.access);
    assert.equal(pending.access.includes(unlock(i + 1)), false);
    if (id === "stevie") {
      for (let tier = 1; tier <= 15; tier++) assert.ok(w.access.includes(`tier-${tier}`));
    }
    w = JSON.parse(JSON.stringify(settle(pending, id, i + 1, ["solo"])));
    assert.deepEqual(w.done, order.slice(0, i + 1));
    assert.equal(w.grants.length, i + 1);
    assert.deepEqual(w.access, [...pending.access, i === 14 ? "endgame" : `tier-${i + 2}`]);
  }
  assert.equal(start(w, "stevie", "natural"), w);
  assert.equal(w.access.at(-1), "endgame");
});

// Conservative footprint fixture. Every cell touched by a brush must pass before any edit.
type Brush = { zone: string; x: number; z: number; radius: number };
function canExcavate(batch: Brush[]) {
  return batch.length > 0 && batch.every(({ zone, x, z, radius }) =>
    [x, z, radius].every(Number.isFinite) && radius >= 0 &&
    Object.values(BOSSES).every(b => zone !== b.zone || Math.hypot(x - b.x, z - b.z) > b.r + radius));
}

test("generic excavation rejects centres, edge contact and mixed batches across every authored arena", () => {
  for (const b of Object.values(BOSSES)) {
    const centre = { zone: b.zone, x: b.x, z: b.z, radius: 1 };
    const edge = { ...centre, x: b.x + b.r + 1 };
    const clear = { ...edge, x: edge.x + .01 };
    assert.equal(canExcavate([centre]), false, b.id);
    assert.equal(canExcavate([edge]), false);
    assert.equal(canExcavate([clear]), true);
    assert.equal(canExcavate([clear, { ...edge, radius: 2 }]), false);
    assert.equal(canExcavate([{ ...centre, zone: "mine" }]), true);
    assert.equal(canExcavate([{ ...clear, radius: -1 }]), false);
    assert.equal(canExcavate([{ ...clear, x: NaN }]), false);
  }
});

// Only the running boss script can change a named prop. No coordinates or client override.
function scriptedBreak(w: World, attempt: number, prop: string, state: string) {
  return w.run?.id === "cookie" && w.run.attempt === attempt && w.run.phase === "active"
    && state === "slam" && prop === "fixture-box";
}

test("a scripted prop transition is scoped to its phase and attempt and expires on wipe", () => {
  const tell = start(fresh(), "cookie", "natural");
  const live = advance(tell, 1, "warned");
  assert.equal(scriptedBreak(tell, 1, "fixture-box", "slam"), false);
  assert.ok(scriptedBreak(live, 1, "fixture-box", "slam"));
  assert.equal(scriptedBreak(live, 1, "floor", "slam"), false);
  assert.equal(scriptedBreak(live, 1, "fixture-box", "perch"), false);
  const wiped = advance(live, 1, "wipe");
  assert.equal(scriptedBreak(wiped, 1, "fixture-box", "slam"), false);
  const retry = advance(start(wiped, "cookie", "natural"), 2, "warned");
  assert.equal(scriptedBreak(retry, 1, "fixture-box", "slam"), false);
  assert.equal(canExcavate([{ ...BOSSES.cookie, radius: 1 }]), false);
});

// Synthetic normalized budgets for comparing adjacent designs at the same party size.
type Budget = { durability: number; pressure: number; tell: number };
function increasing(rows: Budget[]) {
  return rows.length === order.length && rows.every(({ durability, pressure, tell }, i) =>
    [durability, pressure, tell].every(Number.isFinite) && tell >= PRESS_MIN_TELL &&
    durability > (rows[i - 1]?.durability ?? 0) && pressure > (rows[i - 1]?.pressure ?? 0));
}
for (const party of [1, 2, 3, 4]) {
  test(`slot difficulty rises through Stevie without shortening warnings for ${party} fighter(s)`, () => {
    const extra = fightersOf(party) - 1;
    const rows = order.map((_, i) => ({
      durability: (100 + 10 * i) * (1 + .6 * extra),
      pressure: (10 + i) * (1 + .08 * extra),
      tell: PRESS_MIN_TELL,
    }));
    assert.ok(increasing(rows));
    for (let i = 1; i < rows.length; i++) {
      for (const key of ["durability", "pressure"] as const) {
        const invalid = structuredClone(rows);
        invalid[i][key] = invalid[i - 1][key];
        assert.equal(increasing(invalid), false);
      }
    }
    rows[14].tell -= .01;
    assert.equal(increasing(rows), false);
    for (const id of anchors.values()) {
      const tune = bossTune(id, party, 3);
      assert.ok(tune && tune.press.t >= PRESS_MIN_TELL);
      assert.equal(bossTune(id, party, 3, true)?.dmg, bossTune(id, 1, 3)?.dmg);
    }
  });
}
