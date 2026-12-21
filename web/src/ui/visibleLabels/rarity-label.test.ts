import assert from "node:assert/strict";import test from "node:test";import {rarityLabel} from "./rarity-label.ts";
test("rarity",()=>{assert.equal(rarityLabel(0).name,"Common");assert.equal(rarityLabel(4).name,"Legendary");assert.equal(rarityLabel(99).name,"Legendary");assert.equal(rarityLabel(-1).name,"Common");for(let i=0;i<5;i++)assert.match(rarityLabel(i).colour,/^#[0-9a-f]{6}$/i)});
