import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { backfillSoloCrafts, codexCrafts } from "./solo-crafts.ts";

const sql = (name: string) => readFileSync(new URL("../../server/" + name, import.meta.url), "utf8");

test("codexCrafts reads a stored codex's crafts, and nothing else", () => {
  assert.equal(codexCrafts('{"crafts":12,"k":{}}'), 12);
  assert.equal(codexCrafts('{"crafts":12.9}'), 12);
  assert.equal(codexCrafts('{"crafts":5e9}'), 1_000_000, "capped well inside a Postgres int");
  for (const raw of [null, undefined, "", "{", "null", "[]", '{"crafts":0}', '{"crafts":-3}', '{"crafts":"80"}', '{"k":{}}', '{"crafts":1e999}']) {
    assert.equal(codexCrafts(raw), null, String(raw));
  }
});

test("the solo backfill raises a count to the codex's, never lowers it, and is safe to run again", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(sql("schema.sql"));
    await pg.exec(sql("seed.sql"));
    const secret = "solo-backfill-secret-0123456789abcdef";
    const { rows: [p] } = await pg.query<{ id: string }>("select vm_register($1) as id", [secret]);
    const make = async (name: string) =>
      (await pg.query<{ c: { id: string; crafts: number } }>("select vm_create_character($1, $2, $3, '{}') as c", [p.id, secret, name])).rows[0].c;
    const a = await make("Ahead");
    const b = await make("Behind");
    assert.equal(a.crafts, 0);
    await pg.query("update vm_characters set crafts = 40 where id = $1", [b.id]);
    const crafts = async (id: string) => (await pg.query<{ crafts: number }>("select crafts from vm_characters where id = $1", [id])).rows[0].crafts;
    const codexes: [string, string][] = [
      [a.id, JSON.stringify({ crafts: 31, k: {} })],
      [b.id, JSON.stringify({ crafts: 12 })],
      ["local", JSON.stringify({ crafts: 99 })],
      ["00000000-0000-0000-0000-000000000000", JSON.stringify({ crafts: 99 })],
      [a.id.toUpperCase(), "not json"],
    ];
    assert.equal(await backfillSoloCrafts(pg, codexes), 1, "only the character behind its codex rises");
    assert.equal(await crafts(a.id), 31);
    assert.equal(await crafts(b.id), 40, "a realm count above the codex is never lowered");
    assert.equal(await backfillSoloCrafts(pg, codexes), 0, "running it again changes nothing");
    assert.equal(await crafts(a.id), 31);
    // the solo realm then heals by it: rank II for 31 crafts
    assert.equal((await pg.query<{ p: number }>("select vm_maker_pct(crafts) as p from vm_characters where id = $1", [a.id])).rows[0].p, 20);
  } finally {
    await pg.close();
  }
});

test("the solo backfill does nothing on a save from before the realm counted crafts", async () => {
  const pg = new PGlite();
  try {
    await pg.exec("create table vm_characters (id uuid primary key)");
    await pg.query("insert into vm_characters values ('11111111-1111-1111-1111-111111111111')");
    assert.equal(await backfillSoloCrafts(pg, [["11111111-1111-1111-1111-111111111111", '{"crafts":50}']]), 0);
  } finally {
    await pg.close();
  }
});
