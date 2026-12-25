import { HAILS } from "../../../game/play/village-life.ts";
import { NOON_HAILS } from "../../../game/play/village-noon.ts";
import { MORNING_HAILS, EVENING_HAILS } from "../../../game/play/village-dusk.ts";
import { MORE_LINES as L } from "../../../game/content.ts";
import { QUESTS } from "../../../game/data/quests.ts";
import { wifeLines } from "../../../game/data/second-bell.ts";
import { DIALOGUES } from "../../../game/data/dialogues.ts";
import { BOSS_ORDER, latestBossNews } from "../../../game/data/npc-reactions.ts";
import { KINGDOM_NPCS } from "../../../game/world/zones/kingdom_npcs.ts";
import { MIRE_NPCS } from "../../../game/world/zones/mire_npcs.ts";
import { WASTE_NPCS } from "../../../game/world/zones/waste_npcs.ts";

export const voices = {
  "Bella": "hpp4J3VqNfWAUOO0d1Us",
  "Roger": "CwhRBWXzGAHq8TQ4Fs17",
  "Sarah": "EXAVITQu4vr4xnSDxMaL",
  "Laura": "FGY2WhTYpPnrIDTdsKH5",
  "Charlie": "IKne3meq5aSn9XLyUdCD",
  "George": "JBFqnCBsd6RMkjVDRZzb",
  "Callum": "N2lVS1w4EtoT3dr4eOWO",
  "River": "SAz9YHcvj6GT2YYXdXww",
  "Harry": "SOYHLrjzK2X1ezoPC6cr",
  "Liam": "TX3LPaxmHKxFdv7VOQHJ",
  "Alice": "Xb7hH8MSUJpSbSDYk0k2",
  "Matilda": "XrExE9yKIg1WjnnlVkGX",
  "Will": "bIHbv24MWmeRgasZH58o",
  "Jessica": "cgSgspJ2msm6clMCkdW9",
  "Eric": "cjVigY5qzO86Huf0OWal",
  "Chris": "iP95p4xoKVk53GoZ742B",
  "Brian": "nPczCjzI2devNBz1zQrb",
  "Daniel": "onwK4e9ZLuTAKqWW03F9",
  "Lily": "pFZP5JQG7iQjIQuC4Bku",
  "Adam": "pNInz6obpgDQGcFmaJgB",
  "Bill": "pqHfZKP75CvOlQylNhV4"
} as const;

const cast: Record<string, keyof typeof voices> = {
  tanic: "George", mara: "Alice", penn: "Bill", bramble: "Daniel", sera: "Lily",
  corrin: "Charlie", child1: "River", child2: "Jessica", v1: "Will", v2: "Sarah",
  v3: "Roger", miners_wife: "Matilda", hale: "Adam", guard1: "Callum", guard2: "Harry",
  voss: "Brian", elspeth: "Laura", holt: "Eric", brannoc: "Adam", wenna: "Bella",
  odo: "Roger", maree: "Lily", aldo: "George", watch1: "Chris", watch2: "Harry",
  watch3: "Liam", watch4: "Alice", hob: "Charlie", nell: "Sarah", ivo: "Daniel",
  ros: "Matilda", kit: "River", phem: "Alice", liss: "Laura", tam: "Chris",
  wenda: "Lily", gorse: "Bill", nell_abb: "Sarah", bran: "Eric", merren: "Matilda",
  caldus: "Brian",
};

export type Dialogue = Readonly<{
  npcId: string;
  voiceProfile: keyof typeof voices;
  line: string;
  subtitle: string;
  range: number;
  questState: string;
  intent: "greet" | "advice" | "work" | "farewell" | "other";
}>;

