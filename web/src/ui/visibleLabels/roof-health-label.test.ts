import assert from "node:assert/strict";import test from "node:test";import {roofHealthLabel} from "./roof-health-label.ts";
test("roof",()=>{assert.equal(roofHealthLabel(0),"Roof leaking");assert.equal(roofHealthLabel(72.9),"Roof 72%");assert.equal(roofHealthLabel(150),"Roof 100%")});
