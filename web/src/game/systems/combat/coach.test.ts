import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COACH_EVENTS, COACH_GAP, COACH_LINES, COACH_MAX_LEVEL, Coach, readCoach } from "./coach.ts";

test("coach: each line is said once, in the order things happen, never two within the gap", () => {
  const c = new Coach();
  assert.equal(c.note("tell", 10, 1), COACH_LINES.tell);
  assert.equal(c.note("tell", 100, 1), null, "once ever");
  assert.equal(c.note("hurt", 10 + COACH_GAP - 0.1, 1), null, "too soon after the last line");
  assert.deepEqual(c.list(), ["tell"], "a line held back by the gap is not spent");
  assert.equal(c.note("hurt", 10 + COACH_GAP, 1), COACH_LINES.hurt);
  assert.equal(c.note("dodged", 30, 1), COACH_LINES.dodged);
  assert.equal(c.note("hit", 40, 2), COACH_LINES.hit);
  assert.equal(c.done, false);
  assert.equal(c.note("kill", 50, 3), COACH_LINES.kill);
  assert.equal(c.done, true);
  for (const e of COACH_EVENTS) assert.equal(c.note(e, 1000, 1), null);
});

test("coach: silent past the first levels, and a saved list survives a reload", () => {
  const vet = new Coach();
  assert.equal(vet.note("tell", 10, COACH_MAX_LEVEL + 1), null);
  assert.deepEqual(vet.list(), [], "nothing is spent on a veteran");
  const a = new Coach();
  a.note("tell", 1, 1);
  a.note("kill", 20, 1);
  const b = new Coach(readCoach(JSON.stringify(a.list())));
  assert.equal(b.note("tell", 1, 1), null);
  assert.equal(b.note("hurt", 1, 1), COACH_LINES.hurt);
  // junk in storage is an empty list, and unknown names are ignored
  assert.deepEqual(readCoach("{not json"), []);
  assert.deepEqual(readCoach('{"a":1}'), []);
  assert.deepEqual(readCoach(null), []);
  assert.deepEqual(new Coach(["nonsense", "hit"]).list(), ["hit"]);
});

test("coach: the lines are short enough for the toast and name what the screen shows", () => {
  for (const e of COACH_EVENTS) assert.ok(COACH_LINES[e].length <= 80, e + " is " + COACH_LINES[e].length);
  assert.match(COACH_LINES.tell, /Red on the ground/);
  assert.match(COACH_LINES.hit, /Hold the attack for a heavy blow/);
});

test("Game.ts feeds the coach from the tell, the dodge, the hurt and the hit, and only shows a toast", () => {
  const src = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  assert.match(src, /m\.state === "tell" && m\.atk && Math\.hypot\(m\.x - P\.x, m\.z - P\.z\) < m\.atk\.size \+ 1\.5\) coachNote\("tell"\)/);
  assert.match(src, /floater\("Dodged"[^\n]*\n\s*coachNote\("dodged"\);/);
  assert.match(src, /P\.hp -= d;\n\s*if \(d > 0\) coachNote\("hurt"\);/);
  assert.match(src, /if \(dealt > 0\) coachNote\(m\.alive \? "hit" : "kill"\);/);
  const fn = src.slice(src.indexOf("function coachNote"), src.indexOf("function say("));
  assert.match(fn, /coach\.note\(ev, playTime, level\)/);
  assert.match(fn, /say\(line\);/);
  assert.ok(!/P\.hp|dmg|stagger/.test(fn), "the coach changes nothing in the fight");
});
