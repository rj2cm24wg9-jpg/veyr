import assert from "node:assert/strict";import test from "node:test";import {questCountLabel} from "./quest-count-label.ts";
test("quest count",()=>{assert.equal(questCountLabel(0),"No active quests");assert.equal(questCountLabel(1),"1 active quest");assert.equal(questCountLabel(3),"3 active quests")});
