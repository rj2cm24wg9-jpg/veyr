import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { freshCodex, loadCodex, primeCodex, saveCodex } from "./codex.ts";
import { MORE_LINES } from "../content.ts";
import { BEATS, COPPER, DIGGING, LID, FIRST_TOLL, LIGHT, QUIET, TOLLS, WIFE, WORDS, answers, bowlLaid, storyView, tolls, wifeLines } from "./second-bell.ts";
import { QUESTS } from "./quests.ts";
import { CREEK, PATH_MAIN } from "../world/layout.ts";

const mem = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };

test("a day of small steps rings each toll exactly once, at any frame rate and across midnight", () => {
  for (const dt of [1 / 60, 1 / 9, 0.5]) {
    const step = dt / 90;
    let n = 0;
    for (let h = 0; h < 24; h += step) if (tolls(h % 24, (h + step) % 24)) n++;
    assert.equal(n, TOLLS.length, `dt ${dt}`);
  }
});

test("sleeping, a corrected clock or a still one rings nothing", () => {
  assert.equal(tolls(6.6, 12.9), false);
  assert.equal(tolls(18.7, 18.5), false);
  assert.equal(tolls(12.5, 12.5), false);
  assert.equal(tolls(12.49, 12.5), true);
  assert.equal(tolls(12.5, 12.51), false);
});

test("the second bowl is out before a toll and gone once the mine is quiet", () => {
  assert.ok(bowlLaid(6.6, Infinity, false), "out on the first morning");
  assert.ok(bowlLaid(7.2, 0, false));
  assert.ok(bowlLaid(7.25, QUIET - 0.1, false));
  assert.equal(bowlLaid(7.3, QUIET + 0.1, false), false);
  assert.equal(bowlLaid(6.9, QUIET + 5, false), false, "a first toll just before the morning one: the bowl stays away");
  assert.ok(bowlLaid(11.5, 350, false), "and is out again by noon");
  assert.equal(bowlLaid(22, Infinity, false), false);
  assert.ok(bowlLaid(22, Infinity, true), "a new character has yet to hear the bell");
});

test("only rock that is mined answers, never what is picked up by hand", () => {
  assert.ok(answers("copper", false) && answers("stone", true));
  for (const k of ["stone", "flint", "wood", "fibre"]) assert.equal(answers(k, false), false, k);
});

