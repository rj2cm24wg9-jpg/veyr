import assert from "node:assert/strict";
import test from "node:test";
import { SEAMS, mineCenter } from "../data/mining.ts";
import { mineFloor, mineInside } from "./mineLayout.ts";
import { SHIFT, CRANKS as FIGHT } from "../play/bosses/shift-below.ts";
import { BELL, Blows, CRANKS, DEEP_STEP, DIAL, EDGE, LANDING, LINE, MARKS, MOUTH_STEP, POSTS, SHAFT, SIGNS, TIP, TREADLE, ShaftRun, along, blow, needle, SETTLE, onTreadle, strikes, under, type ShaftEvent, type Spot } from "./shift-approach-run.ts";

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

test("the way in: lamps ahead of you, three bells, then the fall, and round again until it has fallen three times", () => {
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
  const round: ShaftEvent[] = ["haul", "ready", "bell", "bell", "bell", "land"];
  assert.deepEqual(run(r, 60, true, [by]), ["land", ...round, ...round], "the same each time, and not for ever");
  assert.equal(SHAFT.falls, 3);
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
    run(r, 30, true, [by, off]);
    assert.deepEqual(run(r, 30, true, [by, off]), [], "once it rests, not while a friend is still beside it");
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
  assert.deepEqual(run(saved, 5, true, [by]), ["wake"], "loaded beside it, or a friend is: it is down already and falls on nobody");
  assert.equal(saved.st, "down");
  assert.deepEqual(run(saved, 7, true, [by]), ["haul", "ready", "bell", "bell", "bell", "land"], "and the bells come before its first fall");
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
  join(waits, { x: -2.5, z: 53.5 }); // while it still keeps time: the same for both, all the way round
  run(waits, 40, true, [by]);
  assert.equal(join(waits, { x: -2.5, z: 53.5 }).bel.st, "down");
  const rings = new ShaftRun();
  run(rings, 8, true, [mouth]);
  run(rings, 1, true, [by]);
  assert.deepEqual(join(rings, by).ev.filter((e) => e !== "wake"), ["bell", "land", "haul", "ready", "bell", "bell"], "the last bell, and the fall, and round again in step");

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

const west = { x: LANDING.x - 3, z: LANDING.z }, east = { x: LANDING.x + 3, z: LANDING.z };
/** At a walk from one place to the next, round the cage where it stands in the way. */
const walk = (r: ShaftRun, from: Spot, to: Spot, id = "me", speed = 3, others: Spot[] = []) => {
  const ev: ShaftEvent[] = [], n = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / (speed * DT));
  for (let i = 0; i <= n; i++) {
    const p = { x: from.x + ((to.x - from.x) * i) / n, z: from.z + ((to.z - from.z) * i) / n, id }, off = Math.hypot(p.x - LANDING.x, p.z - LANDING.z);
    if (off < 1.5) p.z = LANDING.z - Math.sqrt(1.5 ** 2 - (p.x - LANDING.x) ** 2);
    ev.push(...r.step(DT, true, [p, ...others]));
  }
  return ev;
};
const ready = (at: Spot, id = "me") => {
  const r = new ShaftRun();
  run(r, 1, true, [mouth]);
  assert.deepEqual(run(r, SHAFT.tell + SHAFT.fall + 0.2, true, [{ ...at, id }]).filter((e) => e !== "wake"), ["bell", "bell", "bell", "land"]);
  return r;
};

test("the time to cross in: whole as it lands, gone as the bells ring, and long enough at a walk", () => {
  const r = ready(west);
  let was = r.window, open = 0;
  assert.ok(was > 0.95);
  for (; r.window > 0; open += DT) {
    r.step(DT, true, [{ ...west, id: "me" }]);
    assert.ok(r.window < was && r.warn === 0, "only ever less, and never while the red is up");
    was = r.window;
  }
  assert.ok(Math.abs(open - SHAFT.rest - SHAFT.rise) < 0.3, String(open));
  assert.ok((Math.PI * SHAFT.r) / open < 1.6, "metres a second, all the way round the cage");
  run(r, 0.1, true, [{ ...west, id: "me" }]);
  assert.equal(r.st, "tell", "then the bells");
});

test("a crossing: from one side to the other between the bells, once it has been seen to fall; then it rests", () => {
  const r = ready(west);
  assert.deepEqual(walk(r, west, east), ["cross"]);
  assert.equal(r.crosser, "me");
  assert.deepEqual([r.window, r.wants], [0, true], "nothing more to time, and the treadle waits");
  assert.deepEqual(run(r, 30, true, [{ ...east, id: "me" }]), [], "it stays down");
  // away over the line and back: it keeps time again
  run(r, 8, true, [far]);
  assert.deepEqual(run(r, 11.4, true, [{ ...west, id: "me" }]), ["bell", "bell", "bell", "land", "haul", "ready"]);

  const rising = ready(west);
  run(rising, SHAFT.rest + 0.2, true, [{ ...west, id: "me" }]);
  assert.equal(rising.st, "rise");
  assert.ok(walk(rising, west, east).includes("cross"), "under it as it goes up");
  assert.deepEqual(run(rising, 30, true, [{ ...east, id: "me" }]), ["ready", "bell", "bell", "bell", "land"], "once more, and then it rests");
});

test("the treadle takes hold of a cage that is already going up by itself", () => {
  const r = ready(west);
  run(r, SHAFT.rest + 0.3, true, [{ ...west, id: "me" }]);
  assert.equal(r.st, "rise");
  assert.deepEqual(run(r, 6, true, [{ ...plate, id: "me" }]), ["wind", "ready", "clean"], "gold, and no more bells");
  // trodden down before it even fell: it is not snatched away as it lands, and goes up in its own time as theirs
  const early = new ShaftRun();
  run(early, 1, true, [mouth]);
  run(early, 1, true, [{ ...west, id: "me" }]);
  assert.deepEqual(run(early, 14, true, [{ ...plate, id: "me" }]), ["bell", "land", "haul", "wind", "ready", "clean"]);
});

test("no crossing: in and out at one side, struck on the way, before it has been seen to fall, or carried", () => {
  const back = ready(west);
  assert.ok(!walk(back, west, { x: west.x + 1.2, z: west.z }).includes("cross"));
  assert.ok(!walk(back, { x: west.x + 1.2, z: west.z }, west).includes("cross"));
  assert.ok(back.window > 0, "it keeps time");

  const hit = ready(west), under = { x: LANDING.x - 1.6, z: LANDING.z, id: "me" };
  run(hit, SHAFT.rest + SHAFT.rise + SHAFT.tell + SHAFT.fall + 0.3, true, [under]);
  assert.equal(hit.st, "down");
  assert.ok(!walk(hit, under, east).includes("cross"), "struck");
  assert.ok(walk(hit, east, west).includes("cross"), "but the next one counts");

  const early = new ShaftRun();
  run(early, 1, true, [mouth]);
  assert.ok(!walk(early, west, east, "me", 6).includes("cross"), "straight over at the first bell");

  const rides = ready(west);
  for (const p of [LANDING, LANDING, MOUTH_STEP]) assert.ok(!run(rides, 0.2, true, [{ ...p, id: "me" }]).includes("cross"));
});

test("two together: each is timed for themselves, and one crossing brings it to rest for both", () => {
  const ada = ready(west), bel = ready(west), wait = { ...west, id: "bel" };
  for (const r of [ada, bel]) {
    assert.deepEqual(walk(r, west, east, "ada", 3, [wait]), ["cross"]);
    assert.equal(r.crosser, "ada");
    assert.deepEqual(run(r, 20, true, [wait, { ...east, id: "ada" }]), []);
  }
  // and whoever comes late takes it from the note, as it stands
  const late = new ShaftRun();
  late.step(DT, true, [mouth, west], [{ ...west, note: ada.note }]);
  assert.equal(late.window, 0);
  const keeps = ready(west);
  run(keeps, SETTLE - 2, true, [{ ...west, id: "ada" }]);
  const joins = new ShaftRun();
  joins.step(DT, true, [mouth, west], [{ ...west, note: keeps.note }]);
  assert.ok(keeps.window > 0 && Math.abs(joins.window - keeps.window) < 0.03);
});

test("it can be learnt from behind the line: once it has begun, it goes round for whoever stands back and watches", () => {
  const r = ready(west), watch = { x: LANDING.x, z: LANDING.z - (SHAFT.near + SHAFT.leave) / 2, id: "me" };
  assert.deepEqual(run(r, 11.8, true, [watch]), ["haul", "ready", "bell", "bell", "bell", "land"]);
});

test("the cranks are the fight's own, in the same places, and do what they do there", () => {
  assert.deepEqual(CRANKS, FIGHT);
  assert.deepEqual([SHAFT.crank.r, SHAFT.crank.hold, SHAFT.crank.pin], [SHIFT.crank.r, SHIFT.crank.hold, SHIFT.crank.pin]);
  for (const c of CRANKS) {
    assert.ok(mineInside(c.x, c.z) && !under(c) && Math.hypot(c.x - LANDING.x, c.z - LANDING.z) < SHAFT.near, "in reach, out of the red");
    for (const s of SEAMS) if (s.zone === "mine") assert.ok(Math.hypot(s.x - c.x, s.z - c.z) > 1.2, s.id);
    for (const p of [...POSTS, DEEP_STEP, ...MARKS]) assert.ok(Math.hypot(p.x - c.x, p.z - c.z) > 2, "clear of what stands there");
  }
});

test("a crank pins the cage while the bells ring, from either side, and then they ring again", () => {
  for (const c of CRANKS) {
    const r = new ShaftRun(), me = { ...c, id: "me" };
    run(r, 1, true, [mouth]);
    const ev = run(r, 1.6, true, [me]);
    assert.ok(ev.includes("pin") && !ev.includes("land"), ev.join());
    assert.deepEqual([r.st, r.lift, r.warn], ["up", 1, 0]);
    let open = 0;
    const quiet: ShaftEvent[] = [];
    for (; r.window > 0; open += DT) quiet.push(...r.step(DT, true, [{ ...west, id: "me" }]));
    assert.deepEqual(quiet, ["bell"], "not a sound until it is over");
    assert.ok(Math.abs(open + 0.5 - SHAFT.crank.pin) < 1, String(open));
    assert.deepEqual(run(r, SHAFT.tell + 0.3, true, [{ ...west, id: "me" }]), ["bell", "bell", "land"], "nobody at the crank: it comes down");
  }
});

test("a crank does nothing to a cage on the floor, nor by brushing past; begun as it rises, it is pinned at the top", () => {
  const r = ready(west), at = { ...CRANKS[0], id: "me" };
  run(r, 3, true, [at]);
  assert.deepEqual([r.st, ...r.turned], ["down", 0, 0]);
  assert.deepEqual(run(r, 6, true, [at]), ["haul", "ready", "pin"]);
  const by2 = new ShaftRun();
  run(by2, 1, true, [mouth]);
  assert.ok(!run(by2, SHAFT.crank.hold - 0.2, true, [at]).includes("pin"));
  assert.ok(run(by2, 3, true, [{ ...west, id: "me" }]).includes("land"));
});

test("one holds the crank and the other walks straight under it: the same for both, and for whoever comes late", () => {
  const ada = new ShaftRun(), bel = new ShaftRun(), holds = { ...CRANKS[1], id: "ada" };
  const before = { x: LANDING.x, z: LANDING.z - 3.2 }, beyond = { x: LANDING.x, z: LANDING.z + 3.2 };
  for (const r of [ada, bel]) {
    run(r, 1, true, [mouth]);
    assert.ok(run(r, 1.6, true, [holds, { ...before, id: "bel" }]).includes("pin"));
    const ev: ShaftEvent[] = [];
    for (let z = before.z; z < beyond.z; z += 0.15) ev.push(...r.step(DT, true, [holds, { x: LANDING.x, z, id: "bel" }]));
    assert.deepEqual(ev, ["cross"], "through the middle, too");
    assert.equal(r.crosser, "bel");
  }
  const late = new ShaftRun();
  run(ada, SETTLE - 3, true, [holds]);
  assert.ok(ada.pinned > 0);
  late.step(DT, true, [mouth, holds], [{ ...holds, note: ada.note }]);
  assert.ok(late.st === "up" && Math.abs(late.pinned - ada.pinned) < 0.13);
  late.leave();
  late.step(DT, true, [mouth]);
  assert.equal(late.pinned, 0);
  // the roots take it back, pinned or not
  ada.step(DT, false, [holds]);
  ada.step(DT, false, [holds]);
  assert.deepEqual([ada.st, ada.pinned], ["sealed", 0]);
});

const front = { x: LANDING.x, z: LANDING.z - 1.55, yaw: 0 }, back = { x: LANDING.x + 0.3, z: LANDING.z + 1.6, yaw: Math.PI };
test("the axle is open as it lands and for as long as in the fight, and at no other time", () => {
  assert.equal(SHAFT.axle.open, SHIFT.jam);
  const r = ready(west);
  assert.ok(r.axle > 0.9);
  let open = 0;
  for (; r.axle > 0; open += DT) {
    r.step(DT, true, [{ ...west, id: "me" }]);
    assert.equal(r.warn, 0, "never while the red is up");
  }
  assert.ok(Math.abs(open - SHAFT.axle.open) < 0.3);
  assert.ok(r.window > 0.6, "and there is time and to spare to walk out again");
  assert.ok((SHAFT.r + 0.5) / (r.window * (SHAFT.rest + SHAFT.rise)) < 1);
  // let down with a rider, found lying there, or hauled up at once: nothing has jammed
  const rides = new ShaftRun();
  run(rides, 8, true, [mouth]);
  assert.ok(run(rides, SHAFT.lower + 0.1, true, [{ ...LANDING, up: 1 }]).includes("set") && rides.axle === 0);
  const found = new ShaftRun();
  found.step(DT, true, [by]);
  assert.deepEqual([found.st, found.axle], ["down", 0]);
  const wound = ready(west);
  run(wound, 0.6, true, [{ ...plate, id: "me" }]);
  assert.deepEqual([wound.st, wound.axle], ["rise", 0]);
});

test("a blow tells from either end of the axle, turned to it, as the blade gets there", () => {
  for (const p of [front, back]) assert.ok(strikes(p) && under(p), "in the red, which is why it is timed");
  for (const p of [{ ...front, yaw: Math.PI }, { ...front, z: front.z - 1 }, { x: LANDING.x + 1.6, z: LANDING.z, yaw: -Math.PI / 2 }]) assert.ok(!strikes(p));
  const b = new Blows(), go = (action: string, secs: number, axle: number, at = front, landed = true) => {
    const got: string[] = [];
    for (let t = 0; t < secs; t += DT) { const q = b.step(DT, { ...at, action }, axle, landed); if (q) got.push(q); }
    return got;
  };
  assert.deepEqual(go("light1", 0.1, 1), [], "not at the start of the swing");
  assert.deepEqual(go("light1", 0.4, 1), ["true"], "once for each");
  assert.deepEqual([...go("light2", 0.4, 0.5), ...go("light3", 0.5, 0.1)], ["true", "true"]);
  assert.equal(b.n, SHAFT.axle.need, "three in a row fit in one opening");
  assert.deepEqual(go("none", 0.2, 1), []);
  assert.deepEqual(go("heavy", 0.6, 0), ["shut"]);
  assert.deepEqual([...go("none", 0.1, 1), ...go("dodge", 0.5, 1), ...go("gather", 0.5, 1)], [], "only a weapon's swing");
  assert.deepEqual([...go("light1", 0.1, 1), ...go("none", 0.5, 1)], [], "broken off");
  assert.deepEqual(go("light1", 0.5, 1, { ...front, yaw: 2 }), []);
  assert.deepEqual([...go("none", 0.1, 1), ...go("light1", 0.5, 0, front, false)], [], "hanging, there is nothing there to strike");
  assert.equal(b.n, 3);
  assert.equal(b.step(DT, null, 1, true), null);
  b.leave();
  assert.equal(b.n, 0);
});

test("struck loose, it leaps, gives you time to get out of the red, and slams down: clear of it, gold; caught, and you may try again", () => {
  const out = { x: LANDING.x, z: LANDING.z - SHAFT.r - 0.4 };
  const strike = () => { const r = ready(west); assert.ok(r.loosen()); return r; };
  const r = strike();
  assert.ok(!r.loosen(), "once");
  let last = 0, top = 0;
  const ev: ShaftEvent[] = [];
  // from where you strike to outside the red, at a walk
  for (let t = 0, z: number = front.z; t < SHAFT.loose.tell + SHAFT.loose.drop + 0.1; t += DT) {
    ev.push(...r.step(DT, true, [{ x: LANDING.x, z: (z = Math.max(out.z, z - 3 * DT)), id: "me" }]));
    if (r.st !== "loose") continue;
    assert.ok(r.warn >= last && r.landed && !r.wants && r.axle === 0 && r.window === 0 && r.note === undefined);
    last = r.warn;
    top = Math.max(top, r.lift);
  }
  assert.deepEqual(ev, ["slam", "freed"]);
  assert.ok(last === 1 && top === SHAFT.loose.hop);
  assert.deepEqual([r.st, r.lift, r.gold < 1, r.wants], ["down", 0, true, true]);
  assert.deepEqual(run(r, 20, true, [{ ...out, id: "me" }]), [], "that was its last: it rests");
  assert.ok(run(r, 4.5, true, [{ ...plate, id: "me" }]).includes("clean"), "and the treadle winds it as ever");
  const hit = strike();
  assert.deepEqual(run(hit, 2, true, [{ ...front, id: "me" }]), ["slam"]);
  assert.equal(hit.gold, Infinity);
  assert.ok(run(hit, 14, true, [{ ...out, id: "me" }]).includes("land"), "it comes again");
  // through under it to the far side is out of its way, not a crossing
  const past = strike(), went: ShaftEvent[] = [];
  for (let t = 0; t < 2; t += DT) went.push(...past.step(DT, true, [{ x: LANDING.x, z: Math.min(LANDING.z + 3, front.z + t * 4), id: "me" }]));
  assert.deepEqual(went, ["slam", "freed"]);
  // hanging, let down, or found lying there, there is nothing to break; and the roots take it back
  const idle = new ShaftRun();
  idle.step(DT, true, [by]);
  assert.ok(!idle.loosen());
  const shut = strike();
  run(shut, 0.2, false, [front]);
  assert.deepEqual([shut.st, shut.lift], ["sealed", 0]);
});

test("however often you are caught or miss, there is a way to have it fall again, and it can be struck then", () => {
  const out = { x: LANDING.x, z: LANDING.z - SHAFT.r - 0.4, id: "me" };
  const r = ready(west);
  assert.ok(r.loosen());
  run(r, 2, true, [{ ...front, id: "me" }]);
  assert.ok(!r.rests && r.window > 0, "caught: it comes again of itself");
  for (let n = 0; n < 4 && !r.rests; n++) assert.ok(run(r, 12, true, [out]).includes("land"));
  assert.ok(r.rests, "after enough of them it stays down");
  assert.deepEqual(run(r, 15, true, [out]), []);
  assert.ok(run(r, SHAFT.rise + 1, true, [{ ...plate, id: "me" }]).includes("wind"));
  assert.ok(!r.rests);
  const ev: ShaftEvent[] = [];
  for (let t = 0; t < 6 && !ev.includes("land"); t += DT) ev.push(...r.step(DT, true, [out]));
  assert.ok(ev.includes("land") && r.axle > 0.9 && r.loosen());
});
