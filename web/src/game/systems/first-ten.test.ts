import { test } from "node:test";
import assert from "node:assert/strict";
import { QUESTS } from "../data/quests.ts";
import { BOARD, REACH, canRead, sightBoard } from "../world/noticeboard-sight.ts";
import { starterBeat } from "./starter.ts";
import { FIRST_TEN, boardTally, firstTen, type BoardView } from "./first-ten.ts";

const view = (journal: Partial<BoardView["journal"][number]>[] = [], level = 1, bag: Record<string, number> = {}, solo = true) =>
  firstTen({ journal: journal.map((j) => ({ id: "", done: false, tracked: false, stepN: 1, progress: "", ...j })), level, solo, count: (id) => bag[id] ?? 0 });
const states = (n: ReturnType<typeof view>) => Object.fromEntries(n.map((x) => [x.id, x.state]));
const DONE = (id: string) => ({ id, done: true });

test("a newcomer is led to Tanic, and told what everything else waits for", () => {
  const n = view();
  assert.deepEqual(states(n), { q_bell: "now", q_wolves: "later", q_mara: "later", q_cookie: "later", q_penn: "open", q_bridge_timber: "later" });
  assert.equal(n[0].steps[0].text, "Speak to Tanic");
  assert.equal(n[0].steps[0].state, "now");
  assert.equal(n[1].gate, "After Tanic's work");
});

test("the knife step lists what is still to gather", () => {
  const [bell] = view([{ id: "q_bell", stepN: 2 }], 1, { mat_flint: 5 });
  assert.deepEqual(bell.steps.map((s) => s.state), ["done", "now", "next"]);
  assert.deepEqual(bell.needs.map((i) => [i.id, i.have, i.n]), [["mat_flint", 2, 2], ["mat_wood", 0, 1]]);
  assert.deepEqual(view([{ id: "q_bell", stepN: 3 }])[0].needs, []);
});

test("one notice leads at a time, in the order the work is best done", () => {
  const after = view([DONE("q_bell"), { id: "q_cookie", tracked: true }]);
  assert.deepEqual(states(after), { q_bell: "done", q_wolves: "now", q_mara: "later", q_cookie: "open", q_penn: "open", q_bridge_timber: "later" });
  assert.deepEqual([after[3].taken, after[3].begun], [true, false], "the castle road opens by itself; it is not under way yet");
  assert.equal(after[1].steps[0].text, "Speak to Sera");
  assert.equal(after[2].gate, "When you reach level 2");
  const hunting = view([DONE("q_bell"), { id: "q_wolves", progress: "2/5" }], 2);
  assert.deepEqual(hunting[1].steps.map((s) => [s.state, s.progress]), [["done", ""], ["now", "2/5"], ["next", ""]]);
  assert.equal(hunting[2].state, "open");
  for (let k = 0; k <= FIRST_TEN.length; k++) {
    const n = view(FIRST_TEN.slice(0, k).map(DONE), 9);
    assert.equal(n.filter((x) => x.state === "now").length, k < FIRST_TEN.length ? 1 : 0);
    assert.deepEqual(boardTally(n), { done: k, of: 6 });
  }
});

test("after the wolves the board leads where the objective line does: a pick first, then Mara", () => {
  const done = [DONE("q_bell"), DONE("q_wolves")], quest = Object.fromEntries(["q_bell", "q_wolves"].map((id) => [id, { s: 0, b: 0, done: true }]));
  const bag: Record<string, number> = { mat_flint: 1 }, count = (id: string) => bag[id] ?? 0;
  const beat = () => starterBeat(quest as never, { level: 3, zone: "over", count, content: {} } as never);
  const mara = view(done, 3, bag)[2];
  assert.deepEqual([mara.id, mara.state, beat()?.id], ["q_mara", "now", "pick"]);
  assert.deepEqual(mara.steps.map((s) => [s.text, s.state]), [["Make a Stone Pick", "now"], ["Speak to Mara", "next"], ["Bring Mara four copper", "next"]]);
  assert.deepEqual(mara.needs.map((n) => `${n.name} ${n.have}/${n.n}`), ["Flint 1/3", "Wood 0/2", "Fibre 0/1"]);
  bag.wpn_stone_pick = 1;
  assert.deepEqual([view(done, 3, bag)[2].steps[0].text, beat()?.id], ["Speak to Mara", "mara"]);
  const lost = view([...done, { id: "q_mara", progress: "0/4" }], 3)[2]; // the pick sold with the work taken
  assert.deepEqual(lost.steps.map((s) => s.state), ["done", "now", "next"]);
});

