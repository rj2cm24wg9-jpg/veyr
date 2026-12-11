import test from "node:test";
import assert from "node:assert/strict";
import {
  MAKER_RANKS,
  makerPctClamped,
  makerRankLine,
  makerRankTitle,
} from "./makerRank.ts";
import type { CharacterJson } from "../../net/realm.ts";
import type { Hud } from "../Game.ts";

test("maker rank ladder names, in order", () => {
  assert.deepEqual([...MAKER_RANKS], [
    "Unmarked",
    "Apprentice Maker",
    "Journeyman Maker",
    "Master Maker",
  ]);
});

test("makerRankTitle shows pct for progress, rank alone at 0 or when absent", () => {
  assert.equal(makerRankTitle("Journeyman Maker", 42), "Maker 42% — Journeyman Maker");
  assert.equal(makerRankTitle("Master Maker", 100), "Maker 100% — Master Maker");
  assert.equal(makerRankTitle("Unmarked", 0), "Unmarked");
  assert.equal(makerRankTitle("Apprentice Maker", undefined), "Apprentice Maker");
  assert.equal(makerRankTitle("Apprentice Maker", null), "Apprentice Maker");
});

test("makerRankTitle clamps and rounds pct", () => {
  assert.equal(makerRankTitle("Journeyman Maker", 42.6), "Maker 43% — Journeyman Maker");
  assert.equal(makerRankTitle("Journeyman Maker", 140), "Maker 100% — Journeyman Maker");
  assert.equal(makerRankTitle("Journeyman Maker", -5), "Journeyman Maker");
});

test("makerRankTitle returns null with no rank (old realms)", () => {
  assert.equal(makerRankTitle(undefined, undefined), null);
  assert.equal(makerRankTitle(null, 42), null);
  assert.equal(makerRankTitle("", 42), null);
});

test("makerRankLine is a one-line marks-tab entry", () => {
  assert.equal(makerRankLine("Journeyman Maker", 42), "Maker — Journeyman Maker (42%)");
  assert.equal(makerRankLine("Unmarked", 0), "Maker — Unmarked");
  assert.equal(makerRankLine("Apprentice Maker", undefined), "Maker — Apprentice Maker");
  assert.equal(makerRankLine(undefined, undefined), null);
});

test("makerPctClamped keeps whole percents in 0-100", () => {
  assert.equal(makerPctClamped(42), 42);
  assert.equal(makerPctClamped(0), 0);
  assert.equal(makerPctClamped(100), 100);
  assert.equal(makerPctClamped(101), 100);
  assert.equal(makerPctClamped(-1), 0);
  assert.equal(makerPctClamped(undefined), null);
  assert.equal(makerPctClamped(null), null);
  assert.equal(makerPctClamped(Number.NaN), null);
});

test("CharacterJson carries maker_pct/maker_rank when the server sends them", () => {
  const current = JSON.parse(
    '{"id":"c1","name":"Walker","maker_pct":42,"maker_rank":"Journeyman Maker"}',
  ) as CharacterJson;
  assert.equal(current.maker_rank, "Journeyman Maker");
  assert.equal(current.maker_pct, 42);
  assert.equal(makerRankTitle(current.maker_rank, current.maker_pct), "Maker 42% — Journeyman Maker");
});

test("CharacterJson without maker fields (old realm) shows no rank", () => {
  const legacy = JSON.parse('{"id":"c1","name":"Walker"}') as CharacterJson;
  assert.equal(legacy.maker_rank, undefined);
  assert.equal(legacy.maker_pct, undefined);
  assert.equal(makerRankTitle(legacy.maker_rank, legacy.maker_pct), null);
  assert.equal(makerRankLine(legacy.maker_rank, legacy.maker_pct), null);
});

test("Hud carries makerRank/makerPct for the vitals pill", () => {
  const hud = JSON.parse('{"makerRank":"Journeyman Maker","makerPct":42}') as Hud;
  assert.equal(hud.makerRank, "Journeyman Maker");
  assert.equal(hud.makerPct, 42);
  assert.equal(makerRankTitle(hud.makerRank, hud.makerPct), "Maker 42% — Journeyman Maker");
});

test("Hud without maker fields (old realm) shows no rank", () => {
  const hud = JSON.parse("{}") as Hud;
  assert.equal(hud.makerRank, undefined);
  assert.equal(hud.makerPct, undefined);
  assert.equal(makerRankTitle(hud.makerRank, hud.makerPct), null);
});
