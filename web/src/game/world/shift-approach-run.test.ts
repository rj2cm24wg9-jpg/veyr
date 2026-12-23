import assert from "node:assert/strict";
import test from "node:test";
import { SEAMS, mineCenter } from "../data/mining.ts";
import { mineFloor, mineInside } from "./mineLayout.ts";
import { BELL, DEEP_STEP, DIAL, EDGE, LANDING, LINE, MARKS, MOUTH_STEP, POSTS, SHAFT, SIGNS, TIP, TREADLE, ShaftRun, along, blow, needle, SETTLE, onTreadle, under, type ShaftEvent, type Spot } from "./shift-approach-run.ts";

const DT = 0.05;
const run = (r: ShaftRun, secs: number, open: boolean, at: Spot[]) => {
  const ev: ShaftEvent[] = [];
  for (let t = 0; t < secs; t += DT) ev.push(...r.step(DT, open, at));
  return ev;
};
const mouth = { x: 0, z: -3 }, door = { x: 0, z: 4 }, hall = { x: 6, z: 50 }, by = { x: 0.5, z: 58 }, far = { x: 1, z: 50 }, below = { x: 3, z: 74 };

test("until Bram falls it is held down and dark, however close you come", () => {
  const r = new ShaftRun();
  assert.deepEqual(run(r, 20, false, [by]), []);
  assert.deepEqual([r.st, r.lift, r.lit, r.seal], ["sealed", 0, 0, 1]);
});

test("the way in: lamps ahead of you, three bells, then the fall, and a landing that stays put", () => {
  const r = new ShaftRun();
  assert.deepEqual(run(r, 3, true, [mouth]), []);
  assert.equal(r.st, "up");
  assert.deepEqual(run(r, 3, true, [door]), ["wake"], "the first lamps are lit as you come in");
  const mid = { x: 0, z: 30 };
  run(r, 6, true, [mid]);
  assert.ok(r.lit > along(mid.z) && r.lit < 1, "lit past you, not all the way");
  run(r, 6, true, [hall]);
  assert.deepEqual(run(r, SHAFT.tell - 0.3, true, [by]), ["bell", "bell", "bell"]);
  assert.equal(r.lift, 1, "nothing has moved while the bells ring");
  assert.deepEqual(run(r, 30, true, [by]), ["land"], "it falls once, not over and over");
  assert.ok(r.landed);
});

test("there is time to step out of the ring at a walk", () => {
  assert.ok(SHAFT.r / (SHAFT.tell + SHAFT.fall) < 1.6, "metres a second needed from its very middle");
});

test("turning back during the bells calls it off, and coming back rings them again", () => {
  const r = new ShaftRun();
  run(r, 1, true, [mouth]);
  assert.deepEqual(run(r, 1.2, true, [by]).filter((e) => e === "bell").length, 2);
  assert.deepEqual(run(r, 10, true, [far]).filter((e) => e !== "wake"), ["slack"]);
  assert.deepEqual([r.st, r.lift], ["up", 1]);
  assert.deepEqual(run(r, 4, true, [by]), ["bell", "bell", "bell", "land"]);
});

test("once everybody has gone, either way, it is hauled up and the lamps go out", () => {
  for (const off of [mouth, below]) {
    const r = new ShaftRun();
    run(r, 1, true, [mouth]);
    run(r, 6, true, [by]);
    assert.deepEqual(run(r, 8, true, [by, off]), [], "not while a friend is still beside it");
    assert.deepEqual(run(r, 8, true, [off]), ["haul", "ready"]);
    assert.deepEqual([r.st, r.lift], ["up", 1]);
    run(r, 8, true, [off]);
    assert.equal(r.lit, off === mouth ? 0 : 1);
  }
});

test("Bram falls while a friend is down here: the roots let go and it is hauled up", () => {
  const r = new ShaftRun();
  run(r, 2, false, [far]);
  const ev = run(r, 8, true, [far]);
  assert.deepEqual(ev.filter((e) => e !== "wake"), ["haul", "ready"]);
  assert.deepEqual([r.st, r.seal], ["up", 0]);
});

