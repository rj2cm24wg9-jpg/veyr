/**
 * VOICE-01: every line somebody in the game can be heard to say, read out of the game's own data. Nothing is listed by
 * hand, so a line that is added, changed or dropped in the game is added, changed or dropped here.
 *
 *   node --experimental-strip-types tools/voice/lines.mjs [--place Hearthfen] [--who mara] [--own] [--missing] [--json]
 *
 * It follows the two places that decide: `talkTo` and `opener` in web/src/game/Game.ts (which words) and
 * web/src/voice/speech.ts (whose voice is asked for). What the game only shows is left out: narration under somebody's
 * name (Tanic's coal, goods handed over), sentences with numbers in them, notes on the screen, signs, and the roadside
 * meetings, where nobody stands.
 */
import { readFileSync } from "node:fs";
import { lineKey, plain } from "../../web/src/voice/key.ts";
import { CROWD_VOICES } from "../../web/src/voice/crowd.ts";
import { SCENES } from "../../web/src/voice/scenes/index.ts";
import { LINES, MORE_LINES } from "../../web/src/game/content.ts";
import { BOSSES } from "../../web/src/game/data/bosses.ts";
import { bossTune } from "../../web/src/game/data/bosstune.ts";
import { DIALOGUES } from "../../web/src/game/data/dialogues.ts";
import { FOLK } from "../../web/src/game/data/folk/index.ts";
import { BOSS_ORDER, TROPHY_REMARKS, latestBossNews } from "../../web/src/game/data/npc-reactions.ts";
import { QUESTS } from "../../web/src/game/data/quests.ts";
import { REMARK_IDS, RUMOURS, remark } from "../../web/src/game/data/renown.ts";
import { wifeLines } from "../../web/src/game/data/second-bell.ts";
import { ZONES } from "../../web/src/game/data/zones.ts";
import { ambientRemark, newTalkMemory, speakerPick } from "../../web/src/game/play/npc-dialogue.ts";
import * as dusk from "../../web/src/game/play/village-dusk.ts";
import { hailsOf } from "../../web/src/game/play/village-hails.ts";
import * as life from "../../web/src/game/play/village-life.ts";
import * as noon from "../../web/src/game/play/village-noon.ts";
import { seraSays } from "../../web/src/game/systems/cap-loop.ts";
import { repliesOf } from "../../web/src/game/systems/dialogue/dialogue.ts";
import { linesOf } from "../../web/src/game/systems/dialogue/folk.ts";
import { KINGDOM_NPCS } from "../../web/src/game/world/zones/kingdom_npcs.ts";
import { MIRE_NPCS } from "../../web/src/game/world/zones/mire_npcs.ts";
import { WASTE_NPCS } from "../../web/src/game/world/zones/waste_npcs.ts";
import { CAST, PICK, args, at, count, isMain, picks, readManifest, recorded, table } from "./shared.mjs";

const source = (file) => readFileSync(at(`web/src/game/${file}`), "utf8");
const STRING = String.raw`"(?:[^"\\]|\\.)*"`;
/** A table in a module that only loads in a browser, read from its text. */
function tableIn(file, opening) {
  const text = source(file), from = text.indexOf(opening) + opening.length;
  if (from < opening.length) throw new Error(`${file} no longer has "${opening}": lines.mjs reads that table from the text`);
  return new Function(`return ${text.slice(from, text.indexOf("\n]", from) + 2)}`)();
}

/** Where people live, who they are, and what the sky does there: no snow in the mire, nothing but fog over the ash. */
const LANDS = [
  { place: "Hearthfen", people: tableIn("play/npcs.ts", "export const NPCS: NpcDef[] = ") },
  { place: "The Kingsroad", people: tableIn("play/npcs.ts", "export const VOSS_NPCS: NpcDef[] = ") },
  { place: "Harrenvale", people: KINGDOM_NPCS },
  { place: "The Dark Mire", people: MIRE_NPCS, never: ["snow"] },
  { place: "The Undead Wasteland", people: WASTE_NPCS, never: ["snow", "storm", "rain"] },
];
/** everybody who stands somewhere: id -> what the game calls them, and where that is */
export const PEOPLE = new Map(LANDS.flatMap((l) => l.people.map((p) => [p.id, { name: p.name, role: p.role, place: l.place }])));

