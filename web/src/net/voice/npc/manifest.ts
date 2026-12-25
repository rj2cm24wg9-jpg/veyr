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
import { ENCOUNTERS, TOLL_FIGHT } from "../../../game/data/encounters.ts";
import { HEARTHFEN_LIFE } from "../../../game/play/village-life.ts";
import { CORRIN_SAYS, SMALL_TALK } from "../../../game/play/small-talk.ts";
import { bossLines, bossVoice, cast, clipKey, spoken, voiceOf, type Voice } from "./cast.ts";

export type Dialogue = Readonly<{
  batch: "story" | "states" | "progress" | "ambient" | "rumours" | "renown" | "crowd" | "road" | "bosses";
  npcId: string;
  voice: Voice;
  /** the line as the game shows it */
  subtitle: string;
  /** what is said aloud */
  line: string;
  /** the recording's file name, without its extension */
  key: string;
  questState: string;
}>;

function build(): Dialogue[] {
  const rows: Dialogue[] = [];
  let batch: Dialogue["batch"] = "story";
  function add(id: string, state: string, lines: readonly string[]) {
    for (const subtitle of lines) {
      const voice = batch === "bosses" ? bossVoice(subtitle) : voiceOf(id);
      if (!voice || !subtitle.trim()) throw Error("Invalid NPC line for " + id);
      const line = spoken(id, subtitle);
      if (!line) continue; // told, not said
      rows.push({ batch, npcId: id, voice, subtitle, line, key: clipKey(voice, line), questState: state });
    }
  }
  function ordinary(id: string, lines: readonly string[]) {
    add(id, "default", lines);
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
  for (const q of QUESTS) add(q.giver, q.id + ":offer", q.offer);
  for (const q of QUESTS) {
    add(q.giver, q.id + ":thanks", q.thanks);
    q.steps.forEach((step, i) => {
      if (step.npc && step.lines) add(step.npc, q.id + ":step:" + i, step.lines);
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
    for (const [id, lines] of Object.entries(table)) add(id, "hail:" + hour, lines);

  // Game.talkTo's Ashenhollow branches live outside the quest tables.
  add("bran", "q_ashen_truth:done", ["Voss has it now. The watch is posted, and the bell comes down. I hope she forgives me."]);
  add("bran", "q_ashen_mercy:done", ["She rang it once, properly, and then it was quiet. She's coming home. That's worth more than the cart."]);
  add("bran", "q_ashen_truth:active", ["You told Voss, then. The watch will be posted soon. I hope we did right."]);
  add("bran", "q_ashen_mercy:active", ["Merren's waiting at the chapel. Three rotcap, and she'll ring it once. Go on."]);
  add("bran", "q_ashen:done", ["Well? Voss, or the bell? I'll stand by either, but choose soon — the drowned don't wait on us."]);
  add("merren", "q_ashen_mercy:done", ["The chapel is quiet now. Anselm rests, and so do I. Thank you for standing with me."]);
  add("merren", "q_ashen_mercy:active", ["Three rotcap, for the candles. Then we ring it once, and I go home."]);
  add("merren", "q_ashen_truth:done", ["The bell comes down, then. Voss's men, Voss's law. I kept the candles lit as long as I could."]);
  batch = "progress";
  for (const quest of QUESTS) {
    for (let level = 1; level < quest.level; level++) {
      const warning = levelWarning(quest, level);
      if (warning) add(quest.giver, quest.id + ":warning:" + level, [warning]);
    }
    quest.steps.forEach((step, i) => {
      if (step.k !== "give" || !step.npc || !step.item) return;
      const count = step.n ?? 1;
      const state = quest.id + ":step:" + i;
      for (let have = 0; have < count; have++)
        add(step.npc, state + ":have:" + have, [`${step.text}. You have ${have} of ${count}.`]);
    });
  }

  // Game.talkTo adds these only for someone with no conversation of their own who is saying a single line.
  // Hale and the miner's wife always say more than one, or have something to do when they finish.
  const ordinaryIds = Object.keys(cast).filter((id) => !DIALOGUES[id] && id !== "hale" && id !== "miners_wife");
  batch = "ambient";
  for (const id of [...ordinaryIds, ...Object.keys(DIALOGUES)]) {
    for (const kind of ["hurt", "storm", "rain", "snow", "fog", "night", "dawn"] as const) {
      const line = ambientRemark(newTalkMemory(), id, {
        hour: kind === "night" ? 22 : kind === "dawn" ? 5 : 12,
        hurt: kind === "hurt", roofed: false,
        weather: kind === "hurt" || kind === "dawn" || kind === "night" ? "clear" : kind,
      });
      if (line) add(id, "ambient:" + kind, [line]);
    }
  }
  for (const id of ordinaryIds)
    if (id !== "tanic" && !id.startsWith("child"))
      for (const [weapon, lines] of Object.entries(TROPHY_REMARKS)) add(id, "trophy:" + weapon, [speakerPick(id, lines)]);
  batch = "rumours";
  for (const id of ordinaryIds)
    for (const [key, place] of Object.entries(RUMOURS)) add(id, "rumour:" + key, [place.line]);
  batch = "renown";
  for (const mark of REMARK_IDS) for (const rank of [1, 2, 3]) {
    const reaction = remark([{ id: mark, rank, name: "", how: "", boon: "", next: "", have: 0, need: 0 }]);
    if (reaction) for (const id of ordinaryIds) add(id, "mark:" + reaction.key, [reaction.line]);
  }

  batch = "crowd";
  for (const job of HEARTHFEN_LIFE) {
    add("crowd:" + job.id, "work", [...job.lines, ...job.stops.flatMap((s) => s.say ?? [])]);
    for (const [when, lines] of Object.entries(SMALL_TALK)) add("crowd:" + job.id, when, lines);
  }
  batch = "road";
  add("corrin", "notice", Object.values(CORRIN_SAYS));
  for (const e of ENCOUNTERS) if (voiceOf(e.id)) add(e.id, "meet", [...e.lines, ...(e.needLines ?? [])]);
  add("e_toll", "fight", TOLL_FIGHT);
  batch = "bosses";
  for (const line of Object.keys(bossLines)) add("boss", "speak", [line]);
  return rows;
}

export const manifest: readonly Dialogue[] = build();