test("a reload finds it as Bram left it, and a fresh visit starts from the top", () => {
  const saved = new ShaftRun();
  saved.step(DT, true, [mouth]);
  assert.deepEqual([saved.st, saved.seal, saved.lift], ["up", 0, 1]);
  run(saved, 6, true, [by]);
  saved.leave();
  saved.step(DT, true, [mouth]);
  assert.deepEqual([saved.st, saved.lift, saved.lit], ["up", 1, 0]);
  saved.leave();
  assert.deepEqual(run(saved, 6, true, [by]), ["wake"], "loaded beside it, or a friend is: it is down already and falls on nobody");
  assert.equal(saved.st, "down");
  saved.leave();
  saved.step(DT, false, [mouth]);
  assert.deepEqual([saved.st, saved.seal], ["sealed", 1], "another world, where he still stands");
});

test("the blow is a warning: it never kills", () => {
  assert.deepEqual([100, 11, 10, 1, 0.4, 0].map(blow), [10, 10, 9, 0, 0, 0]);
  assert.ok(under({ x: LANDING.x + 2.4, z: LANDING.z }) && !under({ x: LANDING.x + 2.6, z: LANDING.z }));
});

test("the cage on the floor leaves the mine open and covers no ore", () => {
  assert.ok(mineInside(LANDING.x, LANDING.z));
  for (const s of SEAMS) if (s.zone === "mine") assert.ok(Math.hypot(s.x - LANDING.x, s.z - LANDING.z) > SHAFT.r, s.id);
  for (let z = LANDING.z - 3; z <= LANDING.z + 3; z += 0.25) {
    let free = 0, best = 0;
    for (let x = -14; x < 6; x += 0.1) {
      const ok = mineInside(x, z) && Math.hypot(x - LANDING.x, z - LANDING.z) > 1.1 + 0.4 && !SEAMS.some((s) => s.zone === "mine" && Math.hypot(s.x - x, s.z - z) < 1.3);
      free = ok ? free + 0.1 : 0;
      best = Math.max(best, free);
    }
    assert.ok(best > 1.4, `a way past at z ${z}: ${best.toFixed(1)} m of the middle ${mineCenter(z).toFixed(1)}`);
  }
});

test("the dial at the mouth stands clear of the rails and the ore, and its needle has two plain ends", () => {
  assert.ok(mineInside(DIAL.x + 1.6, DIAL.z) && mineInside(DIAL.x, DIAL.z + 1.6));
  assert.ok(DIAL.x - DIAL.r - (mineCenter(DIAL.z) - 1 + 0.8) > 1.6, "room to walk beside the rails");
  for (const s of SEAMS) if (s.zone === "mine") assert.ok(Math.hypot(s.x - DIAL.x, s.z - DIAL.z) > 1.6, s.id);
  assert.ok(needle(0) < -1.5 && needle(1) > 1.5 && needle(0.5) === 0);
});

test("the line on the floor is where turning back counts, and it is shown exactly while it matters", () => {
  const off = (p: Spot) => Math.hypot(p.x - LANDING.x, p.z - LANDING.z);
  for (const p of LINE) assert.ok(off(p) >= SHAFT.leave && off(p) < SHAFT.leave + 0.3 && mineInside(p.x, p.z), `${p.x},${p.z}`);
  for (const p of EDGE) assert.ok(off(p) > SHAFT.r, "behind the paint is clear of the blow");
  const r = new ShaftRun();
  run(r, 1, true, [mouth]);
  assert.equal(r.back, 0, "dull while it hangs");
  run(r, 1, true, [by]);
  assert.equal(r.back, 1, "bright while the bells ring");
  run(r, 4, true, [by]);
  assert.ok(r.back > 0.5, "and while it waits for you to go");
  // over the line, then the whole of it again, as often as you like
  for (let i = 0; i < 3; i++) {
    assert.deepEqual(run(r, 6, true, [{ x: LINE[5].x, z: LINE[5].z - 0.2 }]), ["haul", "ready"]);
    assert.equal(r.back, 0);
    assert.deepEqual(run(r, 4, true, [by]), ["bell", "bell", "bell", "land"]);
  }
});