test("after Mara the board and the objective line both ask for the sword, then both send you to the castle", () => {
  const done = ["q_bell", "q_wolves", "q_mara"].map(DONE), road = { id: "q_cookie", tracked: true };
  const bag: Record<string, number> = { wpn_stone_pick: 1, mat_copper: 2 };
  const [, , , cookie, penn] = view([...done, road], 3, bag);
  assert.deepEqual([cookie.id, cookie.state, penn.state], ["q_cookie", "now", "open"]);
  assert.deepEqual(cookie.steps.slice(0, 2).map((s) => [s.text, s.state]), [["Make a Copper Sword", "now"], ["Find Cookie's Castle", "next"]]);
  assert.deepEqual(cookie.needs.map((n) => `${n.name} ${n.have}/${n.n}`), ["Copper 2/5", "Wood 0/1", "Flint 0/1"]);
  assert.equal(view([...done, road], 3, { mat_copper: 2 })[3].steps[0].text, "Make a Stone Pick", "the pick was sold");
  bag.wpn_copper_sword = 1;
  assert.deepEqual([view([...done, road], 3, bag)[3].steps[0].text, view([...done, road], 3, bag)[3].state], ["Find Cookie's Castle", "now"]);
  assert.equal(view([...done, road], 5)[3].steps[0].text, "Find Cookie's Castle", "past the guidance the road is simply open");
});

test("a shared world's board leaves out work its giver would not offer there, unless it is already in hand", () => {
  const ids = (n: ReturnType<typeof view>) => n.map((x) => x.id);
  assert.ok(ids(view([DONE("q_bell")], 3)).includes("q_bridge_timber"));
  const shared = view([DONE("q_bell")], 3, {}, false);
  assert.ok(!ids(shared).includes("q_bridge_timber")); assert.equal(boardTally(shared).of, 5);
  assert.ok(ids(view([DONE("q_bell"), { id: "q_bridge_timber" }], 3, {}, false)).includes("q_bridge_timber"));
});

test("notices say what the quests say", () => {
  for (const n of view()) {
    const q = QUESTS.find((x) => x.id === n.id)!;
    assert.ok(q && n.title === q.name && n.pay.startsWith(`${q.rewards.xp} XP`));
    assert.deepEqual(n.steps.slice(-q.steps.length).map((s) => s.text), q.steps.map((s) => s.text));
    assert.equal(n.giver.toLowerCase().endsWith(q.giver), true, `${n.id} is signed by its giver`);
  }
});

test("the board can be read only when standing up to it and looking at it", () => {
  /** the eye `back` metres south of the board, looking north turned by `yaw` */
  const look = (back: number, yaw = 0, side = 0) => {
    const m = new Array(16).fill(0);
    m[8] = -Math.sin(yaw); m[10] = -Math.cos(yaw); m[12] = BOARD.x + side; m[14] = BOARD.z - back;
    sightBoard(m, 1000);
  };
  look(7); assert.ok(canRead(REACH.wide, 1100)); assert.ok(!canRead(REACH.first, 1100), "first person: too far");
  look(2.5); assert.ok(canRead(REACH.first, 1100));
  look(8.9); assert.ok(!canRead(REACH.wide, 1100)); assert.ok(canRead(REACH.tall, 1100), "an upright phone's camera stands further back");
  look(12); assert.ok(!canRead(REACH.wide, 1100), "too far");
  look(7, Math.PI); assert.ok(!canRead(REACH.wide, 1100), "behind the eye");
  look(7, 0, 4); assert.ok(!canRead(REACH.wide, 1100), "off to the side");
  look(7); assert.ok(!canRead(REACH.wide, 3000), "not drawn lately");
});
