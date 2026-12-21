import assert from "node:assert/strict";import test from "node:test";import {bannerLabel} from "./banner-label.ts";
test("banner",()=>{assert.equal(bannerLabel(0),"No banner raised");assert.equal(bannerLabel(1),"Banner level 1");assert.equal(bannerLabel(3.9),"Banner level 3")});
