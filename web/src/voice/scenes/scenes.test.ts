import { it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { npcMoveSpeed } from "../../game/play/npc-movement.ts";
import { DIALOGUES } from "../../game/data/dialogues.ts";
import { FOLK } from "../../game/data/folk/index.ts";
import { canCome, lintScenes, type Spot } from "../banter.ts";
import { SCENES } from "./index.ts";

/** Everybody's round and pace, from the text: play/npcs.ts only loads in a browser. */
const people = new Map<string, { stops: Spot[]; speed?: number; runSpeed?: number }>();
for (const part of readFileSync(new URL("../../game/play/npcs.ts", import.meta.url), "utf8").split(/\n    id: "/).slice(1)) {
  const from = part.indexOf("stops: ["), end = part.indexOf("\n  },");
  const stops = [...part.slice(from, part.indexOf("]", from)).matchAll(/x: (-?[\d.]+), z: (-?[\d.]+)/g)].map((m) => ({ x: +m[1], z: +m[2] }));
  people.set(part.slice(0, part.indexOf('"')), { stops, speed: Number(part.slice(0, end).match(/\bspeed: ([\d.]+)/)?.[1]) || undefined });
}

it("every scene is between people who are there, close enough to talk, in lines short enough to read over a head", () => {
  assert.ok(people.size >= 14 && [...people.values()].every((p) => p.stops.length), "the reader of npcs.ts has lost somebody");
  assert.deepEqual(lintScenes(SCENES, (id) => people.get(id)?.stops ?? null), []);
  assert.ok(SCENES.length >= 25);
  for (const s of SCENES) for (const [, text] of s.lines) assert.ok(text.length <= 130 && !/[[\]*]/.test(text), `${s.id}: ${text}`);
});

it("every scene can come about: its people reach it in time from somewhere on their rounds", () => {
  for (const s of SCENES) s.cast.forEach((id, i) => {
    const p = people.get(id)!, a = s.at?.[i];
    if (a === undefined) return;
    const to = typeof a === "number" ? p.stops[a] : { x: a[0], z: a[1] };
    assert.ok(p.stops.some((from) => canCome(from, to, npcMoveSpeed(p, 0, false))), `${s.id}: ${id} would never get there`);
  });
});

it("a scene that waits for something waits for a thing that happens", () => {
  const said = Object.values(DIALOGUES).flatMap((g) => Object.values(g.nodes).flatMap((n) => n.effect?.remember ?? []));
  const seen = Object.values(FOLK).flatMap((f) => (f.notices ?? []).map((n) => `saw_${f.id}_${n.id}`));
  const set = new Set([...said, ...seen]);
  for (const s of SCENES) for (const m of [s.when?.said, s.when?.notSaid, s.when?.flag?.match(/^after:(.+)/)?.[1]]) if (m) assert.ok(set.has(m), `${s.id} waits for "${m}"`);
  // and nobody talks about the goat's new life before she has one, or looks for her after
  for (const s of SCENES) {
    const words = s.lines.map(([, t]) => t).join(" ");
    if (/no sign of Agnes|making a noise/.test(words)) assert.equal(s.when?.notSaid, "goat_done", s.id);
    if (/Sergeant Agnes|outranks a goat/.test(words)) assert.equal(s.when?.flag, "after:goat_lie", s.id);
  }
});

it("everybody in the village who has a voice is in at least one", () => {
  const seen = new Set(SCENES.flatMap((s) => s.cast));
  assert.deepEqual(Object.keys(FOLK).filter((id) => !seen.has(id)), []);
});