test("the journal holds only what was lived, and a lead goes once it is followed", () => {
  assert.deepEqual(storyView(undefined, false), []);
  assert.deepEqual(storyView(["bell", "knocks"], false).map((e) => e.id), ["knocks", "bell"]);
  assert.match(storyView(["knocks"], false)[0].lead!, /creek bank/i);
  assert.equal(storyView(["knocks", "lunch"], false).find((e) => e.id === "knocks")!.lead, undefined);
  assert.match(storyView(["lunch"], false)[0].lead!, /wheel ruts/);
  assert.match(storyView(["lunch", "lid"], false)[0].lead!, /miner's wife/);
  assert.equal(storyView(["lunch", "lid"], false)[1].lead, undefined, "the ruts have been searched");
  assert.match(storyView(["lunch", "lid", "home"], false)[0].lead!, /north through the Giant Forest, up the hill/);
  assert.equal(storyView(["lunch", "lid", "home"], true)[0].lead, undefined, "no lead to a castle already cleared");
  assert.equal(storyView([...BEATS, "from_a_later_version"], true).length, BEATS.length);
});

test("Tanic's edge leads to the copper rock, until the knocks have been heard", () => {
  assert.ok(MORE_LINES.tanicKnife.includes("A sharp edge first. Then we can talk about what's knocking under the hill."));
  assert.match(storyView(["edge"], false)[0].lead!, /stone pick.*copper rock by the creek/);
  assert.equal(storyView(["edge", "knocks"], false).find((e) => e.id === "edge")!.lead, undefined);
});

test("the light's copper is on the creek's north bank, the near side of the village", () => {
  assert.ok(Math.abs(COPPER.x) < 6, `x ${COPPER.x}`);
  const bank = Math.min(...CREEK.map(([x, z]) => Math.hypot(x - COPPER.x, z - COPPER.z)));
  assert.ok(bank > 1 && bank < 3.5, `from the creek ${bank}`);
});

test("each step the light stands over has its own short line, and the page shows each of them", () => {
  const lines = Object.values(LIGHT);
  assert.equal(new Set(lines).size, 4);
  assert.ok(lines.every((l) => l.length <= 46));
  const css = readFileSync(new URL("../../ui/first-loop.css", import.meta.url), "utf8");
  for (const k of Object.keys(LIGHT)) assert.ok(css.includes(`body[data-bell-light="${k}"] .vm-lit-way[data-step="${k}"]`), k);
});

test("the castle lead agrees with Cookie's own quest", () => {
  const sub = QUESTS.find((q) => q.id === "q_cookie")!.steps[0].sub;
  assert.match(sub, /North through the Giant Forest, up the hill/);
});

test("the miner's wife follows what has happened and always has something to say", () => {
  const first = wifeLines(undefined, false);
  assert.equal(first[0], "First bell calls them up. Second one means everybody's home.");
  assert.match(first.at(-1)!, /bring it home/);
  const said = [[undefined, false], [["bowl"], false], [["knocks"], false], [["lunch"], false], [[], true], [["hand"], true]].map(([sb, c]) => wifeLines(sb as string[] | undefined, c as boolean));
  assert.ok(said.every((l) => l.length > 0));
  assert.equal(new Set(said.map((l) => l.join())).size, said.length);
});

test("the extra tin stays with chapter three: nothing here hands it over", () => {
  assert.match(WORDS.lunch.join(" "), /No tin/);
  assert.match(WORDS.found, /^The lid of a lunch tin/);
  assert.match(wifeLines(["lunch", "lid", "home"], false).join(" "), /tin is still down there/);
});

test("the ruts with the lid are on dry ground off the road, a short walk from the digging", () => {
  const off = (line: readonly (readonly number[])[]) => Math.min(...line.map(([x, z]) => Math.hypot(x - LID.x, z - LID.z)));
  assert.ok(off(CREEK) > 4, `creek ${off(CREEK)}`);
  assert.ok(off(PATH_MAIN) > 6, `road ${off(PATH_MAIN)}`);
  assert.ok(Math.hypot(LID.x - DIGGING.x, LID.z - DIGGING.z) < 14);
});

test("she speaks of the lid once it is home, and still of the chalk hand after Cookie", () => {
  assert.match(wifeLines(["lunch", "lid", "home"], false)[0], /his star/);
  assert.match(wifeLines(["lunch", "lid", "home"], true)[0], /hand over my door/);
  assert.match(wifeLines(["lunch", "lid", "home", "hand"], true)[0], /his star/);
});

test("what was lived survives a reload, and a record from before the story still loads", () => {
  mem.clear();
  primeCodex([], null);
  mem.set("veyrmarch.codex.old", JSON.stringify({ mg: ["v_over_quarry"] }));
  assert.equal(loadCodex("old").sb, undefined);
  assert.deepEqual(loadCodex("old").mg, ["v_over_quarry"]);
  const c = { ...freshCodex(), sb: ["bell", "knocks"] };
  saveCodex("a", c);
  assert.deepEqual(loadCodex("a").sb, ["bell", "knocks"]);
  assert.equal(loadCodex("b").sb, undefined, "another character has its own");
});

test("the digging is on dry ground, clear of the road and of the creek", () => {
  const off = (line: readonly (readonly number[])[]) => Math.min(...line.map(([x, z]) => Math.hypot(x - DIGGING.x, z - DIGGING.z)));
  assert.ok(off(CREEK) > 4, `creek ${off(CREEK)}`);
  assert.ok(off(PATH_MAIN) > 8, `road ${off(PATH_MAIN)}`);
});

test("she is one of Hearthfen's people, and stands where her table is", () => {
  const src = readFileSync(new URL("../play/npcs.ts", import.meta.url), "utf8");
  assert.ok(src.includes(`id: "${WIFE.id}"`));
  assert.ok(src.includes(`stops: [{ x: ${WIFE.x}, z: ${WIFE.z}, wait: 4, act: "none", face: ${WIFE.face} }]`));
  assert.ok(FIRST_TOLL > 5);
});