/** A condition of dialogue.ts in words, for whoever directs the line. */
const when = (c) => Object.entries(c).map(([k, v]) => {
  if (k === "all" || k === "any") return `(${v.map(when).join(k === "all" ? " and " : " or ")})`;
  if (k === "night") return v ? "it is night" : "it is day";
  if (k === "has") return `carrying ${v[1]} ${v[0]}`;
  if (k === "killed") return `killed ${v[1]} of ${v[0].join("/")}`;
  return `${k} ${v}`;
}).join(" and ");

const all = new Map();
function add(who, text, where, channel = "voice") {
  const key = lineKey(who, text), had = all.get(`${who}/${key}`);
  if (!had) {
    const place = PEOPLE.get(who)?.place ?? CAST[who]?.place;
    if (!place) throw new Error(`${who} speaks, and is neither one of the game's people nor in cast.json: "${text}"`);
    all.set(`${who}/${key}`, { who, key, text, where: [where], channel, place });
  }
  else if (plain(had.text) !== plain(text)) throw new Error(`two lines of ${who} came to the same name, ${key}: change a word in one of them\n  ${had.text}\n  ${text}`);
  else if (!had.where.includes(where)) had.where.push(where);
}
const say = (who, lines, where) => { for (const t of lines) add(who, t, where); };

// ---------------------------------------------------------------- quests

for (const q of QUESTS) {
  const after = q.requires.map((id) => QUESTS.find((x) => x.id === id).name);
  say(q.giver, q.offer, `offers "${q.name}"${after.length ? `, after "${after.join('" and "')}"` : ""}, from level ${q.level}`);
  q.steps.forEach((s, i) => say(s.npc, s.lines ?? [], `"${q.name}", step ${i + 1}: ${s.text}`));
  // whoever takes the last step gives the thanks; when it is not a person, nobody does
  const last = q.steps.at(-1);
  if (last.k === "talk" || last.k === "give") say(last.npc, q.thanks, `"${q.name}" is done`);
}

// ---------------------------------------------------------------- conversations with replies, and people's own words

for (const [who, g] of Object.entries(DIALOGUES)) {
  const ways = Object.fromEntries(Object.keys(g.nodes).map((id) => [id, new Set()]));
  for (const s of g.start) ways[s.to].add(s.if ? `opens the talk when ${when(s.if)}` : "opens the talk");
  for (const n of Object.values(g.nodes)) for (const c of repliesOf(g, n)) if (c.to) ways[c.to].add(`answers "${c.text}"${c.if ? ` (${when(c.if)})` : ""}`);
  for (const [id, n] of Object.entries(g.nodes)) say(who, [...n.lines, ...(n.pick ?? [])], [...ways[id]].join("; "));
}
for (const f of Object.values(FOLK)) {
  say(f.id, f.first ?? [], "the first time you ever speak");
  say(f.id, f.byes ?? [], "now and then, as you walk away");
}
for (const id of PEOPLE.keys()) for (const [hour, time] of [[7, "of a morning"], [10, "by day"], [12.5, "at midday"], [19, "of an evening"]]) say(id, hailsOf(id, hour) ?? [], `calls out as you pass, ${time}`);

// two lines in one: ui/CapTalk.tsx puts them up together, in place of her greeting
for (const hides of [0, 9]) add("sera", seraSays(() => hides).join(" "), `in place of her greeting while your first cap is to be made, with ${hides ? "hides enough" : "too few hides"}`);

// ---------------------------------------------------------------- everybody else: Game.ts talkTo, from the top down

