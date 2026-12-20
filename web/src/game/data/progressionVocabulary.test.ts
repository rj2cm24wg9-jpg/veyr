import assert from "node:assert/strict";
import test from "node:test";
import { DISCIPLINES, TECHNIQUES } from "./disciplines.ts";
import { MARKS } from "./marks.ts";
import { LEVEL_CAP } from "./progression.ts";
import { approvedProgressionVocabulary, proposedProgressionMapping } from "./progressionVocabulary.ts";
import { TITLE_IDS, UNMARKED } from "./renown.ts";
import { TALENTS, TREES } from "./talents.ts";

const { talentTrees, talents, disciplineShelves, techniques, marks, titles } = proposedProgressionMapping;

test("approved V07 vocabulary is classless with level 100 and exactly six named trees", () => {
  assert.equal(approvedProgressionVocabulary.status, "approved");
  assert.equal(approvedProgressionVocabulary.classless, true);
  assert.equal(approvedProgressionVocabulary.levelCap, LEVEL_CAP);
  assert.equal(approvedProgressionVocabulary.levelCap, 100);
  assert.deepEqual(approvedProgressionVocabulary.trees, {
    combat: "Combat", magic: "Magic", mining: "Mining", crafting: "Crafting", building: "Building", survival: "Survival",
  });
});

test("every existing progression ID has exactly one proposed assignment", () => {
  const inventories = [
    ["Talent trees", Object.keys(TREES), talentTrees],
    ["Talents", TALENTS.map((t) => t.id), talents],
    ["Disciplines", Object.keys(DISCIPLINES), disciplineShelves],
    ["Techniques", TECHNIQUES.map((t) => t.id), techniques],
    ["Marks", MARKS.map((m) => m.id), marks],
    ["Title families", TITLE_IDS, titles],
  ] as const;
  for (const [name, ids, rows] of inventories) {
    assert.equal(new Set(ids).size, ids.length, `duplicate source ID in ${name}`);
    assert.deepEqual(rows.map((row) => row.id).sort(), [...ids].sort(), name);
  }
});

test("proposed assignments use only approved trees and require Charlie's approval", () => {
  assert.equal(proposedProgressionMapping.status, "proposed");
  assert.equal(proposedProgressionMapping.approvalRequiredFrom, "Charlie");
  for (const row of [...talentTrees, ...talents, ...disciplineShelves, ...techniques, ...marks, ...titles]) {
    assert.ok(Object.hasOwn(approvedProgressionVocabulary.trees, row.targetTree), row.id);
    assert.ok(row.becomes, row.id);
  }
  for (const title of titles) {
    assert.equal(title.targetTree, marks.find((mark) => mark.id === title.id)?.targetTree, title.id);
  }
  assert.equal(proposedProgressionMapping.defaultTitle.label, UNMARKED);
  assert.equal(proposedProgressionMapping.respec.scope, "all-trees");
});
