import assert from "node:assert/strict";import test from "node:test";import {scrollCountLabel} from "./scroll-count-label.ts";
test("scroll",()=>{assert.equal(scrollCountLabel(0),"No scrolls");assert.equal(scrollCountLabel(1),"1 scroll");assert.equal(scrollCountLabel(4.7),"4 scrolls")});
