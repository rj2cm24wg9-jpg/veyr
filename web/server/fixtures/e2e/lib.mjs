// Save fixtures: the player-owned rows of a realm (the same tables a solo world keeps on the device),
// captured as JSON so a later schema can be asked to load them. Shared by the capture script and the tests.
import { ZONES } from "../../../src/game/data/zones.ts";

/** Player-owned tables, in insert order. Content tables are seeded, not saved. */
export const TABLES = ["vm_players", "vm_characters", "vm_items", "vm_worlds", "vm_members", "vm_grants", "vm_boss_hits"];

export async function dump(pg) {
  const out = {};
  for (const t of TABLES) out[t] = (await pg.query(`select to_jsonb(t) as r from ${t} t order by 1`)).rows.map((x) => x.r);
  return out;
}

/** Inserts a fixture's rows into a database that already has the schema and seed. Only the saved columns are named. */
export async function load(pg, tables) {
  for (const t of TABLES)
    for (const row of tables[t] ?? []) {
      const cols = Object.keys(row).map((c) => `"${c}"`).join(", ");
      await pg.query(`insert into ${t} (${cols}) select ${cols} from jsonb_populate_record(null::${t}, $1::jsonb)`, [JSON.stringify(row)]);
    }
}

export function rpcOn(pg) {
  return async (fn, args = {}) => {
    const names = Object.keys(args);
    const sql = `select ${fn}(${names.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`;
    const res = await pg.query(sql, names.map((k) => (args[k] !== null && typeof args[k] === "object" ? JSON.stringify(args[k]) : args[k])));
    return res.rows[0]?.r ?? null;
  };
}

/**
 * Makes one quest step true the way play would leave it: flags through the client's own calls where there is
 * one, and rows written directly for what a fight or a walk would have produced (kills, a boss's grant, a position).
 */
export async function satisfy(pg, s, step) {
  const rpc = rpcOn(pg);
  const n = step.n ?? 1;
  if (step.k === "cflag") await rpc("vm_char_flag", { ...s.p, p_char: s.char, p_flag: step.flag });
  else if (step.k === "have" || step.k === "give") await pg.query("select vm_add_item($1::uuid, $2, $3)", [s.char, step.item.split("|")[0], n]);
  else if (step.k === "kill")
    await pg.query(
      "update vm_characters set kills = kills + $3, kill_counts = jsonb_set(kill_counts, array[$2], to_jsonb(coalesce((kill_counts->>$2)::int, 0) + $3)) where id = $1::uuid",
      [s.char, step.kind, n],
    );
  else if (step.k === "reach")
    await pg.query(
      "update vm_members set zone = $3, dungeon = ($3 = 'castle'), x = $4, z = $5, pos_at = now(), last_seen = now() where character_id = $1::uuid and world_id = $2::uuid",
      [s.char, s.world, step.zone, ZONES[step.zone].ox + (step.x ?? 0), step.z ?? 0],
    );
  else if (step.k === "talk") {
    // a conversation happens by the NPC: stand on the first leg of its patrol, as play would
    // (an NPC with no patrol rows stays where it stood, as the server leaves it unchecked)
    const spot = (await pg.query("select zone, x1 as x, z1 as z from vm_npc_paths where npc = $1 order by x1, z1 limit 1", [step.npc])).rows[0];
    if (spot)
      await pg.query(
        "update vm_members set zone = $3, dungeon = ($3 = 'castle'), x = $4, z = $5, pos_at = now(), last_seen = now() where character_id = $1::uuid and world_id = $2::uuid",
        [s.char, s.world, spot.zone, spot.x, spot.z],
      );
  }
  else if (step.k === "flag") await pg.query("update vm_worlds set flags = flags || jsonb_build_object($2::text, true) where id = $1::uuid", [s.world, step.flag]);
  else if (step.k === "boss") await pg.query("insert into vm_grants (world_id, boss, character_id) values ($1::uuid, $2, $3::uuid) on conflict do nothing", [s.world, step.boss, s.char]);
  else if (step.k === "level") await pg.query("update vm_characters set xp = greatest(xp, 999999) where id = $1::uuid", [s.char]);
}
