import test from "node:test";
import assert from "node:assert/strict";
import { buriedProgress, resolveKillerName, resolveWakeTarget } from "./death.ts";
import { freshCodex } from "./codex.ts";

const baseWake = {
  diedZone: "over" as const,
  flagsEntered: false,
  flagsCookie: false,
  flagsShrine: false,
  respawnShrine: false,
  lastShrine: "",
  hasZone: () => true,
  zoneUnloadSolo: false,
};

test("resolveWakeTarget: defaults to Hearthfen bedroll in overworld", () => {
  const t = resolveWakeTarget(baseWake);
  assert.deepEqual(t, { place: "Hearthfen bedroll", region: "Hearthfen & the Giant Forest", zone: "over", kind: "bed" });
});

test("resolveWakeTarget: uses Ruined shrine when forest shrine is active", () => {
  const t = resolveWakeTarget({ ...baseWake, flagsShrine: true, respawnShrine: true });
  assert.deepEqual(t, { place: "Ruined shrine", region: "Hearthfen & the Giant Forest", zone: "over", kind: "shrine" });
});

test("resolveWakeTarget: uses named regional shrine when rested there", () => {
  const t = resolveWakeTarget({ ...baseWake, diedZone: "kingdom", lastShrine: "harrenvale" });
  assert.deepEqual(t, { place: "Harrenvale market cross", region: "The Medieval Kingdom", zone: "kingdom", kind: "shrine" });
});

test("resolveWakeTarget: castle before Cookie wakes at castle door", () => {
  const t = resolveWakeTarget({ ...baseWake, diedZone: "castle", flagsEntered: true, flagsCookie: false });
  assert.deepEqual(t, { place: "Castle door", region: "Hearthfen & the Giant Forest", zone: "over", kind: "door" });
});

test("resolveWakeTarget: indoor dungeons wake outside their entrance", () => {
  const kennel = resolveWakeTarget({ ...baseWake, diedZone: "kennel" });
  assert.deepEqual(kennel, { place: "Outside The Royal Kennels", region: "The King's Hunting Grounds", zone: "hunt", kind: "door" });

  const keep = resolveWakeTarget({ ...baseWake, diedZone: "keep" });
  assert.deepEqual(keep, { place: "Outside The Black Keep", region: "The Dark Mire", zone: "mire", kind: "door" });

  const citadel = resolveWakeTarget({ ...baseWake, diedZone: "citadel" });
  assert.deepEqual(citadel, { place: "Outside The Dead Citadel", region: "The Undead Wasteland", zone: "waste", kind: "door" });
});

test("resolveKillerName: resolves bosses, mobs, mob keys, hazards, and ignores unknown/test", () => {
  assert.equal(resolveKillerName("cookie"), "Evil Toy Penguin Caller Cookie");
  assert.equal(resolveKillerName("finlay"), "Finlay, Captain of the March");
  assert.equal(resolveKillerName("wolf"), "Forest Wolf");
  assert.equal(resolveKillerName("over_wolf_3"), "Forest Wolf");
  assert.equal(resolveKillerName("keep_black_guard_2"), "Black Guard");
  assert.equal(resolveKillerName(undefined, "goblin"), "Goblin");
  assert.equal(resolveKillerName("rite"), "A dark rite");
  assert.equal(resolveKillerName("trap"), "A dungeon trap");
  assert.equal(resolveKillerName("test"), "");
  assert.equal(resolveKillerName(""), "");
});

test("buriedProgress: tracks Much-Buried rank and thresholds accurately", () => {
  const c = freshCodex();
  c.falls = 1;
  assert.deepEqual(buriedProgress({ c, deaths: 1 }), {
    rank: 0,
    have: 1,
    need: 3,
    boon: "",
    next: "Blows that land hurt 3% less.",
  });
  c.falls = 3;
  assert.equal(buriedProgress({ c, deaths: 3 }).rank, 1);
  assert.equal(buriedProgress({ c, deaths: 3 }).need, 10);
  c.falls = 25;
  assert.equal(buriedProgress({ c, deaths: 25 }).rank, 3);
  assert.equal(buriedProgress({ c, deaths: 25 }).next, "");
});
