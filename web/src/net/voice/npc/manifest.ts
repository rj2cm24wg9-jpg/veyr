import { ambientRemark, newTalkMemory, speakerPick } from "../../../game/play/npc-dialogue.ts";
import { REMARK_IDS, remark, RUMOURS } from "../../../game/data/renown.ts";
import { levelWarning } from "../../../game/systems/quests.ts";
import { HAILS } from "../../../game/play/village-life.ts";
import { NOON_HAILS } from "../../../game/play/village-noon.ts";
import { MORNING_HAILS, EVENING_HAILS } from "../../../game/play/village-dusk.ts";
import { ITEMS, MORE_LINES as L } from "../../../game/content.ts";
import { QUESTS } from "../../../game/data/quests.ts";
import { wifeLines } from "../../../game/data/second-bell.ts";
import { DIALOGUES } from "../../../game/data/dialogues.ts";
import { BOSS_ORDER, latestBossNews, TROPHY_REMARKS } from "../../../game/data/npc-reactions.ts";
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
  "Alice": "Xb7hH8MSUJpSbSDYk0k2",
  "Matilda": "XrExE9yKIg1WjnnlVkGX",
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
  corrin: "Charlie", child1: "River", child2: "Jessica", v1: "George", v2: "Sarah",
  v3: "Roger", miners_wife: "Matilda", hale: "Adam", guard1: "Callum", guard2: "Harry",
  voss: "Brian", elspeth: "Laura", holt: "Eric", brannoc: "Adam", wenna: "Bella",
  odo: "Roger", maree: "Lily", aldo: "George", watch1: "Chris", watch2: "Callum",
  watch3: "Harry", watch4: "Alice", hob: "Charlie", nell: "Sarah", ivo: "Daniel",
  ros: "Matilda", kit: "River", phem: "Alice", liss: "Laura", tam: "Chris",
  wenda: "Lily", gorse: "Bill", nell_abb: "Sarah", bran: "Eric", merren: "Matilda",
  caldus: "Brian",
};

export type Dialogue = Readonly<{
  batch: "story" | "states" | "replies" | "progress" | "ambient" | "rumours" | "renown";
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
  let batch: Dialogue["batch"] = "story";
  function add(id: string, state: string, lines: readonly string[], intent: Dialogue["intent"] = "other") {
    for (const line of lines) {
      if (!Object.hasOwn(cast, id) || !line.trim()) throw Error("Invalid NPC line for " + id);
      // Keep Odo’s shared graph/flag line in the same clip batch.
      const stateVariant = (state.startsWith("flag:") && id !== "odo") || state === "bell:cookie";
      rows.push({ batch: batch === "story" && stateVariant ? "states" : batch, npcId: id, voiceProfile: cast[id], range: /^(guard|watch|hale)/.test(id) ? 16 : 10,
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
  batch = "replies";
  for (const id of Object.keys(cast)) {
    if (!rows.some(r => r.npcId === id && r.intent === "greet")) throw Error("Missing greeting " + id);
    add(id, "default", ["Safe roads."], "farewell");
    add(id, "default", ["Did you want news, or work?"], "other");
    add(id, "default", ["I've no work for you just now."], "work");
  }

  batch = "progress";
  add("tanic", "edge", ["Tanic presses a warm coal into your palm. Ember. It spends a little breath, and it burns what is made of cloth and wax."]);
  for (const quest of QUESTS) {
    for (let level = 1; level < quest.level; level++) {
      const warning = levelWarning(quest, level);
      if (warning) add(quest.giver, quest.id + ":warning:" + level, [warning]);
    }
    quest.steps.forEach((step, i) => {
      if (step.k !== "give" || !step.npc || !step.item) return;
      const count = step.n ?? 1;
      const state = quest.id + ":step:" + i;
      if (!step.lines?.length) add(step.npc, state, [`You hand over ${count} ${ITEMS[step.item.split("|")[0]].name}.`], "work");
      for (let have = 0; have < count; have++)
        add(step.npc, state + ":have:" + have, [`${step.text}. You have ${have} of ${count}.`], "work");
    });
  }

  // Match the game's deterministic per-speaker weather and trophy choices.
  batch = "ambient";
  for (const id of Object.keys(cast)) {
    for (const kind of ["hurt", "storm", "rain", "snow", "fog", "night", "dawn"] as const) {
      const line = ambientRemark(newTalkMemory(), id, {
        hour: kind === "night" ? 22 : kind === "dawn" ? 5 : 12,
        hurt: kind === "hurt", roofed: false,
        weather: kind === "hurt" || kind === "dawn" || kind === "night" ? "clear" : kind,
      });
      if (line) add(id, "ambient:" + kind, [line]);
    }
    if (id !== "tanic" && !id.startsWith("child") && !DIALOGUES[id])
      for (const [weapon, lines] of Object.entries(TROPHY_REMARKS))
        add(id, "trophy:" + weapon, [speakerPick(id, lines)]);
  }
  // Graph conversations return before the ordinary villager's rumour/mark branch.
  const ordinaryIds = Object.keys(cast).filter(id => !DIALOGUES[id]);
  batch = "rumours";
  for (const id of ordinaryIds)
    for (const [key, place] of Object.entries(RUMOURS)) add(id, "rumour:" + key, [place.line]);
  batch = "renown";
  for (const mark of REMARK_IDS) for (const rank of [1, 2, 3]) {
    const reaction = remark([{ id: mark, rank, name: "", how: "", boon: "", next: "", have: 0, need: 0 }]);
    if (reaction) for (const id of ordinaryIds) add(id, "mark:" + reaction.key, [reaction.line]);
  }
  return rows;
}

export const manifest: readonly Dialogue[] = build();
