import assert from "node:assert/strict";import test from "node:test";import {ropeLabel} from "./rope-label.ts";
test("rope",()=>{assert.equal(ropeLabel(0),"No rope");assert.equal(ropeLabel(1),"1 coil of rope");assert.equal(ropeLabel(2.9),"2 coils of rope");assert.equal(ropeLabel(-1),"No rope")});
