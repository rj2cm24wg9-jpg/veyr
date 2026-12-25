// Offline only. Read the five shipped rosters without instantiating the 3D client.
import { readFileSync, writeFileSync } from "node:fs";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const game = new URL("../../../game/", import.meta.url);
const read = file => readFileSync(new URL(file, game), "utf8");
const source = read("play/npcs.ts");
const result = await build({ stdin: { loader: "ts", resolveDir: fileURLToPath(game), contents: `
${source.slice(source.indexOf("export const NPCS:"), source.indexOf("export class Npc"))}
export * from "./world/zones/kingdom_npcs";
export * from "./world/zones/mire_npcs";
export * from "./world/zones/waste_npcs";
export * from "./data/quests";
export * from "./data/dialogues";
export * from "./data/npc-reactions";
export * from "./data/second-bell";
export * from "./content";
export * from "./play/village-life";
export * from "./play/village-dusk";
export * from "./play/village-noon";
` }, bundle: true, write: false, format: "esm", platform: "node" });
const d = await import("data:text/javascript;base64," + Buffer.from(result.outputFiles[0].contents).toString("base64"));
const actors = [...d.NPCS, ...d.VOSS_NPCS, ...d.KINGDOM_NPCS, ...d.MIRE_NPCS, ...d.WASTE_NPCS];
const rows = [];
const script = read("Game.ts");
for (const { id, name, role, lines, after } of actors) {
  const add = (questState, list = []) => list.forEach((line, index) => {
    const hash = createHash("sha256").update(id + "\0" + line).digest("hex").slice(0, 20);
    rows.push({ id: [id,questState,index].join("."), npc:id, name, role, profile:id, questState,
      line, subtitle:line, range:12, clip:hash });
  });
  const keys = id === "tanic" ? ["tanicHello","tanicKnife","tanicAfter","tanicCookie"] :
    id.startsWith("child") ? ["child","childAfter"] : id.startsWith("guard") ? ["guard","guardOpen"] :
    id === "hale" ? ["haleShut","haleOpen"] : [id];
  for (const key of keys) add("topic."+key, d.MORE_LINES[key]);
  if (id === d.WIFE.id) for (const beat of ["initial","bowl","knocks","lunch","home","cookie","hand"])
    add("bell."+beat, d.wifeLines([beat], ["cookie","hand"].includes(beat)));
  for (const [node, data] of Object.entries(d.DIALOGUES[id]?.nodes ?? {})) add("node."+node, data.lines);
  add("idle", lines);
  if (/^v[123]$/.test(id)) add("villager", d.MORE_LINES.villager);
  if (after) add("flag."+after.flag, after.lines);
  if (["bran","merren"].includes(id)) {
    const branch = script.split('else if (id === "' + id + '") {')[1].split("else lines = pick")[0];
    for (const [,kind,q,line] of branch.matchAll(/is(Done|Active)\(quests, "(\w+)"\)\) lines = (\[".*?"\]);/g))
      add(kind+"."+q, JSON.parse(line));
  }
  for (const q of d.QUESTS) {
    if (q.giver === id) add(q.id+".offer",q.offer);
    q.steps.forEach((step,i) => {
      if (step.npc === id) add(q.id+".ready."+i,step.lines);
    });
    if (q.steps.at(-1)?.npc === id) add(q.id+".thanks", q.thanks);
  }
  for (const pool of ["HAILS","MORNING_HAILS","NOON_HAILS","EVENING_HAILS"]) add(pool,d[pool][id]);
  for (const pool of ["BOSS_NEWS","ROAD_NEWS"])
    for (const [flag,line] of Object.entries(d[pool][id] ?? {})) add(pool+"."+flag,[line]);
  if (!rows.some(r=>r.npc===id)) add("villager",d.MORE_LINES.villager);
}
const ids = actors.map(a=>a.id);
if (new Set(ids).size !== ids.length || ids.some(id=>!rows.some(r=>r.npc===id))) throw Error("Roster mismatch");
const data = "[\n"+rows.map(r=>JSON.stringify(r)).join(",\n")+"\n]\n";
if (process.argv.includes("--write")) writeFileSync(new URL("manifest.json",import.meta.url),data);
else if (data !== readFileSync(new URL("manifest.json",import.meta.url),"utf8")) throw Error("Stale manifest");
console.log(ids.length, "actors", rows.length, "lines", new Set(rows.map(r=>r.clip)).size, "clips");
