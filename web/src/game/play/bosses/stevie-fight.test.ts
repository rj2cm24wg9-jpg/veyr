// STEVIE-04: Stevie fights with his own moves, speaks with recorded lines, and enters with a cutscene.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { GRIDDLE, greaseLine, pattySpots } from "../../data/griddle.ts";
import { CUTSCENES, STEVIE_FALL, STEVIE_INTRO, STEVIE_RAGE, cutLineAt, cutShotAt } from "../../data/cutscenes.ts";
import { BOSSES } from "../../data/bosses.ts";

const here = (p: string) => new URL(p, import.meta.url);
const src = (p: string) => readFileSync(here(p), "utf8");

test("a patty barrage lands one patty on the mark and the rest evenly round it, the same on every client", () => {
  for (const n of [3, 5]) {
    const s = pattySpots(10, 20, n);
    assert.equal(s.length, n);
    assert.deepEqual(s[0], [10, 20]);
    for (const [x, z] of s.slice(1)) assert.ok(Math.abs(Math.hypot(x - 10, z - 20) - GRIDDLE.pattySpread) < 1e-9);
    assert.deepEqual(pattySpots(10, 20, n), s, "deterministic: puppets draw the runner's spots from the synced mark");
  }
  // the marks do not overlap so much that there is nowhere to stand: the gap between rings is walkable
  assert.ok(GRIDDLE.pattySpread > GRIDDLE.pattyR, "a player can stand between the centre mark and the outer ones");
  // the last patty lands inside the flip, and the first gives time to read the marks (tell + first fall)
  assert.ok(GRIDDLE.flipLand0 + 4 * GRIDDLE.flipStep < GRIDDLE.flipT);
  assert.ok(GRIDDLE.flipTell + GRIDDLE.flipLand0 >= 1.2, "at least 1.2 s from the scoop to the first patty");
});

test("the grease wave runs in a straight line at the player, segment by segment", () => {
  const l = greaseLine(0, 0, 0);
  assert.equal(l.length, GRIDDLE.greaseSegs);
  l.forEach(([x, z], i) => {
    assert.ok(Math.abs(x) < 1e-9);
    assert.ok(Math.abs(z - GRIDDLE.greaseGap * (i + 1)) < 1e-9);
  });
  // a sidestep clears it: the line is narrower than a dodge
  assert.ok(GRIDDLE.greaseR * 2 < 3.2);
  // the whole line erupts within the move (one segment every 0.11 s)
  assert.ok((GRIDDLE.greaseSegs - 1) * 0.11 < GRIDDLE.greaseT);
});

