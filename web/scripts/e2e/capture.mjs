// E2E-02: save fixtures from this build, before anything that changes quests, items, progression or SQL.
//   node --experimental-strip-types scripts/e2e/capture.mjs
// Walks one character down the main road against the realm's own SQL (the same schema a solo world runs on the
// device) and writes a checkpoint at each step. Boss steps record the grant a kill leaves; nothing is fought here.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { openDb } from "../../server/db.mjs";
import { dump, satisfy } from "../../server/fixtures/e2e/lib.mjs";
import { ITEMS } from "../../src/game/data/items.ts";
import { LEVEL_XP } from "../../src/game/data/progression.ts";
import { QUESTS } from "../../src/game/data/quests.ts";
import { TALENTS } from "../../src/game/data/talents.ts";

const dir = join(dirname(fileURLToPath(import.meta.url)), "../../server/fixtures/e2e");
mkdirSync(dir, { recursive: true });
for (const f of readdirSync(dir)) if (f.endsWith(".json")) rmSync(join(dir, f));
const build = execSync("git rev-parse --short HEAD").toString().trim();

const db = await openDb();
const pg = db.pg;
const p = { p_secret: "e2e-fixture-secret-0000000000000000" };
p.p_player = await db.rpc("vm_register", p);
const c = await db.rpc("vm_create_character", { ...p, p_name: "Fixture", p_look: {} });
const w = await db.rpc("vm_create_world", { ...p, p_name: "Fixture's Hearthfen" });
await db.rpc("vm_enter", { ...p, p_world: w.id, p_char: c.id });
const s = { p, char: c.id, world: w.id };
const args = { ...p, p_world: w.id, p_char: c.id };

let n = 0;
/** `next` is what the test must be able to do from here: the quest and step that comes next, if any. */
async function save(name, next) {
  const file = `${String(n++).padStart(2, "0")}-${name}.json`;
  writeFileSync(join(dir, file), JSON.stringify({ build, name, ids: s, next: next ?? null, tables: await dump(pg) }) + "\n");
}

await save("new-character", { quest: QUESTS.find((q) => q.main).id, start: true });
const main = QUESTS.filter((q) => q.main);
const done = new Set();
async function run(q) {
  if (done.has(q.id)) return;
  // side quests a main quest asks for are finished first, without checkpoints of their own
  for (const r of q.requires) await run(QUESTS.find((x) => x.id === r));
  // the level it asks for: paid in experience, as the road would have
  await pg.query("update vm_characters set xp = greatest(xp, $2) where id = $1::uuid", [c.id, LEVEL_XP[q.level - 1] ?? 0]);
  await pg.query("select vm_sync_stats($1::uuid)", [c.id]);
  const st = (await db.rpc("vm_character", { ...p, p_char: c.id })).quests ?? {};
  if (!st[q.id]) await db.rpc("vm_quest", { ...args, p_quest: q.id, p_op: "start" });
  for (let i = 0; i < q.steps.length; i++) {
    if (q.main) await save(`${q.id}-step${i}`, { quest: q.id, step: i });
    await satisfy(pg, s, q.steps[i]);
    await db.rpc("vm_quest", { ...args, p_quest: q.id, p_op: "step" });
    if (q.main && q.steps[i].k === "boss") await save(`after-boss-${q.steps[i].boss}`, null);
  }
  done.add(q.id);
}
for (const q of main) await run(q);
await save("main-road-done", null);
// every soulbound unique in the bag
for (const it of Object.values(ITEMS)) if (it.rarity === "unique" && it.soulbound) await pg.query("select vm_add_item($1::uuid, $2, 1)", [c.id, it.id]);
await save("all-uniques", null);
await db.pg.close();

// the device's own record (localStorage `veyrmarch.codex.<character>`), with every optional field filled
const tal = Object.fromEntries(Object.values(TALENTS).slice(0, 3).map((t) => [t.id, 1]));
const codex = {
  k: { wolf: 12, bandit: 5, boss_cookie: 1, boss_boe: 1 }, s: ["witch"], z: ["over", "castle", "kingdom"], crafts: 4, parries: 9, dodges: 21, falls: 2,
  m: { wolf: 1 }, r: ["c_over_mill"], f: ["c_over_mill", "s_over_first"], d: ["first_blood"], t: ["find"],
  tal, fd: ["c_over_mill", "s_over_first"], b: { day: "board-1", ids: ["b_toys", "b_redcap", "b_hound"], n: [0, 2, 0], paid: [false, true, false] },
  nd: [], mg: [], at: 1796000000000, bn: 1,
};
writeFileSync(join(dir, "codex.json"), JSON.stringify({ build, codex }) + "\n");
console.log(`${n} realm fixtures + codex.json at ${build}`);
