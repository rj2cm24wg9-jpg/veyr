// EC-00: the simulator's output is pinned. A change to XP, loot, quests, caches, walls or bounties fails here until
// the new tables are reviewed: the filed results get a new dated file, and `npm run sim > scripts/sim/campaign.snapshot.md`.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { WEB_ROOT, chapterTwoReport, crownsReport, fullReport, loadData, referenceReport } from "./campaign.mjs";

const data = await loadData();

const sim = (name) => readFileSync(join(WEB_ROOT, "../Docs/design/sim", name), "utf8");

test("the simulator reproduces the filed results, Docs/design/sim/RESULTS_2026-11-29_corrected.md, exactly", () => {
  assert.equal(referenceReport(data, true, true), sim("RESULTS_2026-11-29_corrected.md"));
});

test("--python reproduces the results first filed, Docs/design/sim/RESULTS_2026-11-29.md, exactly", () => {
  assert.equal(referenceReport(data, false, true), sim("RESULTS_2026-11-29.md"));
});

test("the current campaign tables match the filed Act I side mission results", () => {
  assert.equal(referenceReport(data), sim("RESULTS_2026-12-06_act1_missions.md"));
});

test("the full output, with caches, walls and bounties in crowns, equals the snapshot", () => {
  assert.equal(fullReport(data), readFileSync(join(WEB_ROOT, "scripts/sim/campaign.snapshot.md"), "utf8"));
});

test("the Chapter II side-mission comparison preserves the original profile and prices the additions", () => {
  const report = chapterTwoReport(data);
  assert.match(report, /\| Without the new missions \| 28,373 \| L22 \| 6,795 \|/);
  assert.match(report, /\| With all 3 new missions \| 29,923 \| L22 \| 7,085 \|/);
});

test("the corrections reach only the Act IV midpoint for profiles that kill every foe", () => {
  const a = fullReport(data, false).split("\n"), b = fullReport(data).split("\n");
  assert.equal(a.length, b.length);
  const level = /L(\d+) \/ L(\d+) \/ L(\d+) \| [\d,]+ \|/;
  for (const i of [4, 5, 6]) {
    assert.equal(Number(b[i].match(level)[2]), Number(a[i].match(level)[2]) - (i === 4 ? 2 : 1));
    assert.equal(b[i].replace(level, ""), a[i].replace(level, ""));
  }
  for (const i of [12, 13, 14, 20, 21, 22, 26, 27, 28, 34, 35, 36]) assert.equal(a[i], b[i]);
  // profiles A and B kill part of each zone, so the four foes the main path needs dead add XP and crowns
  for (const i of [2, 3, 10, 11, 18, 19, 24, 25, 32, 33]) assert.notEqual(a[i], b[i]);
});

test("caches, walls and bounties only add crowns", () => {
  const cells = (line) => line.split("|").map((c) => c.trim());
  const nums = (cell) => cell.split(" / ").map((n) => Number(n.replaceAll(",", "")));
  const lines = crownsReport(data).trim().split("\n").slice(2);
  assert.equal(lines.length, 5);
  for (const line of lines) {
    const [, , base, caches, walls, bounties, all] = cells(line);
    nums(all).forEach((total, i) => {
      assert.ok(total >= nums(base)[i], line);
      assert.ok(Math.abs(total - (nums(base)[i] + nums(caches)[i] + nums(walls)[i] + nums(bounties)[i])) <= 2, line);
    });
  }
});
