// The shipping game's own realm (web/server/schema.sql + seed.sql) in an in-process Postgres, for the seed export and
// for the recordings the Godot test replays. Reads web/; never writes there.
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const root = join(here, "../../..");
const web = join(root, "web");

/** web/node_modules: this checkout's, or that of a checkout this one sits inside (a git worktree). */
const modules = (() => {
  for (let dir = root; ; dir = dirname(dir)) {
    if (existsSync(join(dir, "web/node_modules/@electric-sql/pglite"))) return join(dir, "web/node_modules");
    if (dir === dirname(dir)) throw new Error("PGlite not found: run npm ci in web/");
  }
})();
// the web game's files name their packages ("three"): find those there too
registerHooks({
  resolve: (name, context, next) => /^[@a-z]/.test(name) && !name.includes(":")
    ? next(name, { ...context, parentURL: pathToFileURL(join(modules, "_.js")).href }) : next(name, context),
});

const zones = () => import(pathToFileURL(join(web, "src/game/data/zones.ts")).href);

/** The two Burger Land doors that single player moves (web/src/net/solo-portal-seed.ts). */
export async function soloPortals() {
  const { REALM_BURGER_PORTALS, SOLO_BURGER_PORTALS, toWorld } = await zones();
  return {
    removed: REALM_BURGER_PORTALS.map((p) => p.id),
    rows: SOLO_BURGER_PORTALS.map((p) => ({
      id: p.id, from_zone: p.from, x: toWorld(p.from, p.x, p.z).x, z: p.z, r: p.r,
      to_zone: p.to, tx: toWorld(p.to, p.tx, p.tz).x, tz: p.tz, flag: null,
    })),
  };
}

// Chance, time and new ids go through three functions a test can set. The schema's text is what is changed, not its
// rules: every random(), now(), clock_timestamp() and gen_random_uuid() is the server's own call, in its own place.
const CONTROLLED = `
create schema if not exists t;
create table if not exists t.clock (one int primary key default 1, at timestamptz not null);
insert into t.clock (at) values ('2026-01-01T00:00:00Z') on conflict do nothing;
create table if not exists t.dice (i bigint primary key, v double precision not null);
create sequence if not exists t.roll minvalue 0 start 0;
create sequence if not exists t.ids;
create or replace function t.now() returns timestamptz language sql stable as $$ select at from t.clock $$;
create or replace function t.random() returns double precision language plpgsql volatile as $$
declare v_i bigint := nextval('t.roll'); v double precision;
begin
  select d.v into strict v from t.dice d where d.i = v_i;
  return v;
end $$;
create or replace function t.uuid() returns uuid language sql volatile as $$
  select ('00000000-0000-4000-8000-' || lpad(to_hex(nextval('t.ids')), 12, '0'))::uuid $$;
`;

export function controlled(sql) {
  return sql
    .replace(/\bgen_random_uuid\(\)/g, "t.uuid()")
    .replace(/\bclock_timestamp\(\)/g, "t.now()")
    .replace(/(?<![.\w])now\(\)/g, "t.now()")
    .replace(/(?<![.\w])random\(\)/g, "t.random()");
}

/**
 * Opens the realm. `solo` makes it the single player one, as web/src/net/solo.ts does (its rules see vm_solo_meta);
 * `controlled` puts chance, time and ids in the test's hands.
 */
export async function openRealm({ solo = false, control = false } = {}) {
  const { PGlite } = await import("@electric-sql/pglite");
  const pg = new PGlite();
  const text = (file) => readFileSync(join(web, "server", file), "utf8");
  if (control) await pg.exec(CONTROLLED);
  if (solo) await pg.exec("create table if not exists vm_solo_meta (k text primary key, v text not null)");
  await pg.exec(control ? controlled(text("schema.sql")) : text("schema.sql"));
  await pg.exec(control ? controlled(text("seed.sql")) : text("seed.sql"));
  if (solo) {
    const { removed, rows } = await soloPortals();
    for (const id of removed) await pg.query("delete from vm_portals where id = $1", [id]);
    for (const p of rows) {
      await pg.query("insert into vm_portals (id, from_zone, x, z, r, to_zone, tx, tz, flag) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
        [p.id, p.from_zone, p.x, p.z, p.r, p.to_zone, p.tx, p.tz, p.flag]);
    }
  }
  return pg;
}
