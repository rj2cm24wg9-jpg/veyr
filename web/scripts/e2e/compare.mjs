// E2E-03: the bot's XP at each point the simulator predicts, beside the simulator's figure for the same kill share.
//   node --experimental-strip-types scripts/e2e/compare.mjs <report dir or report.json> [<another> …]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PROFILES, loadData, model } from "../sim/campaign.mjs";

const data = await loadData();
const m = model(data);
const main = PROFILES.filter((p) => p.sides.size === 0 && !p.reclear);
const pct = (bot, sim) => ((100 * (bot - sim)) / sim).toFixed(0) + "%";
const fmt = (o) => Object.entries(o).map(([k, n]) => `${k} ${+n.toFixed(1)}`).join(", ") || "-";

/** what the simulator has the profile kill in Act I, by kind */
function simKills(p) {
  const zones = new Set(["over", "castle"]);
  const flagged = new Set(Object.values(data.flagMobs));
  const out = {};
  for (const s of data.spawns) if (zones.has(s.zone)) out[s.kind] = (out[s.kind] ?? 0) + (flagged.has(s.key) ? Math.max(1, p.k) : p.k);
  return out;
}

const rows = [];
for (const dir of process.argv.slice(2)) {
  const r = JSON.parse(readFileSync(dir.endsWith(".json") ? dir : join(dir, "report.json"), "utf8"));
  const p = main.find((x) => x.k === r.hunt);
  if (!p) throw new Error(`${dir}: no main-quest profile kills ${r.hunt} of the foes`);
  const at = (name) => r.checkpoints.find((c) => c.name.endsWith(name));
  const points = [
    ["Cookie fight starts", at("q_cookie-step2"), m.bossLevels(p)[0].xp],
    ["Act I ends (q_gate turned in)", at("q_gate-step2"), m.run(p)[0].end],
  ];
  for (const [what, c, sim] of points)
    rows.push(`| ${r.hunt} | ${what} | ${c ? c.xp : "not reached"} | ${sim} | ${c ? pct(c.xp, sim) : "-"} | ${c ? "L" + c.level : "-"} | ${c ? fmt(c.kills) : "-"} | ${fmt(simKills(p))} |`);
  const last = r.checkpoints.at(-1);
  rows.push(`| ${r.hunt} | whole run | ${last.wallSeconds} s on the clock, ${last.deaths} deaths, ${r.bossRuns.length} Cookie attempts | | | | | |`);
}
console.log("| Kill share | Point | Bot XP | Simulator XP | Bot vs simulator | Bot level | Bot's kills | Simulator's kills (Act I zones) |");
console.log("| --- | --- | ---: | ---: | ---: | --- | --- | --- |");
console.log(rows.join("\n"));
