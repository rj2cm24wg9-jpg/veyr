import assert from "node:assert/strict";import test from "node:test";import {gorseLabel} from "./gorse-label.ts";
test("gorse-label",()=>{assert.equal(gorseLabel(0),"No gorse");assert.equal(gorseLabel(1),"1 gorse bush");assert.equal(gorseLabel(3.9),"3 gorse bushes");assert.equal(gorseLabel(-1),"No gorse")});
