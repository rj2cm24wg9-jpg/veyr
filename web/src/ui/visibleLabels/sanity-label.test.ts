import assert from "node:assert/strict";import test from "node:test";import {sanityLabel} from "./sanity-label.ts";
test("sanity",()=>{assert.equal(sanityLabel(100,100),"Mind steady");assert.equal(sanityLabel(60,100),"Sanity 60%");assert.equal(sanityLabel(20,100),"Mind fraying");assert.equal(sanityLabel(0,100),"Madness");assert.equal(sanityLabel(5,0),"Mind steady")});
