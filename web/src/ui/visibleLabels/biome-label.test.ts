import assert from "node:assert/strict";import test from "node:test";import {biomeLabel} from "./biome-label.ts";
test("biome",()=>{assert.equal(biomeLabel("forest"),"Forest");assert.equal(biomeLabel("swamp"),"Swamp");assert.equal(biomeLabel("mountain"),"Mountain");assert.equal(biomeLabel("coast"),"Coast");assert.equal(biomeLabel("cave"),"Cave");assert.equal(biomeLabel("x"),"Unknown wilds")});
