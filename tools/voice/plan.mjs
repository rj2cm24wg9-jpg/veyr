/**
 * VOICE-01: what has to be recorded now, and what it would cost: every line of a cast person that has no recording, or
 * whose words, direction, voice, model or settings are no longer the ones it was made from.
 *
 *   node --experimental-strip-types tools/voice/plan.mjs [--place Hearthfen] [--who mara] [--own]
 *   node --experimental-strip-types tools/voice/plan.mjs --place Hearthfen --max-credits 20000 --out /tmp/batches
 *
 * With --out it writes batches ready for the connector (README.md). It never records anything and cannot: whether and
 * when that is done is for the owner to say.
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { check } from "./delivery.mjs";
import { allLines } from "./lines.mjs";
import { CAST, MODEL, PICK, args, count, hashOf, picks, promptOf, readDelivery, readManifest, recorded, stop, table } from "./shared.mjs";

/** what eleven_v4 costs, near enough: directions are characters too */
const CREDITS_A_CHARACTER = 0.5;
/** as many as go through one list node at a time */
const BATCH = 64;

const o = args({ ...PICK, "max-credits": { type: "string" }, out: { type: "string" } }).values;
const lines = allLines().filter(picks(o)), have = recorded(readManifest());
if (!lines.length) stop("the game has no such lines: lines.mjs lists the places and the people");

const rows = [["who", "lines", "again", "characters", "credits", ""]], due = [], waiting = [];
const credits = (items) => Math.ceil(items.reduce((n, i) => n + i.prompt.length, 0) * CREDITS_A_CHARACTER);
const row = (name, items, note = "") => rows.push([name, count(items.length), count(items.filter((i) => i.again).length), count(items.reduce((n, i) => n + i.prompt.length, 0)), count(credits(items)), note]);

for (const who of new Set(lines.map((l) => l.who))) {
  const { voice, settings } = CAST[who] ?? {}, mine = lines.filter((l) => l.who === who);
  if (!voice) { waiting.push([who, mine]); continue; }
  const items = mine.map((l) => ({ key: l.key, text: l.text, prompt: promptOf(who, l.text), again: have.has(`${who}/${l.key}`) }))
    .filter((i) => have.get(`${who}/${i.key}`)?.hash !== hashOf({ ...i, voice_id: voice.id, model: MODEL, settings }));
  if (!items.length) continue;
  due.push({ who, voice_id: voice.id, model: MODEL, settings, items });
  row(who, items, voice.name);
}
const all = due.flatMap((d) => d.items), total = credits(all);
if (due.length) {
  row("all", all);
  table(rows, [1, 2, 3, 4]);
} else console.log(lines.some((l) => CAST[l.who]?.voice) ? "Nothing to record: whoever has a voice has said everything." : "Nothing to record: nobody here has a voice yet.");
if (waiting.length) {
  // what they would cost, once they have a voice: nobody has to be cast to ask
  const cost = (mine) => credits(mine.map((l) => ({ prompt: CAST[l.who] ? promptOf(l.who, l.text) : l.text })));
  console.log(`\nNot cast yet, so left out: ${waiting.map(([who, mine]) => `${who} (${count(mine.length)} lines, ${count(cost(mine))} credits${CAST[who] ? "" : ", no profile either"})`).join(", ")}`);
  console.log(`All of those: ${count(waiting.reduce((n, [, mine]) => n + mine.length, 0))} lines, about ${count(cost(waiting.flatMap(([, mine]) => mine)))} credits.`);
}

if (o.out) {
  const most = Number(o["max-credits"]), wrong = check(readDelivery(), allLines());
  if (wrong.length) stop(`\nNo batches written: a wrong direction is a wasted take. See delivery.mjs.`);
  if (!(most > 0)) stop("\nNo batches written: say what the owner has agreed to with --max-credits.");
  if (total > most) stop(`\nNo batches written: about ${count(total)} credits, and ${count(most)} are allowed. Pick fewer with --place or --who.`);
  if (existsSync(o.out) && readdirSync(o.out).length) stop(`\nNo batches written: ${o.out} is not empty.`);
  mkdirSync(o.out, { recursive: true });
  let files = 0;
  for (const { items, ...how } of due) for (let i = 0; i < items.length; i += BATCH) {
    const part = items.slice(i, i + BATCH).map(({ key, text, prompt }) => ({ key, text, prompt }));
    writeFileSync(join(o.out, `${how.who}-${i / BATCH + 1}.json`), JSON.stringify({ ...how, items: part }, null, 2) + "\n");
    files++;
  }
  console.log(`\n${files} batches in ${o.out}. Nothing has been recorded: the owner decides that, and how much it may cost.`);
}
