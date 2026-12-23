// Taking gear off in the single player save. Runs the real schema (server/schema.sql) in an in-process PGlite.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { unequipItem } from "./gear-save.ts";

const pg = new PGlite();
for (const f of ["schema.sql", "seed.sql"]) await pg.exec(readFileSync(new URL("../../server/" + f, import.meta.url), "utf8"));

async function character(name: string): Promise<string> {
  const secret = "gear-test-" + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  const { rows: [p] } = await pg.query<{ id: string }>("select vm_register(p_secret => $1) as id", [secret]);
  const { rows: [c] } = await pg.query<{ c: { id: string } }>("select vm_create_character(p_player => $1, p_secret => $2, p_name => $3, p_look => '{}') as c", [p.id, secret, name]);
  return c.c.id;
}
type Row = { uid: string; def: string; equipped: boolean };
const bag = async (char: string) => (await pg.query<Row>("select uid, def, equipped from vm_items where character_id = $1::uuid order by uid", [char])).rows;
const off = (char: string, uid: string) => pg.transaction((t: Transaction) => unequipItem(t as never, char, uid));

test("a new character's wool comes off, stays in the bag, and goes back on", async () => {
  const c = await character("Fen");
  const wool = (await bag(c)).find((i) => i.def === "arm_cloth")!;
  assert.equal(wool.equipped, true, "a new character wakes wearing the wool");
  const after = await off(c, wool.uid);
  assert.equal(after.items.find((i) => i.uid === wool.uid)?.equipped, false);
  assert.deepEqual((await bag(c)).map((i) => [i.def, i.equipped]), [["arm_cloth", false]]);
  await pg.query("select vm_equip_uid($1::uuid, $2)", [c, wool.uid]);
  assert.equal((await bag(c))[0].equipped, true);
});

test("only the named item comes off, and only from its owner", async () => {
  const [a, b] = [await character("Ash"), await character("Bryn")];
  await pg.query("select vm_add_item($1::uuid, 'wpn_stone_knife', 1)", [a]);
  await pg.query("select vm_equip_def($1::uuid, 'wpn_stone_knife')", [a]);
  const knife = (await bag(a)).find((i) => i.def === "wpn_stone_knife")!;
  await off(b, knife.uid);
  assert.ok((await bag(a)).every((i) => i.equipped), "another character's call changes nothing here");
  await off(a, knife.uid);
  assert.deepEqual(Object.fromEntries((await bag(a)).map((i) => [i.def, i.equipped])), { arm_cloth: true, wpn_stone_knife: false });
});
