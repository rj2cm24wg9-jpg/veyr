import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BOSSES, bossHp } from "../src/game/data/bosses.ts";
import { openDb } from "./db.mjs";

const migration = name => readFileSync(new URL("./migrations/" + name, import.meta.url), "utf8");
const retune = migration("STEVIE-HP-01.sql");
const order = ["cookie", "bram", "boe", "finlay", "grave_king", "stevie"];

test("Stevie's client and seeded pools follow the approved main boss HP order", async (t) => {
  const db = await openDb();
  t.after(() => db.pg.close());
  const { rows } = await db.pg.query("select id, hp, scale from vm_bosses order by hp");
  assert.deepEqual(rows.map(row => row.id), order);
  assert.deepEqual(rows, order.map(id => ({ id, hp: BOSSES[id].hp, scale: BOSSES[id].scale })));
  for (let n = 1; n <= 4; n++) {
    const hp = order.map(id => bossHp(BOSSES[id], n));
    assert.ok(hp.every((value, i) => i === 0 || value > hp[i - 1]), `HP order for ${n} fighters: ${hp}`);
    assert.equal(hp.at(-1), [3200, 5120, 7040, 8960][n - 1]);
  }
});

test("Stevie's hosted retune is guarded and reversible without rewriting world encounters", async (t) => {
  const db = await openDb();
  t.after(() => db.pg.close());
  const hp = async () => (await db.pg.query("select hp from vm_bosses where id = 'stevie'")).rows[0]?.hp;
  const rollback = retune.match(/^-- (update .*);$/m)[1];
  await db.exec(retune);
  assert.equal(await hp(), 3200, "a freshly seeded realm is already retuned");
  await db.exec("delete from vm_bosses where id = 'stevie'");
  await db.exec(retune);
  await db.exec(rollback);
  assert.equal(await hp(), undefined, "neither direction installs Stevie");

  await db.exec(migration("STEVIE-01.sql"));
  assert.equal(await hp(), 900, "the original migration remains independent");
  const secret = "stevie-retune-local-test-password";
  const player = await db.rpc("vm_register", { p_secret: secret });
  const auth = { p_player: player, p_secret: secret };
  const world = await db.rpc("vm_create_world", { ...auth, p_name: "Stevie retune" });
  const char = await db.rpc("vm_create_character", { ...auth, p_name: "Stevie tester", p_look: {} });
  const member = { ...auth, p_world: world.id, p_char: char.id };
  await db.rpc("vm_enter", member);
  await db.pg.query(`
    insert into vm_worlds (code, name, owner, boss, flags)
    values ('retuned', 'Finished', $1, '{"stevie":{"hp":0,"max":900,"dead":true,"fight":2}}', '{"stevie":true}');
  `, [player]);
  await db.pg.query("update vm_worlds set boss = $1 where id = $2", [{ stevie: { hp: 400, max: 900, dead: false, fight: 3 } }, world.id]);
  const worlds = async () => (await db.pg.query("select id, boss, flags, updated_at from vm_worlds order by id")).rows;
  const before = await worlds();
  await db.exec(retune);
  assert.equal(await hp(), 3200);
  await db.exec(retune);
  assert.equal(await hp(), 3200);
  assert.deepEqual(await worlds(), before);
  await db.exec(rollback);
  assert.equal(await hp(), 900);
  assert.deepEqual(await worlds(), before);

  await db.exec("update vm_bosses set hp = 1000 where id = 'stevie'");
  await db.exec(retune);
  await db.exec(rollback);
  assert.equal(await hp(), 1000, "neither direction overwrites an unexpected retune");
  await db.exec("update vm_bosses set hp = 900 where id = 'stevie'");
  await db.exec(retune);
  const reset = await db.rpc("vm_boss_reset", { ...member, p_boss: "stevie" });
  assert.deepEqual([reset.stevie.hp, reset.stevie.max, reset.stevie.fight], [3200, 3200, 4]);
});
