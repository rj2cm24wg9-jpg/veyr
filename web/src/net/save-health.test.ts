import test from "node:test";
import assert from "node:assert/strict";
import { BACKUP_DUE_MS, saveNotes, type SaveState } from "./save-health.ts";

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
