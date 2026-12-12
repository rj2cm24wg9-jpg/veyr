import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GUARD_BREAK_STAGGER, RIPOSTE_WINDOW, guardBroken, openRiposte, riposteFor, riposteMul, riposteOpen } from "./riposte.ts";

test("the window is 0.8 s and the guard-break stagger 0.9 s", () => {
  assert.equal(RIPOSTE_WINDOW, 0.8);
  assert.equal(GUARD_BREAK_STAGGER, 0.9);
});

test("sword ripostes ×2, every other family ×1.6", () => {
  assert.equal(riposteMul("sword"), 2);
  for (const f of ["mace", "spear", "dagger", "axe", "greatsword", "fists", ""]) assert.equal(riposteMul(f), 1.6, f);
});

test("the riposte is open for 0.8 s after the parry and no longer", () => {
  const until = openRiposte(10);
  assert.ok(riposteOpen(until, 10));
  assert.ok(riposteOpen(until, 10.79));
  assert.ok(!riposteOpen(until, 10.8));
  assert.ok(!riposteOpen(0, 5), "never parried: closed");
});

test("only a light blow inside the window is a riposte", () => {
  const until = openRiposte(3);
  assert.equal(riposteFor(until, 3.5, "sword", false), 2);
  assert.equal(riposteFor(until, 3.5, "mace", false), 1.6);
  assert.equal(riposteFor(until, 3.9, "sword", false), 1, "late");
  assert.equal(riposteFor(until, 3.5, "sword", true), 1, "a heavy is not the next light");
});

test("a guard breaks at 0 stamina, not before", () => {
  assert.ok(guardBroken(0) && guardBroken(-4));
  assert.ok(!guardBroken(0.5));
});

test("Game.ts uses the riposte only behind veyrmarch.ff.riposte, the old rule otherwise", () => {
  const src = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  const flags = readFileSync(new URL("../../../ui/flags.ts", import.meta.url), "utf8");
  assert.ok(flags.includes('"riposte"'));
  assert.ok(src.includes('ff("riposte")') && src.includes("openRiposte(") && src.includes("riposteFor(") && src.includes("GUARD_BREAK_STAGGER"));
  assert.ok(src.includes('wpn_finlay_longsword" || tm.riposte > 0) riposte = 3'), "old rule kept");
});
