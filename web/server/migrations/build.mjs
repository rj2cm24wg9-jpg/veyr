// Writes the realm migrations from schema.sql. rpc.test.mjs checks they are current and re-applicable.
import { readFileSync, writeFileSync } from "node:fs";

const here = new URL(".", import.meta.url);
export const FILE = new URL("./MP-03_runner_lease.sql", here);
export const HP_FILE = new URL("./MP-06_hp_bounds.sql", here);

/** The statement that starts at the line beginning with `start`, up to the line that ends it. */
function cut(src, start, end = /\$\$;\s*$/) {
  const lines = src.split("\n");
  const i = lines.findIndex((l) => l.startsWith(start));
  if (i < 0) throw new Error("not in schema.sql: " + start);
  let j = i;
  while (!end.test(lines[j])) j++;
  return lines.slice(i, j + 1).join("\n");
}

export function build(src = readFileSync(new URL("../schema.sql", here), "utf8")) {
  const fn = (name) => cut(src, `create or replace function ${name}(`);
  const claim = fn("vm_claim_runner").replace(/^  -- MP-05: issued IDs[^\n]*\n[\s\S]*?^  end if;\n/m, "");
  const heartbeat = fn("vm_heartbeat").replace("  perform vm_save_health(p_char, p_hp, p_play);", [
    "  update vm_characters set hp = least(greatest(coalesce(p_hp, hp), 0), max_hp),",
    "                           play_seconds = play_seconds + least(greatest(coalesce(p_play, 0), 0), 60), updated_at = now()",
    "    where id = p_char;",
  ].join("\n"));
  return [
    "-- MP-03 runner lease: what a realm built before it needs. Cut from web/server/schema.sql by",
    "-- web/server/migrations/build.mjs; do not edit by hand. Safe to run more than once. Running the",
    "-- whole of schema.sql does the same and more.",
    "begin;",
    ...["run_zone text", "run_cid text", "run_until timestamptz"].map((c) => cut(src, `alter table vm_members add column if not exists ${c};`, /;\s*$/)),
    fn("vm_lease_ms"), fn("vm_lease_of"), claim, heartbeat, fn("vm_leave"),
    "-- the client may call vm_claim_runner; everything internal stays closed",
    "do $$\n" + cut(src, "declare f record; api text[] := array[", /^end \$\$;\s*$/),
    "commit;",
    "",
  ].join("\n\n");
}

export function buildHp(src = readFileSync(new URL("../schema.sql", here), "utf8")) {
  return [
    "-- MP-06 bounded HP persistence; apply after MP-03. Generated from schema.sql by build.mjs.",
    "-- Safe to run more than once; no existing saved HP is changed.",
    "begin;",
    ...["last_hp_at", "hp_heal_overflow"].map((c) => cut(src, `alter table vm_characters add column if not exists ${c} `, /;\s*$/)),
    ...["vm_sync_stats", "vm_save_health", "vm_heartbeat", "vm_rest", "vm_use", "vm_died"].map((name) => cut(src, `create or replace function ${name}(`)),
    "do $$\n" + cut(src, "declare f record; api text[] := array[", /^end \$\$;\s*$/),
    "commit;",
  ].join("\n\n") + "\n";
}

if (import.meta.url === new URL(process.argv[1], "file://").href) {
  writeFileSync(FILE, build());
  console.log("wrote " + FILE.pathname);
  writeFileSync(HP_FILE, buildHp());
  console.log("wrote " + HP_FILE.pathname);
}
