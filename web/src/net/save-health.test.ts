import test from "node:test";
import assert from "node:assert/strict";
import { BACKUP_DUE_MS, saveNotes, sendBlocked, type SaveState } from "./save-health.ts";

const s = (over: Partial<SaveState>): SaveState => ({ health: "ok", persisted: true, backupAt: 0, now: 10 * BACKUP_DUE_MS, characters: 1, ...over });

test("trouble is always said, and only trouble", () => {
  assert.equal(saveNotes(s({})).alert, "");
  for (const health of ["recovered", "restore-failed", "lost", "unreadable", "memory"] as const) assert.ok(saveNotes(s({ health, characters: 0 })).alert, health);
});

test("a copy is asked for when there is none, or it is old", () => {
  assert.match(saveNotes(s({ persisted: false })).reminder, /no copy.*may clear/);
  assert.match(saveNotes(s({ backupAt: 2 * BACKUP_DUE_MS })).reminder, /56 days old/);
  assert.equal(saveNotes(s({ backupAt: 10 * BACKUP_DUE_MS - 1000 })).reminder, "");
});

test("nothing to lose, nothing asked", () => {
  assert.equal(saveNotes(s({ characters: 0 })).reminder, "");
  assert.equal(saveNotes(s({ health: "unreadable" })).reminder, "");
});

test("a nearly full device is said even after a recent copy", () => {
  assert.match(saveNotes(s({ backupAt: 10 * BACKUP_DUE_MS, usage: 90e6, quota: 100e6 })).reminder, /out of room/);
});

test("a save that would wipe the other device's is not sent", () => {
  assert.match(sendBlocked("unreadable", 2), /could not be read/);
  for (const health of ["ok", "lost"] as const) assert.match(sendBlocked(health, 0), /no characters/);
  for (const health of ["ok", "recovered", "memory"] as const) assert.equal(sendBlocked(health, 1), "");
});
