// CP-08: the main road advises a level and never refuses for it; side work still refuses.
//   node --experimental-strip-types --test server/cp08.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { openDb } from "./db.mjs";
import { load, rpcOn } from "./fixtures/e2e/lib.mjs";
import { LEVEL_XP } from "../src/game/data/progression.ts";

test("vm_quest start: main quests warn below their level, side quests refuse", async () => {
  const fx = JSON.parse(readFileSync(new URL("./fixtures/e2e/36-main-road-done.json", import.meta.url), "utf8"));
  const db = await openDb();
  const pg = db.pg;
  const rpc = rpcOn(pg);
  await load(pg, fx.tables);
  const { p, char, world } = fx.ids;
  const args = { ...p, p_world: world, p_char: char };
  await rpc("vm_enter", args);
  /** Put the character at `level` with these quests not yet taken. */
  const at = (level, ...without) =>
    pg.query("update vm_characters set xp = $2, quests = quests - $3::text[] where id = $1", [char, LEVEL_XP[level - 1], without]);
  const start = (q) => rpc("vm_quest", { ...args, p_quest: q, p_op: "start" });

  await at(9, "q_keep", "q_wasteland", "q_last_rites");
  assert.equal((await start("q_keep")).warn, true, "level 9 starts q_keep with the warning");
  await at(10, "q_keep");
  assert.equal((await start("q_keep")).warn, false, "level 10 starts q_keep with no warning");

  await pg.query("update vm_characters set quests = quests || $2::jsonb where id = $1", [char, JSON.stringify({ q_keep: fx.tables.vm_characters.find((c) => c.id === char).quests.q_keep })]);
  await at(13, "q_wasteland");
  assert.equal((await start("q_wasteland")).warn, true, "level 13 starts q_wasteland with the warning");
  await at(14, "q_wasteland");
  assert.equal((await start("q_wasteland")).warn, false, "level 14 starts q_wasteland with no warning");

  await assert.rejects(start("q_last_rites"), /level 15/, "a side quest still refuses below its level");
  await at(8, "q_wasteland");
  await pg.query("update vm_characters set quests = quests - 'q_keep' where id = $1", [char]);
  await assert.rejects(start("q_wasteland"), /another quest comes first/, "prerequisites still hold");
  await db.close?.();
});