test("posts and marker lamps are off the rails, off the ore, out of the ring and inside the mine", () => {
  for (const [p, solid] of [...POSTS.map((p) => [p, 0.2] as const), ...MARKS.map((p) => [p, 0.1] as const)]) {
    assert.ok(mineInside(p.x, p.z) && Math.hypot(p.x - LANDING.x, p.z - LANDING.z) > SHAFT.r + 1, `${p.x},${p.z}`);
    assert.ok(Math.abs(p.x - (mineCenter(p.z) - 1)) > 0.52 + 0.8 + solid, `rails at ${p.z}`);
    for (const s of SEAMS) if (s.zone === "mine") assert.ok(Math.hypot(s.x - p.x, s.z - p.z) > 1.3 + solid, `${s.id} from ${p.x.toFixed(1)},${p.z.toFixed(1)}`);
  }
  for (const p of POSTS) assert.ok(Math.abs(p.x + Math.cos(p.turn) * BELL.out - LANDING.x) < Math.abs(p.x - LANDING.x), "the arm reaches inwards");
  assert.ok(Math.abs(mineFloor(LANDING.x, LANDING.z + 2) - (mineFloor(LANDING.x, LANDING.z) - Math.tan(TIP) * 2)) < 0.01, "tipped as the floor is");
});

const plate = { x: TREADLE.x, z: TREADLE.z };
test("the treadle winds the cage up, for one or for two, and only while it is down", () => {
  const r = new ShaftRun();
  run(r, 1, true, [mouth]);
  assert.deepEqual(run(r, 6, true, [plate]).filter((e) => e !== "wake"), [], "nothing to wind while it hangs");
  assert.deepEqual(run(r, 4, true, [by]), ["bell", "bell", "bell", "land"]);
  assert.ok(r.wants);
  assert.deepEqual(run(r, SHAFT.press - 0.2, true, [plate]), [], "not by brushing past it");
  assert.deepEqual(run(r, 5, true, [plate]), ["haul", "wind", "ready", "clean"]);
  assert.equal(r.st, "up", "it stays up while you stand there");
  // a friend works it while you are still beside the cage: up it goes, and rings again for you
  run(r, 4, true, [by]);
  const ev = run(r, 8, true, [by, plate]);
  assert.deepEqual(ev, ["haul", "wind", "ready", "clean", "bell", "bell", "bell", "land"]);
  // and the friend still standing on it does not snatch the cage away again: that takes a fresh step
  assert.deepEqual(run(r, 10, true, [by, plate]), []);
  assert.ok(r.wants && r.stale);
  run(r, 0.6, true, [by, { ...plate, x: plate.x - 2 }]);
  assert.deepEqual(run(r, 1, true, [by, plate]), ["haul", "wind"]);
});

test("the gold is for a lift nobody was struck in, and burns until the bells ring again", () => {
  const r = new ShaftRun(), beneath = { x: LANDING.x, z: LANDING.z };
  run(r, 1, true, [mouth]);
  run(r, 4, true, [beneath]);
  assert.deepEqual(run(r, 5, true, [plate]), ["haul", "wind", "ready"], "somebody was under it");
  assert.equal(r.gold, Infinity);
  run(r, 4, true, [by]);
  assert.ok(run(r, 5, true, [plate]).includes("clean"));
  assert.ok(r.wave < 1 && r.gold < 2);
  run(r, SHAFT.wave, true, [door]);
  assert.ok(r.wave < 0, "it has run out past the mouth, and burns on for your walk back");
  run(r, 0.2, true, [by]);
  assert.equal(r.gold, Infinity);
  // walking away hauls it up as before, without the gold
  run(r, 4, true, [by]);
  assert.deepEqual(run(r, 8, true, [far]), ["haul", "ready"]);
});

test("the treadle and the signs: between the ring and the line, off the rails, off the ore", () => {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const p = { x: TREADLE.x + sx * (TREADLE.hx - 0.02), z: TREADLE.z + sz * (TREADLE.hz - 0.02) }, off = Math.hypot(p.x - LANDING.x, p.z - LANDING.z);
    assert.ok(onTreadle(p) && off > SHAFT.near && off < SHAFT.leave && mineInside(p.x, p.z), `${off}`);
  }
  for (const p of [...SIGNS, { x: TREADLE.x + TREADLE.post, z: TREADLE.z }]) {
    assert.ok(mineInside(p.x, p.z) && Math.abs(p.x - (mineCenter(p.z) - 1)) > 0.52 + 0.8 + 0.12, `rails at ${p.z}`);
    for (const s of SEAMS) if (s.zone === "mine") assert.ok(Math.hypot(s.x - p.x, s.z - p.z) > 1.4, `${s.id} from ${p.z}`);
  }
});

