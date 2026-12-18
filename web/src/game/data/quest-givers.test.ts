import test from "node:test";
import assert from "node:assert/strict";
import { QUESTS } from "./quests.ts";
import { readFileSync } from "node:fs";
import { KINGDOM_NPCS } from "../world/zones/kingdom_npcs.ts";
import { MIRE_NPCS } from "../world/zones/mire_npcs.ts";
import { WASTE_NPCS } from "../world/zones/waste_npcs.ts";

// Game.ts names a quest's giver and points the way to them from this same list (NPC_HOMES), also when
// their land is not built yet. A giver missing here reads "Speak to the quest giver" with no marker.
// play/npcs.ts holds a class the test runner cannot load, so its NPCS ids are read from the source
const src = readFileSync(new URL("../play/npcs.ts", import.meta.url), "utf8");
const body = src.slice(src.indexOf("export const NPCS"), src.indexOf("\n];", src.indexOf("export const NPCS")));
const NPCS = [...body.matchAll(/\bid: "([a-z0-9_]+)"/g)].map((m) => ({ id: m[1] }));
const HOMES = new Set([...NPCS, ...KINGDOM_NPCS, ...MIRE_NPCS, ...WASTE_NPCS].map((d) => d.id));

test("every quest giver, and everyone a quest step sends you to, has a known home", () => {
  const missing: string[] = [];
  for (const q of QUESTS) {
    if (!HOMES.has(q.giver)) missing.push(`${q.id} giver ${q.giver}`);
    for (const s of q.steps) if (s.npc && !HOMES.has(s.npc)) missing.push(`${q.id} step npc ${s.npc}`);
  }
  assert.deepEqual(missing, []);
});