const L = MORE_LINES;
say("tanic", L.tanicHello, "the first talk of all; the last of them again until you carry a blade");
say("tanic", L.tanicKnife, "shown your first blade, before he gives you Ember");
say("tanic", L.tanicAfter, "with Ember, and after it until Cookie falls");
say("tanic", L.tanicCookie, "once Cookie has fallen");

/** What is said by whoever has no conversation of their own: [the words, when]. */
const PLAIN = {
  penn: [[L.penn, "in passing"]],
  corrin: [[L.corrin, "in passing"]],
  child1: [[L.child, "in passing"], [L.childAfter, "in passing, once Cookie has fallen"]],
  child2: [[L.child, "in passing"], [L.childAfter, "in passing, once Cookie has fallen"]],
  v1: [[L.villager, "in passing"]],
  v2: [[L.villager, "in passing"]],
  v3: [[L.villager, "in passing"]],
  // what these three say while the Green Gate is shut is never heard: nobody can reach them until it opens
  hale: [[L.haleOpen, "once the Green Gate is open"]],
  guard1: [[L.guardOpen, "once the Green Gate is open"]],
  guard2: [[L.guardOpen, "once the Green Gate is open"]],
  miners_wife: [
    [wifeLines([], false), "at first"], [wifeLines(["bowl"], false), "after your first talk"], [wifeLines(["knocks"], false), "after the three knocks"],
    [wifeLines(["lunch"], false), "after the old digging was found"], [wifeLines(["home"], false), "the lid of the tin brought home"],
    [wifeLines([], true), "Cookie has fallen"], [wifeLines(["hand"], true), "Cookie has fallen, and you have seen the hand on her door"],
  ],
};
/** They say their piece and nothing before it, unless they are given a conversation. */
const BARE = new Set(["miners_wife", "hale", "guard1", "guard2"]);

