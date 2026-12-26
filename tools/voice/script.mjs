/**
 * VOICE-01: the script, for people to read. Who everybody is, what they can be asked, what they say among themselves, and what is said
 * at a boss fight. Printed from the game itself, so it is never behind it.
 *
 *   node --experimental-strip-types --no-warnings tools/voice/script.mjs --out <folder> [--place Hearthfen]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { SCENES } from "../../web/src/voice/scenes/index.ts";
import { DIALOGUES } from "../../web/src/game/data/dialogues.ts";
import { FOLK } from "../../web/src/game/data/folk/index.ts";
import { repliesOf } from "../../web/src/game/systems/dialogue/dialogue.ts";
import { PEOPLE, allLines } from "./lines.mjs";
import { CAST } from "./shared.mjs";

const { values: o } = parseArgs({ options: { out: { type: "string" }, place: { type: "string", default: "Hearthfen" } } });
if (!o.out) throw new Error("where to? --out <folder>");
mkdirSync(o.out, { recursive: true });
const write = (name, parts) => { writeFileSync(join(o.out, name), `${parts.flat(Infinity).filter((x) => x !== null).join("\n")}\n`); console.log(join(o.out, name)); };

const named = (id) => CAST[id]?.name ?? PEOPLE.get(id)?.name ?? id;
const here = [...PEOPLE].filter(([, p]) => p.place === o.place).map(([id]) => id);
const ALL = allLines();
/** what this person says at a moment of the kind the line list names */
const at = (id, where) => ALL.filter((l) => l.who === id && l.where.some((w) => where.test(w))).map((l) => l.text);
const list = (title, lines) => (lines.length ? ["", `**${title}**`, "", ...lines.map((t) => `- ${t}`)] : []);

/** what they answer: all of it, or one of several */
const answer = (n) => [...n.lines, ...(n.pick ? [n.pick.map((t) => `“${t}”`).join(" or ")] : [])].join(" ");
/** a conversation from here on: what you may say in bold, and what comes back. Each answer is printed once. */
function talk(g, choices, seen, depth = 0) {
  return choices.flatMap((c) => {
    const to = c.to && g.nodes[c.to], line = `${"    ".repeat(depth)}- **${c.text}**`;
    if (!to) return [`${line} *(and you are off)*`];
    if (seen.has(c.to)) return [`${line} *(as above)*`];
    seen.add(c.to);
    return [`${line} ${answer(to)}`, ...talk(g, to.hub ? [] : repliesOf(g, to), seen, depth + 1)];
  });
}
function conversation(id) {
  const g = DIALOGUES[id];
  if (!g) return [];
  // the game tries the rarest opening first; to read, the everyday one comes first
  const seen = new Set(g.start.map((s) => s.to).reverse()), starts = [...seen].map((n) => g.nodes[n]);
  const asked = new Map(starts.flatMap((n) => repliesOf(g, n)).map((c) => [`${c.text}/${c.to}`, c]));
  return [...list("Begins with", starts.map(answer).filter(Boolean)), "", "**You may say**", "", ...talk(g, [...asked.values()], seen)];
}

const PROFILE = ["accent", "age", "pace", "style", "personality", "backstory", "wants", "fears", "flaw", "humour", "range"];
write(`Characters - ${o.place}.md`, [
  `# Who lives in ${o.place}`,
  here.filter((id) => CAST[id]).map((id) => {
    const c = CAST[id];
    return ["", `## ${c.name}, ${c.role.toLowerCase()}`, "", PROFILE.filter((k) => c[k]).map((k) => `- **${k[0].toUpperCase()}${k.slice(1)}:** ${c[k]}`),
      Object.entries(c.relationships ?? {}).map(([who, how]) => `- **With ${named(who)}:** ${how}`), c.jokes?.length ? `- **Running jokes:** ${c.jokes.join(", ")}` : null];
  }),
]);

write(`Conversations - ${o.place}.md`, [
  `# What you can talk about in ${o.place}`, "", "In bold: what you may say. After it: what comes back. Where several answers stand in quotation marks, one of them is said.",
  here.map((id) => ["", `## ${named(id)}`, list("When you first meet", FOLK[id]?.first ?? []), conversation(id),
    list("Notices about you, once each", (FOLK[id]?.notices ?? []).map((n) => n.line)), list("On the hour, the weather and your wounds", Object.values(FOLK[id]?.remarks ?? {}).flat()),
    list("When a boss has fallen", Object.values(FOLK[id]?.news ?? {})), list("As you walk away", FOLK[id]?.byes ?? []), list("Calls out as you pass", at(id, /^calls out/))]),
]);

write(`Overheard - ${o.place}.md`, [
  `# What ${o.place} says to itself`, "", "Played out by the people themselves when you come near. Each is heard once, and then again only when there is nothing new.",
  SCENES.filter((s) => s.cast.some((id) => here.includes(id))).map((s, i) => ["", `## ${i + 1}. ${s.cast.map(named).join(", ")}`, "", s.lines.map(([who, text]) => `**${named(who)}:** ${text}  `)]),
]);

const goat = (id) => { const g = DIALOGUES[id]; return g ? [...new Map(Object.values(g.nodes).flatMap((n) => repliesOf(g, n)).filter((c) => JSON.stringify(c.if ?? "").includes("goat_on")).map((c) => [c.to, c])).values()] : []; };
if (o.place === "Hearthfen") write("Funny side quest - Harl's goat.md", [
  "# Harl's goat", "", "Harl has lost Agnes. Somebody has her, half the village knows it, and nobody is telling him. What you say to him decides how it ends, and he lives with it from the next morning on.",
  "", "## Harl", conversation("v1"),
  here.filter((id) => id !== "v1" && goat(id).length).map((id) => ["", `## ${named(id)}`, "", talk(DIALOGUES[id], goat(id), new Set())]),
]);

write("Bosses.md", [
  "# What is said at the boss fights today", "", "Boe is a dog: he never speaks. What is told about somebody, and not said by them, is the narrator's.",
  Object.keys(CAST).filter((id) => ALL.some((l) => l.who === id && l.channel === "boss")).map((id) => list(named(id), ALL.filter((l) => l.who === id && l.channel === "boss").map((l) => `${l.text} *(${l.where.join("; ")})*`))),
]);
