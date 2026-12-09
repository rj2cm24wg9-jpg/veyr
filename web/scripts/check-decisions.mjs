// P0-02: every owner decision a task card cites must have a row in DECISIONS.md with a valid status.
import { readFileSync } from "node:fs";
const root = new URL("../../Docs/programme/", import.meta.url);
const rows = new Map([...readFileSync(new URL("DECISIONS.md", root), "utf8").matchAll(/^\| (D\d+) \|(.*)\|$/gm)].map((m) => [m[1], m[2].split("|")[3].trim()]));
const tasks = JSON.parse(readFileSync(new URL("backlog-src/tasks.json", root), "utf8")).tasks;
let bad = 0;
for (const [id, st] of rows) if (!["open", "approved", "rejected"].includes(st)) { console.error(`${id}: status "${st}" is not open, approved or rejected`); bad = 1; }
for (const [id, t] of Object.entries(tasks)) for (const d of t.decisions) if (!rows.has(d)) { console.error(`${id} cites ${d}, which is not in DECISIONS.md`); bad = 1; }
console.log(`${rows.size} decisions, ${[...rows.values()].filter((s) => s === "open").length} open`);
process.exit(bad);
