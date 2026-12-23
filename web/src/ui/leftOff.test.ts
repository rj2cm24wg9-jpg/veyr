import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { dayPart, follow, lastSeen, leftOff, resumeAt } from "./leftOff.ts";

const kept = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) } });
beforeEach(() => kept.clear());

const world = { id: "w", code: "ABC234", name: "Tam's Hearthfen", day: 9, hour: 22 };
const seen = { code: "ABC234", place: "The Giant Forest", day: 3, hour: 18, play: 600 };

test("the card tells the place and time they were last seen, not the world's clock now", () => {
  assert.deepEqual(leftOff({ last_world: "w", play_seconds: 590 }, [world], seen), { place: "The Giant Forest", when: "Day 3, dusk" });
});
test("played on another device since, or in another world, or never noted here: the realm's own world and clock", () => {
  const realm = { place: "Tam's Hearthfen", when: "Day 9, night" };
  assert.deepEqual(leftOff({ last_world: "w", play_seconds: 5000 }, [world], seen), realm);
  assert.deepEqual(leftOff({ last_world: "w", play_seconds: 590 }, [world], { ...seen, code: "ZZZ999" }), realm);
  assert.deepEqual(leftOff({ last_world: "w", play_seconds: 590 }, [world], null), realm);
});
test("going back is to that world as it is now, at the place they stood", () => {
  const r = resumeAt({ last_world: "w", play_seconds: 590 }, [{ ...world, id: "other" }, world], seen);
  assert.equal(r?.world, world);
  assert.equal(r?.place, "The Giant Forest");
  assert.equal(resumeAt({ last_world: null, play_seconds: 0 }, [world], null), null);
});
test("nobody who has not set out, or whose world is gone, left off anywhere", () => {
  assert.equal(leftOff({ last_world: null, play_seconds: 0 }, [world], null), null);
  assert.equal(leftOff({ last_world: "gone", play_seconds: 9 }, [world], seen), null);
});
test("the parts of the day meet with no gap", () => {
  assert.deepEqual([0, 5.5, 7.5, 12, 17.5, 20.5, 23.9].map(dayPart), ["night", "dawn", "morning", "afternoon", "dusk", "night", "night"]);
});
test("following a character keeps their latest place and stops at the menus", () => {
  let hear: (h: never) => void = () => {}, offs = 0, t = 0;
  const hud = (zone: string | null, hour = 9, mode = "play") => hear({ mode, hour, online: zone && { code: "ABC234", day: 2, players: [{ me: false, zone: "The Mire" }, { me: true, zone }] } } as never);
  follow({ subscribe: (f) => { hear = f as never; hud(null, 9, "select"); return () => { offs++; }; } }, { id: "c", play_seconds: 100 }, () => t);
  assert.equal(lastSeen("c"), null, "the menus are not a place");
  hud("Hearthfen", 9, "loading"); assert.equal(lastSeen("c"), null);
  hud("Hearthfen"); t = 30_000; hud("The Giant Forest", 18);
  assert.deepEqual(lastSeen("c"), { code: "ABC234", place: "The Giant Forest", day: 2, hour: 18, play: 130 });
  hud(null, 9, "title"); assert.equal(offs, 1);
});
test("a damaged note is no note", () => {
  kept.set("veyrmarch.leftoff.c", "{\"place\":7}"); assert.equal(lastSeen("c"), null);
  kept.set("veyrmarch.leftoff.c", "nonsense"); assert.equal(lastSeen("c"), null);
});