test("Stevie is the griddle kit: his moves, his voice, a cutscene-length entrance; Finlay and the lieutenants keep the plain duel", () => {
  const st = src("./stevie.ts");
  assert.match(st, /kit: "griddle"/);
  assert.match(st, /introT: STEVIE_INTRO\.length \+ 1/);
  assert.match(st, /voice: \{ rage: STEVIE_RAGE, fall: STEVIE_FALL \}/);
  assert.doesNotMatch(src("./burgercrew.ts"), /kit:/);
  const f = src("./finlay.ts");
  // the network order: the old states keep their indices; the kit's states come after
  const m = f.match(/const STATES: St\[\] = \[([\s\S]*?)\];/)!;
  const names = [...m[1].matchAll(/"(\w+)"/g)].map((x) => x[1]);
  assert.deepEqual(names.slice(0, 22), ["dormant", "intro", "stalk", "tell", "swing", "guard", "riptell", "ripost", "lungetell", "lunge", "leaptell", "leap", "slam", "recover", "evade", "helm", "rite", "weak", "stagger", "hurt", "dying", "dead"]);
  assert.deepEqual(names.slice(22), ["fliptell", "flip", "greasetell", "grease", "spintell", "spin", "rage"]);
  // the kit's moves are chosen only for the griddle kit, each from its phase
  assert.match(f, /if \(this\.kit === "griddle" && this\.griddleMove\(p, d\)\) break;/);
  assert.match(f, /this\.phaseN >= 3 && d < 6 && r < 0\.22\) \{\s*this\.go\("spintell"/);
  assert.match(f, /this\.phaseN >= 2 && d > 3 && d < 12[^\n]*\{\s*this\.go\("greasetell"/);
  // phase 3 opens with his rage, then the rite; he cannot be hurt while he roars
  assert.match(f, /if \(this\.kit === "griddle"\) this\.go\("rage", GRIDDLE\.rageT\);\s*else this\.beginRite\(\);/);
  assert.match(f, /this\.st !== "intro" && this\.st !== "helm" && this\.st !== "rage"/);
  // the voice plays where the state is entered, so every client hears it
  assert.match(f, /case "rage":[\s\S]{0,80}env\.voice\?\.\(this\.voice\.rage\.vo/);
  assert.match(f, /case "dying":[\s\S]{0,120}env\.voice\?\.\(this\.voice\.fall\.vo/);
});

test("his three voice lines ship in both formats, registered with their free-plan terms", () => {
  const reg = readFileSync(here("../../../../../Docs/art/ASSET_REGISTER.csv"), "utf8");
  for (const l of [STEVIE_INTRO, STEVIE_RAGE, STEVIE_FALL]) {
    for (const ext of ["opus", "m4a"]) {
      const f = here(`../../../../public/audio/vo/${l.vo}.${ext}`);
      assert.ok(existsSync(f) && statSync(f).size > 10_000, `${l.vo}.${ext} ships`);
      const row = reg.split("\n").find((r) => r.startsWith(`audio/vo/${l.vo}.${ext},`));
      assert.ok(row, `${l.vo}.${ext} is registered`);
      assert.match(row!, /free plan: attribution required, non-commercial/);
      assert.match(row!, /Docs\/audio\/RIGHTS_ELEVENLABS_VO\.md/);
    }
  }
  assert.match(readFileSync(here("../../../../../CREDITS.md"), "utf8"), /ElevenLabs[\s\S]*stevie_intro/);
});

test("the cutscene: Stevie's, its lines in order inside the take, its shots covering it", () => {
  assert.equal(CUTSCENES.stevie, STEVIE_INTRO);
  assert.ok(BOSSES[STEVIE_INTRO.boss]);
  const c = STEVIE_INTRO;
  for (let i = 1; i < c.lines.length; i++) assert.ok(c.lines[i].at > c.lines[i - 1].at);
  assert.ok(c.lines.every((l) => l.at < c.length && l.text));
  assert.equal(cutLineAt(c, 0), c.lines[0].text);
  assert.equal(cutLineAt(c, 8), "Nobody shuts down MY grill!");
  assert.equal(cutLineAt(c, c.length), c.lines.at(-1)!.text);
  assert.equal(cutShotAt(c, 0).kind, "wide");
  assert.equal(cutShotAt(c, 5).kind, "face");
  const last = cutShotAt(c, c.length);
  assert.equal(last.i, c.shots.length - 1);
  assert.equal(last.u, 1);
  // the take's words end before the scene does
  const intro = readFileSync(here("../../../../public/audio/vo/stevie_intro.opus"));
  assert.ok(intro.length > 50_000);
});

test("the game plays the cutscene once per player, never in a rematch, and any action skips it", () => {
  const g = src("../../Game.ts");
  assert.match(g, /if \(cut && !FREEZE && !rematch && !cineSeen\(cut\.boss\) && !P\.dead\) startCine\(cut, zb\);\s*else if \(cut\) zb\.skipIntro\?\.\(\);/);
  assert.match(g, /if \(cine && mode === "play" && \(p === "skipCine" \|\| p === "attackDown" \|\| p === "dodge" \|\| p === "interact" \|\| p === "pause"\)\) return endCine\(true\);/);
  // the scene ends itself when the take is over or the boss leaves its entrance (another runner skipped)
  assert.match(g, /cine\.t >= cine\.c\.length \|\| cine\.boss\.st !== "intro"/);
  // ending it always hands the boss back
  assert.match(g, /function endCine\(skipped: boolean\) \{[\s\S]{0,200}b\.skipIntro\?\.\(\);/);
});
