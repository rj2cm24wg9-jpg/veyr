import assert from "node:assert/strict";import test from "node:test";import {seasonLabel} from "./season-label.ts";
test("season",()=>{assert.equal(seasonLabel(0),"Spring");assert.equal(seasonLabel(1),"Summer");assert.equal(seasonLabel(2),"Autumn");assert.equal(seasonLabel(3),"Winter");assert.equal(seasonLabel(4),"Spring");assert.equal(seasonLabel(-1),"Winter")});
