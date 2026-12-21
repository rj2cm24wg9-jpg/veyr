import assert from "node:assert/strict";import test from "node:test";import {lootPromptLabel} from "./loot-prompt-label.ts";
test("loot",()=>{assert.equal(lootPromptLabel("Rope",3),"[E] Take Rope ×3");assert.equal(lootPromptLabel("Rope",1),"[E] Take Rope");assert.equal(lootPromptLabel("Rope",2,"F"),"[F] Take Rope ×2");assert.equal(lootPromptLabel("",2),"")});
