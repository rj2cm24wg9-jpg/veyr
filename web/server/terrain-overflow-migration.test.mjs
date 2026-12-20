import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const historical = [
  ["GP-mining.sql", "256d82c307c4db52c734a324d5daf2ca665ccbec14a66b0269cc57e2250e5b31"],
  ["GP-timber.sql", "f6a8de34cfaf5fa5714c8a9aab2ea96f8c21683d6e74f2aa151ef0efe8406bdc"],
  ["MP-60_trading.sql", "544efb5fa0ffedb5e5bbf189fec51117c276ba8a2f017c894ba7c437273994c5"],
];
const read = (file) => readFileSync(new URL(file, import.meta.url));
const schema = read("./schema.sql").toString("utf8");
const legacy = historical.map(([file]) => read("./migrations/" + file));
const overflowName = "./migrations/GP-terrain_overflow.sql";
const overflow = read(overflowName).toString("utf8");
const affected = ["vm_gather", "vm_ground_near", "vm_mine", "vm_pickup", "vm_terrain_overflow", "vm_terrain_room"];
const functions = (sql) => [...sql.matchAll(/^create or replace function (\w+)\([\s\S]*?\$\$;/gm)].map(([sql, name]) => [name, sql]);
const fromSchema = new Map(functions(schema));
const fromLegacy = new Map(legacy.flatMap((sql) => functions(sql.toString("utf8"))));

function assertLatest(chain) {
  const latest = new Map(chain.flatMap(functions));
  for (const name of affected) {
    assert.ok(fromSchema.has(name), `${name}: missing schema definition`);
    assert.ok(latest.has(name), `${name}: missing migration definition`);
    assert.equal(latest.get(name), fromSchema.get(name), `${name}: latest migration differs from schema.sql`);
  }
}

test("mining, timber and MP-60 migrations remain byte-identical to their cb866a3 baselines", () => {
  for (const [[file, hash], bytes] of historical.map((baseline, i) => [baseline, legacy[i]])) {
    assert.equal(createHash("sha256").update(bytes).digest("hex"), hash, file);
  }
});

test("MP-60 still mirrors the unmodified part of the schema's trading section word for word", () => {
  const from = "-- ------------------------------------------------------------------ MP-60: trading and dropping between players";
  const section = schema.slice(schema.indexOf(from), schema.indexOf("-- ------------------------------------------------------------------ privileges"));
  const beforeOverflow = section
    .replace("-- The local SoloBackend creates vm_solo_meta before loading this schema. Hosted realms keep their existing rules.\n" + fromSchema.get("vm_terrain_room") + "\n\n", "")
    .replace("-- The ledger records no inventory sender for terrain yield; dropper still owns the pickup grace period.\n" + fromSchema.get("vm_terrain_overflow") + "\n\n", "")
    .replace(fromSchema.get("vm_ground_near"), () => fromLegacy.get("vm_ground_near"))
    .replace(fromSchema.get("vm_pickup"), () => fromLegacy.get("vm_pickup"));
  assert.ok(section.length > 5000 && legacy[2].toString("utf8").includes(beforeOverflow));
});

test("the terrain migration carries the current definitions and rejects missing or drifted SQL", () => {
  const chain = legacy.map((sql) => sql.toString("utf8"));
  assert.deepEqual(functions(overflow).map(([name]) => name).sort(), affected);
  assertLatest([...chain, overflow]);
  assert.throws(() => assertLatest(chain), /vm_gather: latest migration differs from schema.sql/);
  const drifted = overflow.replace("if v_got < 1 then", "if v_got < 0 then");
  assert.throws(() => assertLatest([...chain, drifted]), /vm_gather: latest migration differs from schema.sql/);
});

test("the terrain rollout replays twice over the historical chain and matches the fresh schema including grants", async () => {
  const pg = new PGlite();
  const definitions = () => pg.query(
    `select p.proname, pg_get_functiondef(p.oid) as definition, p.proacl::text as acl
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = any($1::text[]) order by p.proname`,
    [affected],
  );
  try {
    await pg.exec("create role anon; create role authenticated;");
    await pg.exec(schema);
    const fresh = (await definitions()).rows;
    await pg.exec("drop function vm_terrain_overflow(vm_members, text, int), vm_terrain_room(uuid, text, boolean);");
    for (const migration of legacy) await pg.exec(migration.toString("utf8"));
    assert.deepEqual((await definitions()).rows.map((row) => row.proname), affected.filter((name) => fromLegacy.has(name)));
    await pg.exec(overflow);
    await pg.exec(overflow);
    assert.deepEqual((await definitions()).rows, fresh);
    for (const role of ["anon", "authenticated"]) {
      const { rows } = await pg.query("select has_function_privilege($1, 'vm_terrain_overflow(vm_members, text, int)', 'execute') as allowed", [role]);
      assert.equal(rows[0].allowed, false, role);
    }
  } finally {
    await pg.close();
  }
});
