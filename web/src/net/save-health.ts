import type { SaveHealth } from "./solo-recover";

/** What the player is told about the safety of the single player save on this device. */

export const BACKUP_DUE_MS = 7 * 24 * 60 * 60 * 1000;
/** A save is kept twice, at a few megabytes each, and grows: under this much room left, writes may start failing. */
export const LOW_ROOM = 40_000_000;

export type SaveState = {
  health: SaveHealth;
  /** whether the browser promised to keep this site's data; null if it cannot say */
  persisted: boolean | null;
  usage?: number;
  quota?: number;
  /** when a copy last left this device; 0 for never */
  backupAt: number;
  now: number;
  characters: number;
};

const HEALTH: Record<SaveHealth, string> = {
  ok: "",
  recovered: "Your latest save could not be opened, so this is the one before it. Some recent progress may be missing.",
  "restore-failed": "The save you loaded could not be opened. This device's own save is unchanged.",
  lost: "The save that was on this device is gone: the browser has cleared it. Load a backup if you have one.",
  unreadable: "Your save could not be read. It has not been changed, and nothing you do now will be kept. Close the game and try again, or load a backup.",
  memory: "This browser is not keeping anything: your characters will be gone when you close it.",
};

export function saveNotes(s: SaveState): { alert: string; reminder: string } {
  const alert = HEALTH[s.health];
  if (s.health === "memory" || s.health === "unreadable" || !s.characters) return { alert, reminder: "" };
  const full = s.quota !== undefined && s.usage !== undefined && s.quota - s.usage < LOW_ROOM;
  if (full) return { alert, reminder: "This device is nearly out of room for saves. Free some space, and send a copy to another device." };
  if (s.backupAt && s.now - s.backupAt < BACKUP_DUE_MS) return { alert, reminder: "" };
  const age = s.backupAt ? `Your last copy is ${Math.floor((s.now - s.backupAt) / 86_400_000)} days old.` : "You have no copy of this save anywhere else.";
  return { alert, reminder: `${age}${s.persisted === false ? " This browser may clear saves when space runs low." : ""} Keep a copy on another device.` };
}

/**
 * Why this device's save must not be sent to replace another's: it would put nothing, or a throwaway, over a
 * good save. Empty if it may be sent.
 */
export function sendBlocked(health: SaveHealth, characters: number) {
  if (health === "unreadable") return "This device's save could not be read, so it cannot be sent: it would replace the other one with nothing.";
  return characters ? "" : "There are no characters on this device to send.";
}
