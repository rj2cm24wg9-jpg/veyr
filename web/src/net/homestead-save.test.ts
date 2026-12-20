import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { emptyHomestead, freeFloorAt, type Piece } from "../game/systems/homestead.ts";
import { changeHomestead, loadHomestead } from "./homestead-save.ts";

test("solo free floor placement saves coordinates and charges only successful placements", async () => {
  const pg = new PGlite();
  try {
    for (const file of ["schema.sql", "seed.sql"]) {
      await pg.exec(readFileSync(new URL("../../server/" + file, import.meta.url), "utf8"));
    }
    await pg.exec("create table vm_solo_meta (k text primary key, v text not null)");
    const secret = "free-floor-test-player-0123456789abcdef";
    const { rows: [player] } = await pg.query<{ id: string }>("select vm_register($1) as id", [secret]);
    const { rows: [created] } = await pg.query<{ c: { id: string } }>(
      "select vm_create_character($1, $2, 'Builder', '{}') as c", [player.id, secret]);
    const char = created.c.id;
    await pg.query("select vm_add_item($1, 'mat_wood', 4)", [char]);
    const actor = { x: 12, z: -35 };
    const first = freeFloorAt(emptyHomestead(), 12.35, -38.24, 1);
    const place = (piece: Piece, terrain = [0, 0, 0, 0, 0]) =>
      pg.transaction((tx) => changeHomestead(tx, char, actor, { type: "place", piece, terrain }));
    const count = async () => (await pg.query<{ n: number }>(
      "select coalesce(sum(count), 0)::int as n from vm_items where character_id = $1 and def = 'mat_wood'", [char])).rows[0].n;

    await place(first);
    assert.equal(await count(), 2);
    await assert.rejects(place(first), /occupied/);
    assert.equal(await count(), 2);
    const second = freeFloorAt(await loadHomestead(pg, char), 14.25, -38.1, 0);
    await assert.rejects(place(second, [0, 0, 0, 0, 2]), /uneven/);
    assert.equal(await count(), 2);
    await place(second);
    assert.equal(await count(), 0);
    const after = await loadHomestead(pg, char);
    assert.deepEqual(after.pieces, [first, second]);
    await assert.rejects(place(freeFloorAt(after, 10.35, -38.24, 0)), /materials/);
    assert.deepEqual(await loadHomestead(pg, char), after);
  } finally {
    await pg.close();
  }
});