/** The lines written into `talkTo` itself: person -> [what must be so, the words]. */
const written = {};
{
  const text = source("Game.ts"), from = text.indexOf("function talkTo(");
  let who = "";
  for (const row of text.slice(from, text.indexOf("\n  }\n", from)).split("\n")) {
    who = row.match(/id === "(\w+)"/)?.[1] ?? who;
    const [, state, quest, words] = row.match(new RegExp(String.raw`is(Done|Active)\(quests, "(\w+)"\)\) lines = \[(${STRING})\]`)) ?? [];
    if (words) (written[who] ??= []).push([`${state} ${quest}`, JSON.parse(words)]);
    // Tanic's coal is told, not said. Anything else spoken from there must be known here.
    else for (const s of row.match(new RegExp(STRING, "g")) ?? []) if (/ .*[.?!]"$/.test(s) && !s.startsWith('"Tanic presses')) throw new Error(`Game.ts talkTo has words lines.mjs does not know: ${s}`);
  }
}
/** Both are passed over: the person has a quest to speak of first, every time. */
const PASSED = new Set(["bran Done q_ashen", "merren Active q_ashen_mercy"]);

const SKY = { hurt: { hurt: true }, storm: { weather: "storm" }, rain: { weather: "rain" }, snow: { weather: "snow" }, fog: { weather: "fog" }, night: { hour: 23 }, dawn: { hour: 5.7 } };
for (const { people, never = [] } of LANDS) for (const d of people) {
  const own = FOLK[d.id], talks = !!DIALOGUES[d.id];
  // `opener`, and then a rumour: said ahead of a conversation, or of a line that stands alone
  if (talks || !BARE.has(d.id)) {
    for (const flag of BOSS_ORDER) {
      const news = latestBossNews(d.id, (f) => f === flag);
      if (news) add(d.id, own?.news?.[flag] ?? news.line, `news: ${flag} has fallen`);
    }
    for (const n of own?.notices ?? []) add(d.id, n.line, `once, on noticing that ${when(n.if)}`);
    for (const id of REMARK_IDS) for (const rank of [1, 2, 3]) add(d.id, remark([{ id, rank }]).line, `your highest mark is ${id}, rank ${rank}`);
    if (d.id !== "tanic" && !d.id.startsWith("child")) for (const [weapon, set] of Object.entries(TROPHY_REMARKS)) add(d.id, speakerPick(d.id, set), `sees ${weapon} in your hand`);
    for (const [kind, ctx] of Object.entries(SKY)) if (!never.includes(kind)) {
      const common = ambientRemark(newTalkMemory(), d.id, { hour: 12, weather: "clear", hurt: false, roofed: false, ...ctx });
      say(d.id, own?.remarks?.[kind]?.length ? own.remarks[kind] : [common], `a word on the moment: ${kind}`);
    }
    for (const r of Object.values(RUMOURS)) add(d.id, r.line, `a rumour: ${r.name}`);
  }
  // a conversation of their own stands in place of all the rest
  if (talks) continue;
  for (const [lines, where] of PLAIN[d.id] ?? []) say(d.id, lines, where);
  for (const [state, line] of written[d.id] ?? []) if (!PASSED.has(`${d.id} ${state}`)) add(d.id, line, `in passing, quest ${state}`);
  say(d.id, d.lines ?? [], "in passing");
  say(d.id, d.after?.lines ?? [], `in passing, once ${d.after?.flag} is set`);
}

// ---------------------------------------------------------------- the crowd

/** What everyone in the crowd may say, and when. A new table in the game has to be added here before it can be voiced. */
const COMMON = {
  MORNING_LINES: "greeting you of a morning", NOON_LINES: "greeting you at midday", EVENING_LINES: "greeting you of an evening", DOORSTEP_LINES: "at their own door of an evening",
  LAMP_LINES: "lighting the lanterns", DOUSE_LINES: "putting the lanterns out", NIGHT_LINES: "going in for the night", OFF_LINES: "setting off of a morning",
  CALL_LINES: "calling across to a neighbour", ANSWER_LINES: "answering a neighbour", MEET_LINES: "meeting somebody on the way", DOWN_LINES: "putting the work down at midday",
  SIT_LINES: "sitting down to eat", REPLY_LINES: "making room at the table", BACK_LINES: "getting up from the table", PART_LINES: "at the end of the day", TILL_LINES: "answering at the end of the day",
};
const lamplit = new Set(life.HEARTHFEN_LIFE.filter((j) => dusk.EVENINGS[j.id]?.lamps).map((j) => CROWD_VOICES[j.id]));
for (const j of life.HEARTHFEN_LIFE) {
  say(CROWD_VOICES[j.id], j.lines, `crowd, ${j.id}: greeting you`);
  for (const s of j.stops) say(CROWD_VOICES[j.id], s.say ?? [], `crowd, ${j.id}: greeting you at work (${s.clip})`);
}
{
  const inCrowd = [...source("play/crowd.ts").matchAll(/const ([A-Z]+_LINES)(?:: string\[\])? = (\[[^\]]*\])/g)].map((m) => [m[1], new Function(`return ${m[2]}`)()]);
  const tables = new Map([...Object.entries({ ...noon, ...dusk }).filter(([name]) => name.endsWith("_LINES")), ...inCrowd]);
  for (const name of new Set([...tables.keys(), ...Object.keys(COMMON)])) {
    if (!COMMON[name] || !tables.has(name)) throw new Error(`${name}: the crowd's tables and lines.mjs do not match`);
    // only a lamplighter speaks of the lanterns
    for (const who of name === "LAMP_LINES" || name === "DOUSE_LINES" ? lamplit : new Set(Object.values(CROWD_VOICES))) say(who, tables.get(name), `crowd: ${COMMON[name]}`);
  }
}

// ---------------------------------------------------------------- overheard, and at a boss's fight

for (const x of SCENES) for (const [who, text] of x.lines) add(who, text, `overheard with ${x.cast.filter((c) => c !== who).join(" and ")} (${x.id})${x.when ? `, when ${when(x.when)}` : ""}`);