function build(): Dialogue[] {
  const rows: Dialogue[] = [];
  function add(id: string, state: string, lines: readonly string[], intent: Dialogue["intent"] = "other") {
    for (const line of lines) {
      if (!Object.hasOwn(cast, id) || !line.trim()) throw Error("Invalid NPC line for " + id);
      rows.push({ npcId: id, voiceProfile: cast[id], range: /^(guard|watch|hale)/.test(id) ? 16 : 10,
        questState: state, line, subtitle: line, intent });
    }
  }
  function ordinary(id: string, lines: readonly string[]) {
    add(id, "default", lines.slice(0, 1), "greet");
    add(id, "default", lines.slice(1), "advice");
  }
  ordinary("tanic", L.tanicHello);
  for (const id of ["mara", "penn", "bramble", "sera", "corrin"]) ordinary(id, L[id]);
  for (const id of ["v1", "v2", "v3"]) ordinary(id, L.villager);
  for (const id of ["child1", "child2"]) ordinary(id, L.child);
  for (const id of ["guard1", "guard2"]) ordinary(id, L.guard);
  ordinary("hale", L.haleShut);
  ordinary("miners_wife", wifeLines([], false));
  for (const npc of [...KINGDOM_NPCS, ...MIRE_NPCS, ...WASTE_NPCS]) {
    ordinary(npc.id, npc.lines ?? []);
    if (npc.after) add(npc.id, "flag:" + npc.after.flag, npc.after.lines);
  }
  for (const id of Object.keys(cast)) {
    if (!rows.some(r => r.npcId === id && r.intent === "greet")) throw Error("Missing greeting " + id);
    add(id, "default", ["Safe roads."], "farewell");
    add(id, "default", ["Did you want news, or work?"], "other");
    add(id, "default", ["I've no work for you just now."], "work");
  }
  for (const q of QUESTS) add(q.giver, q.id + ":offer", q.offer, "work");
  for (const q of QUESTS) {
    add(q.giver, q.id + ":thanks", q.thanks, "work");
    q.steps.forEach((step, i) => {
      if (step.npc && step.lines) add(step.npc, q.id + ":step:" + i, step.lines, "work");
    });
  }
  add("tanic", "edge", L.tanicKnife);
  add("tanic", "flag:ember", L.tanicAfter);
  add("tanic", "flag:cookie", L.tanicCookie);
  for (const id of ["child1", "child2"]) add(id, "flag:cookie", L.childAfter);
  for (const id of ["hale", "guard1", "guard2"]) add(id, "flag:gate", id === "hale" ? L.haleOpen : L.guardOpen);
  for (const beat of ["bowl", "knocks", "lunch", "home", "hand", "cookie"])
    add("miners_wife", "bell:" + beat, wifeLines([beat], beat === "hand" || beat === "cookie"));
  for (const [id, graph] of Object.entries(DIALOGUES))
    for (const [node, entry] of Object.entries(graph.nodes))
      add(id, "graph:" + node, [...(entry.lines ?? []), ...(entry.pick ?? [])]);
  for (const id of Object.keys(cast)) for (const boss of BOSS_ORDER) {
    const news = latestBossNews(id, flag => flag === boss);
    if (news) add(id, "news:" + boss, [news.line]);
  }
  for (const [hour, table] of Object.entries({ day: HAILS, morning: MORNING_HAILS, noon: NOON_HAILS, evening: EVENING_HAILS }))
    for (const [id, lines] of Object.entries(table)) add(id, "hail:" + hour, lines, "greet");

  // Game.talkTo's Ashenhollow branches live outside the quest tables.
  add("bran", "q_ashen_truth:done", ["Voss has it now. The watch is posted, and the bell comes down. I hope she forgives me."]);
  add("bran", "q_ashen_mercy:done", ["She rang it once, properly, and then it was quiet. She's coming home. That's worth more than the cart."]);
  add("bran", "q_ashen_truth:active", ["You told Voss, then. The watch will be posted soon. I hope we did right."]);
  add("bran", "q_ashen_mercy:active", ["Merren's waiting at the chapel. Three rotcap, and she'll ring it once. Go on."]);
  add("bran", "q_ashen:done", ["Well? Voss, or the bell? I'll stand by either, but choose soon — the drowned don't wait on us."]);
  add("merren", "q_ashen_mercy:done", ["The chapel is quiet now. Anselm rests, and so do I. Thank you for standing with me."]);
  add("merren", "q_ashen_mercy:active", ["Three rotcap, for the candles. Then we ring it once, and I go home."]);
  add("merren", "q_ashen_truth:done", ["The bell comes down, then. Voss's men, Voss's law. I kept the candles lit as long as I could."]);
  return rows;
}

export const manifest: readonly Dialogue[] = build();
