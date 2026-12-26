import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { finishedQuestMark } from "./finishedQuestMark.ts";

test("a finished quest says whether it was the main road, a party mission, or side work", () => {
  assert.equal(finishedQuestMark({ main: true, shared: false }), "Main road · Done");
  assert.equal(finishedQuestMark({ main: false, shared: true }), "Party mission · Done");
  assert.equal(finishedQuestMark({ main: false, shared: false }), "Side work · Done");
});

test("the main road wins when a finished quest is also marked shared", () => {
  assert.equal(finishedQuestMark({ main: true, shared: true }), "Main road · Done");
});

test("finished journal rows use the mark, and the empty list still says where to find work", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  assert.ok(
    journal.includes('className={`vm-quest done${j.main ? " main" : ""}`}'),
    "a finished main-road quest still drops the gold line",
  );
  assert.ok(journal.includes("<em>{finishedQuestMark(j)}</em>"), "finished row does not use the mark");
  assert.ok(
    journal.includes("No open quests. People in towns have work; talk to them."),
    "empty quest list no longer says where to find work",
  );
  assert.ok(src.includes('import { finishedQuestMark } from "./ui/finishedQuestMark";'), "journal does not import the mark");
});
