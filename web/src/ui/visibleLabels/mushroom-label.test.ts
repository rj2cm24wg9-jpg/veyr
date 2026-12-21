import assert from "node:assert/strict";import test from "node:test";import {mushroomLabel} from "./mushroom-label.ts";
test("mushroom-label",()=>{assert.equal(mushroomLabel(0),"No mushrooms");assert.equal(mushroomLabel(1),"1 mushroom");assert.equal(mushroomLabel(3.9),"3 mushrooms");assert.equal(mushroomLabel(-1),"No mushrooms")});
