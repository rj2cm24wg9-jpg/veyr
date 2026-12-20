export const REALM_CUES = {
  depart: { id: "pq_depart", gain: 0.48 },
  arrive: { id: "pq_arrive", gain: 0.43 },
  waystone: { id: "pq_waystone", gain: 0.55 },
} as const;

export const QUEST_STINGERS = {
  start: { id: "pq_start", gain: 0.46, notes: [64, 69] },
  objective: { id: "pq_objective", gain: 0.35, notes: [76] },
  complete: { id: "pq_complete", gain: 0.60, notes: [67, 72, 76, 79] },
  failed: { id: "pq_failed", gain: 0.48, notes: [62, 58, 55] },
  chapter: { id: "pq_chapter", gain: 0.65, notes: [55, 62, 67, 74] },
  discovery: { id: "pq_discovery", gain: 0.45, notes: [69, 74, 81] },
} as const;

export const PORTAL_QUEST_SFX = {
  pq_depart: 1, pq_arrive: 1, pq_waystone: 1,
  pq_start: 1, pq_objective: 1, pq_complete: 1, pq_failed: 1, pq_chapter: 1, pq_discovery: 1,
} as const;
export type PortalQuestSfx = keyof typeof PORTAL_QUEST_SFX;
export type RealmAudioEvent = { type: keyof typeof REALM_CUES; eventId?: string };
export type QuestStingerEvent = { eventId?: string } & (
  | { type: "start" | "complete" | "failed"; questId: string; stage?: string }
  | { type: "objective"; questId: string; stage: string }
  | { type: "chapter"; chapterId: string }
  | { type: "discovery"; placeId: string }
);

export function questStingerKey(event: QuestStingerEvent): string {
  if (event.eventId !== undefined) return JSON.stringify(["quest-event", event.type, event.eventId]);
  if (event.type === "chapter") return JSON.stringify(["quest", event.type, event.chapterId]);
  if (event.type === "discovery") return JSON.stringify(["quest", event.type, event.placeId]);
  return JSON.stringify(["quest", event.type, event.questId, event.stage ?? null]);
}

type ZoneFrame = { mode: string; zone: string };
export function enteredZone(before: ZoneFrame | null, after?: ZoneFrame): boolean {
  return before?.mode === "play" && after?.mode === "play" && before.zone !== after.zone;
}
