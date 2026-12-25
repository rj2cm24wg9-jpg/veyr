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

/** Joins voice to a room so that nothing going wrong in voice can stop the room carrying the game. */
export function joinVoice(room: VoiceRoom, solo: boolean): RoomVoice | null {
  const said = new Set<string>();
  const safely = <T>(part: string, otherwise: T, run: () => T): T => {
    try {
      return run();
    } catch (e) {
      // once for each part: some of these run several times a second
      if (!said.has(part)) console.warn(`[voice] ${part} failed: ${(e as Error)?.name}: ${(e as Error)?.message}`);
      said.add(part);
      return otherwise;
    }
  };
  const voice = safely("joining", null, () => roomTap.join?.(room, solo) ?? null);
  return voice && {
    sent: (b) => safely("sending", undefined, () => voice.sent(b)),
    heard: (b) => safely("hearing", b, () => voice.heard(b)),
    left: () => safely("leaving", undefined, () => voice.left()),
  };
}
