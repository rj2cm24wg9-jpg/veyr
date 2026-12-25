// Where proximity voice listens to an online room (net/room.ts). Nothing here touches the page, so the room and its
// tests carry no voice code unless main.tsx has installed it.
import type { Bundle, Ev } from "../net/room";

export type VoiceRoom = {
  readonly cid: string;
  readonly peers: ReadonlyMap<string, { name: string; ch?: string }>;
  event(ev: Ev, urgent?: boolean): void;
};
export type RoomVoice = {
  /** my own bundle as it is sent: where I am */
  sent(b: Bundle): void;
  /** another player's bundle; returns it without the voice messages, which the game has no use for */
  heard(b: Bundle): Bundle;
  left(): void;
};
export const roomTap: { join: ((room: VoiceRoom, solo: boolean) => RoomVoice) | null } = { join: null };