test("a friend who comes in late finds the line as the others have it", () => {
  const plate = { x: TREADLE.x, z: TREADLE.z };
  /** Ada plays it out alone; whoever joins at that moment is given her note, and from then on both see the same */
  const join = (ada: ShaftRun, at: Spot, note = true) => {
    const bel = new ShaftRun(), me = mouth, ev: ShaftEvent[] = [];
    for (let t = 0; t < 12; t += DT) {
      ev.push(...bel.step(DT, true, [me, at], [{ ...at, note: note ? ada.note : undefined }]));
      ada.step(DT, true, [at, me], [{ ...me, note: bel.note }]);
      if (note) assert.deepEqual([bel.st, bel.gold < Infinity, bel.wants], [ada.st, ada.gold < Infinity, ada.wants], `at ${t.toFixed(2)}`);
    }
    return { bel, ev };
  };
  const clean = () => {
    const r = new ShaftRun();
    run(r, 8, true, [mouth]);
    run(r, 6, true, [by]);
    assert.ok(run(r, 6, true, [plate]).includes("clean"));
    return r;
  };
  const gold = join(clean(), hall);
  assert.deepEqual(gold.ev, ["wake", "met"], "told once, and nothing is played through again");
  assert.ok(gold.bel.wave < 0 && gold.bel.lift === 1 && gold.bel.lit === 1, "burning the whole way, lamps and all");

  // struck as it fell: wound up again, but no gold, though she is still on the treadle
  const struck = new ShaftRun();
  run(struck, 8, true, [mouth]);
  run(struck, 6, true, [LANDING]);
  run(struck, 6, true, [plate]);
  const { bel } = join(struck, plate);
  assert.deepEqual([bel.st, bel.gold], ["up", Infinity]);
  // waiting beside it, out on the line where it might as well be up; and in the middle of the bells
  const waits = new ShaftRun();
  run(waits, 8, true, [mouth]);
  run(waits, 6, true, [by]);
  assert.equal(join(waits, { x: -2.5, z: 53.5 }).bel.st, "down");
  const rings = new ShaftRun();
  run(rings, 8, true, [mouth]);
  run(rings, 1, true, [by]);
  assert.deepEqual(join(rings, by).ev.filter((e) => e !== "wake"), ["bell", "land"], "the last bell, and the fall");

  // with no note to go by, a friend on the treadle under a hanging cage has wound it
  const guess = join(clean(), plate, false);
  assert.ok(guess.ev.includes("met") && guess.bel.gold < Infinity);
  assert.ok(!join(clean(), hall, false).ev.includes("met"));

  // word of the friend comes a second after you do; one who is only now walking up to the treadle has wound nothing
  const slow = new ShaftRun(), at = (p: Spot) => slow.step(DT, true, [mouth, p], [p]);
  run(slow, 1, true, [mouth]);
  assert.deepEqual(at(plate), ["wake", "met"]);
  const beside = new ShaftRun();
  run(beside, 1, true, [mouth]);
  for (let t = 0; t < 5; t += DT) assert.ok(!beside.step(DT, true, [mouth, by], [by]).includes("bell"));
  assert.equal(beside.st, "down", "it does not fall a second time for you");
  const walks = new ShaftRun();
  walks.step(DT, true, [mouth, hall], [hall]);
  assert.ok(!walks.step(DT, true, [mouth, plate], [plate]).includes("met") && walks.gold === Infinity);
});

test("a note is only taken when it is one, when you are new, and when Bram has fallen", () => {
  for (const note of [undefined, null, "9", NaN, -1, 0, 7, 15, 9.5, 1e9, {}]) {
    const r = new ShaftRun();
    r.step(DT, true, [mouth, hall], [{ ...hall, note }]);
    assert.deepEqual([r.st, r.gold], ["up", Infinity], String(note));
  }
  const r = new ShaftRun();
  run(r, 2, false, [mouth]);
  r.step(DT, false, [mouth, hall], [{ ...hall, note: 9 }]);
  assert.deepEqual([r.st, r.gold, r.note], ["sealed", Infinity, undefined]);
  const old = new ShaftRun();
  run(old, SETTLE + 1, true, [mouth]);
  old.step(DT, true, [mouth, hall], [{ ...hall, note: 9 }]);
  assert.equal(old.gold, Infinity, "you were here first");
  assert.ok(Number.isInteger(old.note));
  old.leave();
  assert.equal(old.note, undefined);
});

