import { roomIssue } from "../game/systems/home-interior.ts";
import { pieceKey } from "../game/systems/homestead.ts";
import { changeHomestead, loadHomestead } from "./homestead-save.ts";

type Query = Parameters<typeof changeHomestead>[0];

/**
 * Single Player only. Makes a built bed home; indoors it also mends the sleeper and moves the clock on,
 * to morning by night and two hours by day, exactly as vm_rest does for the Hearthfen bedroll.
 */
export async function sleepAtHomestead(db: Query, char: string, world: string, actor: { x: number; z: number }, key: string) {
  const { plot } = await changeHomestead(db, char, actor, { type: "rest", key });
  const bed = (await loadHomestead(db, char)).pieces.find((p) => pieceKey(p) === key)!;
  const issue = roomIssue(plot, bed);
  if (issue) return { plot, issue, hour: null, day: null };
  await db.query("select vm_tick($1)", [world]);
  await db.query("update vm_characters set hp = max_hp, last_hp_at = clock_timestamp(), hp_heal_overflow = 0, updated_at = now() where id = $1", [char]);
  const { rows } = await db.query<{ hour: number; day: number }>(
    `update vm_worlds set hour = case when hour > 18 or hour < 6 then 6.6 else hour + 2 end,
       day = day + case when hour > 18 then 1 else 0 end, clock_at = now(), updated_at = now() where id = $1 returning hour, day`, [world]);
  return { plot, issue: null, hour: Number(rows[0].hour), day: Number(rows[0].day) };
}
