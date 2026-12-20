export const STORYLINE_ACTS = [1, 2, 3, 4, 5] as const;
export type StorylineAct = typeof STORYLINE_ACTS[number];
export type StorylineChapter = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15;
export type StorylineEvent = { type: "start" | "complete"; chapter: StorylineChapter };

export const STORYLINE_STINGERS = {
  start: { id: "storyline_start", gain: 0.39, notes: [69, 74] },
  complete: { id: "storyline_complete", gain: 0.48, notes: [55, 62, 67, 74] },
} as const;
export type StorylineSfx = (typeof STORYLINE_STINGERS)[keyof typeof STORYLINE_STINGERS]["id"];

const ACT_QUESTS = [
  [4, ["q_wasteland"]],
  [3, ["q_keep", "q_causeway"]],
  [2, ["q_collar"]],
  [1, ["q_cookie"]],
] as const;

export function storylineAct(quests: Readonly<Record<string, unknown>>): StorylineAct | undefined {
  return ACT_QUESTS.find(([, ids]) => ids.some((id) => Object.hasOwn(quests, id)))?.[0];
}

export function storylineChapterEvent(quest: string, type: StorylineEvent["type"]): StorylineEvent | undefined {
  switch (quest) {
    case "q_cookie": return { type, chapter: 1 };
    case "q_collar": return { type, chapter: 5 };
    case "q_keep": return { type, chapter: 11 };
    case "q_wasteland": return type === "complete" ? { type, chapter: 14 } : undefined;
  }
}
