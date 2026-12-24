import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { MINE_ENTRANCE } from "../data/mining.ts";
import { PORTALS } from "../data/zones.ts";
import { distToPolyline } from "../engine/noise.ts";
import { PATH_EAST, PATH_MAIN, PATH_SHRINE, VILLAGE } from "../world/layout.ts";
import { FORK } from "./bramRoad.ts";
import { ANSWERS, AT_MOUTH, COME, KINGSROAD, KNOCKS, LAST, QUARRY_TRACK, TAPPED, advance, answered, atMouth, gutter, kingdomLeg, kingdomRoute, listening, nextOn, onwardLine, overLeg, overRoute, readStage, turning } from "./onward.ts";

const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

test("the first lantern is ahead of whoever comes back from Bram, and its board points south", () => {
  const { posts, boards } = overLeg(), back = PATH_SHRINE[8], out = { x: FORK.x - back[0], z: FORK.z - back[1] };
  assert.ok(far(posts[0], FORK) < 5);
  assert.ok((posts[0].x - FORK.x) * out.x + (posts[0].z - FORK.z) * out.z > 0, "beyond the turning, not behind them");
  const b = boards[0];
  assert.equal(b.post, 0);
  assert.ok(-Math.sin(b.yaw) < -0.9, "its point goes to -z");
});

test("the lanterns stand beside the roads, outside the village, off the bridge and clear of the gate", () => {
  for (const p of overLeg().posts.slice(1)) {
    const off = Math.min(distToPolyline(p.x, p.z, PATH_MAIN), distToPolyline(p.x, p.z, PATH_EAST));
    assert.ok(off > 2 && off < 4.8, `${off}`);
    assert.ok(far(p, VILLAGE) > VILLAGE.r + 4, "the village keeps its own");
    assert.ok(p.x < 72 || p.x > 112, `${p.x}`);
  }
});

test("no gap a player could lose them in, but for the village, the bridge and the town", () => {
  // between the last before each of those and the first after: the village, the bridge and gate together, and the walk through town
  const wide = (route: { x: number; z: number }[]) => route.slice(1).map((p, i) => far(p, route[i])).filter((d) => d > 21);
  assert.equal(wide(overRoute()).length, 3);
  assert.equal(wide(kingdomRoute()).length, 2);
  for (const d of [...wide(overRoute()), ...wide(kingdomRoute())]) assert.ok(d < 54, `${d}`);
  const { posts } = kingdomLeg();
  assert.ok(far(posts.at(-1)!, MINE_ENTRANCE) < 10, "the last is in sight of the mouth");
  assert.ok(far(posts.at(-1 - AT_MOUTH)!, posts.at(-AT_MOUTH)!) < 17);
});

test("the kingdom's roads are the ones the kingdom lays", () => {
  const src = readFileSync(new URL("../world/zones/kingdom.ts", import.meta.url), "utf8");
  for (const [name, path] of [["KINGSROAD", KINGSROAD], ["QUARRY_TRACK", QUARRY_TRACK]] as const) {
    const laid = JSON.parse(src.match(new RegExp(`const ${name} = smoothPath\\((\\[\\[.*?\\]\\])\\)`))![1]);
    assert.deepEqual(path, laid);
  }
});

test("following the objective from the grove leads along the lanterns to each door in turn, and never back", () => {
  for (const [route, door, from] of [[overRoute(), PORTALS.find((p) => p.id === "over_kingdom")!, { x: 28, z: 112 }], [kingdomRoute(), PORTALS.find((p) => p.id === "kingdom_mine")!, { x: -146, z: 0 }]] as const) {
    const at = { ...from };
    let step = 0, last = -1;
    for (; step < 900 && far(at, door) > door.r; step++) {
      const to = nextOn(route, at.x, at.z), i = route.findIndex((p) => p.x === to.x && p.z === to.z), d = far(at, to);
      assert.ok(i >= last, `turned back at ${at.x.toFixed()},${at.z.toFixed()}`);
      last = i;
      at.x += ((to.x - at.x) / d) * Math.min(1, d); at.z += ((to.z - at.z) / d) * Math.min(1, d);
    }
    assert.ok(far(at, door) <= door.r, "arrives");
  }
});

test("it is taken when the lanterns catch, moves on at the mouth, and is over once they have been down", () => {
  const at = (zone: string, x = 0, z = 0) => ({ kind: "at", zone, x, z }) as const, mouth = at("kingdom", MINE_ENTRANCE.x, MINE_ENTRANCE.z - COME + 1);
  assert.equal(advance(null, { kind: "led" }), "go");
  assert.equal(advance("done", { kind: "led" }), "done", "nobody is sent twice");
  assert.equal(advance("go", at("kingdom", -100, 0)), "go");
  assert.equal(advance("go", mouth), "heard");
  assert.equal(advance(null, mouth), "heard", "someone who found it alone");
  assert.equal(advance("heard", at("mine")), "done");
  assert.equal(advance("done", mouth), "done");
  assert.ok(!atMouth(MINE_ENTRANCE.x, MINE_ENTRANCE.z - COME - 1));
});

test("the objective is theirs only between the Green Gate's quest and the way down", () => {
  assert.equal(onwardLine("go", false), null, "the gate comes first, and lies on the same road");
  assert.match(onwardLine("go", true)!.text, /lanterns/);
  assert.match(onwardLine("heard", true)!.text, /mine/);
  assert.equal(onwardLine("done", true), null);
  assert.equal(onwardLine(null, true), null);
  assert.equal(readStage("junk"), null);
});

test("the wheel jolts, hangs and then runs, and the lamps gutter and come back", () => {
  assert.ok(turning(0.3) > turning(0.8));
  assert.ok(turning(5) > turning(0.8));
  assert.equal(turning(9), turning(90));
  for (let t = 0; t < 4; t += 0.05) assert.ok(gutter(t) > 0.1 && gutter(t) <= 1);
  assert.equal(gutter(3), 1);
  assert.ok(LAST[1] < 3);
});

test("the winch: three knocks down, a stop, three back, and it runs on", () => {
  assert.equal(KNOCKS.length, ANSWERS.length, "as many as the notches on the tally");
  assert.equal(listening(0), 1);
  for (let t = KNOCKS[2]; t < ANSWERS[0]; t += 0.05) assert.equal(listening(t), 0, "it listens");
  for (const a of ANSWERS) {
    assert.ok(listening(a + 0.01) < -1, "it jerks back");
    assert.ok(answered(a + 0.01) < 0.4, "and the lamps dip");
  }
  assert.equal(answered(1), 1);
  assert.equal(listening(TAPPED), 1);
  for (let t = 0; t < 8; t += 0.02) assert.ok(answered(t) > 0.2 && answered(t) <= 1 && listening(t) <= 1, `${t}`);
});