test("the lift is ridden up: whoever is in the cage takes it with them, for no gold, and it comes down on nobody", () => {
  const r = new ShaftRun(), friend = new ShaftRun(), rider = { ...LANDING };
  for (const q of [r, friend]) run(q, 12, true, [by]);
  assert.equal(r.st, "down");
  assert.deepEqual(run(r, SHAFT.board - 0.1, true, [rider]), [], "a moment to step in");
  let t = 0;
  for (; r.lift < 0.9; t += DT) for (const q of [r, friend]) q.step(DT, true, [rider]);
  assert.ok(t < SHAFT.rise, "out before the top");
  // the friend hears of it a little late: the rider is still high in the cage as it gets there
  const late = [...run(friend, 0.5, true, [{ ...LANDING, up: 1 }]), ...run(friend, 4, true, [mouth])];
  assert.deepEqual(late.filter((e) => e !== "ready"), [], "and it is not let down again for them");
  assert.deepEqual(run(r, 4, true, [{ x: MOUTH_STEP.x, z: MOUTH_STEP.z }]), ["ready"], "no gold for a ride");
  assert.deepEqual([r.st, friend.st], ["up", "up"]);
});

test("and down: let down gently with its rider, who steps out in front of it", () => {
  const r = new ShaftRun(), at = { x: MOUTH_STEP.x, z: MOUTH_STEP.z };
  run(r, 8, true, [at]);
  assert.equal(r.st, "up");
  const ev = run(r, SHAFT.lower + 0.1, true, [{ ...LANDING, up: 1 }]);
  assert.ok(!ev.includes("bell") && !ev.includes("land") && ev.includes("set"), "no bells and no fall: " + ev);
  assert.deepEqual([r.st, r.lift], ["down", 0]);
  assert.deepEqual(run(r, 5, true, [{ ...DEEP_STEP }]), [], "it waits, as it does for anyone standing by");
  assert.equal(r.st, "down");
  assert.ok(Math.hypot(DEEP_STEP.x - LANDING.x, DEEP_STEP.z - LANDING.z) > 1.1 + 0.42, "clear of the cage");
  for (const s of [DEEP_STEP, MOUTH_STEP]) assert.ok(mineInside(s.x, s.z), "on the mine's floor");
  assert.ok(Math.hypot(MOUTH_STEP.x - DIAL.x, MOUTH_STEP.z - DIAL.z) < 2.6 && Math.hypot(MOUTH_STEP.x - DIAL.x, MOUTH_STEP.z - DIAL.z) > 0.9, "beside the dial");
  // somebody under a hanging cage, on their own feet, still has the bells to run from
  const s = new ShaftRun();
  run(s, 8, true, [at]);
  assert.deepEqual(run(s, 1, true, [{ ...LANDING }]).filter((e) => e !== "wake"), ["bell", "bell"]);
});

test("a friend who sees the ride begin late has the cage catch up with its rider, both ways", () => {
  for (const down of [false, true]) {
    const mine = new ShaftRun(), theirs = new ShaftRun(), at = { x: MOUTH_STEP.x, z: MOUTH_STEP.z };
    for (const q of [mine, theirs]) run(q, 12, true, [down ? at : by]);
    const me = () => ({ ...LANDING, up: down ? 1 : 0 });
    run(mine, (down ? 0 : SHAFT.board) + 0.4, true, [me()]);
    if (!down) run(theirs, SHAFT.board, true, [{ ...LANDING, up: 0 }]);
    let gap = 0;
    for (let t = 0; t < 1.9; t += DT) {
      mine.step(DT, true, [me()]);
      theirs.step(DT, true, [{ ...LANDING, up: mine.lift }]);
      if (t > 1) gap = Math.max(gap, Math.abs(mine.lift - theirs.lift));
    }
    assert.ok(gap < 0.12, `${down ? "down" : "up"}: ${gap.toFixed(2)} of the shaft apart`);
  }
});