/** The words that follow `before` in a boss's file: those modules only load in a browser. */
function quoted(file, before) {
  const words = source(`play/bosses/${file}.ts`).match(new RegExp(String.raw`${before}\s*(${STRING})`))?.[1];
  if (!words) throw new Error(`play/bosses/${file}.ts: nothing said after ${before}`);
  return JSON.parse(words);
}
const GREETS = String.raw`o\.greeting \?\?`, RITE = String.raw`o\.riteLine \?\?`;
/** What each says as the fight begins, and as the rite does. Stevie and the Grave King fight as Finlay does: a rite with no words of its own has his. */
const FIGHTS = {
  cookie: {},
  boe: { "he has waited long enough for a pat, and licks your hand": LINES.boeLick },
  bram: { "the fight begins": quoted("bram", GREETS) },
  finlay: { "the fight begins": quoted("finlay", GREETS), "the rite begins": quoted("finlay", RITE) },
  stevie: { "the fight begins": quoted("stevie", "greeting:"), "the rite begins": quoted("stevie", "riteLine:") },
  grave_king: { "the fight begins": quoted("graveking", "greeting:"), "the rite begins": source("play/bosses/graveking.ts").includes("riteLine:") ? quoted("graveking", "riteLine:") : quoted("finlay", RITE) },
};
for (const id of Object.keys(BOSSES)) {
  if (!FIGHTS[id]) throw new Error(`${id} is a new boss: say in lines.mjs what is heard at the fight`);
  // Boe is a dog, and never says a word: what is read there is told
  const who = id === "boe" ? "narrator" : id;
  for (const [moment, text] of Object.entries(FIGHTS[id])) add(who, text, `${BOSSES[id].name}: ${moment}`, "boss");
  const p = bossTune(id, 1).press;
  add(who, p.text, `${BOSSES[id].name}: the circles come (from phase ${p.from}, every ${p.every} s)`, "boss");
}

// ---------------------------------------------------------------- for the other tools, and for reading

const listed = [...all.values()];
/** a rumour, a mark or a trophy has the same words from everybody, and can wait for its turn to be recorded */
const mouths = Map.groupBy(listed, (l) => plain(l.text));
for (const l of listed) l.own = mouths.get(plain(l.text)).length === 1;
/** Every line: {who, key, text, where[], channel, place, own}. */
export const allLines = () => listed;

if (isMain(import.meta.url)) {
  const o = args({ ...PICK, json: { type: "boolean" }, missing: { type: "boolean" } }).values;
  const have = recorded(readManifest());
  const lines = listed.filter(picks(o)).filter((l) => !o.missing || !have.has(`${l.who}/${l.key}`));
  if (o.json) console.log(JSON.stringify(lines, null, 1));
  else if (o.missing) for (const l of lines) console.log(`${l.who}\t${l.key}\t${l.text}`);
  else {
    const rows = [["place", "who", "lines", "characters", "recorded", "missing", ""]];
    const sum = (place, name, set, note = "") => {
      const done = set.filter((l) => have.has(`${l.who}/${l.key}`)).length;
      rows.push([place, name, count(set.length), count(set.reduce((n, l) => n + l.text.length, 0)), count(done), count(set.length - done), note]);
    };
    // as in the cast, and whoever has no profile after them
    const people = Map.groupBy(lines, (l) => l.who), order = [...new Set([...Object.keys(CAST), ...people.keys()])].filter((who) => people.has(who));
    const places = [...new Set(order.map((who) => people.get(who)[0].place))];
    for (const place of places) {
      for (const who of order) if (people.get(who)[0].place === place) sum(place, who, people.get(who), CAST[who] ? (CAST[who].voice ? "" : "not cast") : "no profile yet");
      sum(place, "all", lines.filter((l) => l.place === place));
    }
    if (places.length > 1) sum("everywhere", "all", lines);
    table(rows, [2, 3, 4, 5]);
  }
}
