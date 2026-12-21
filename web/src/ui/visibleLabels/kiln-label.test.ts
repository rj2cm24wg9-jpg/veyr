import assert from "node:assert/strict";import test from "node:test";import {kilnLabel} from "./kiln-label.ts";
test("kiln",()=>{assert.equal(kilnLabel(0),"Kiln cold");assert.equal(kilnLabel(450.8),"Kiln 450C");assert.equal(kilnLabel(-5),"Kiln cold")});
