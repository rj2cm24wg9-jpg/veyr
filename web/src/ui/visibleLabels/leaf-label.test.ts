import assert from "node:assert/strict";import test from "node:test";import {leafLabel} from "./leaf-label.ts";
test("leaf-label",()=>{assert.equal(leafLabel(0),"No leaves");assert.equal(leafLabel(1),"1 leaf");assert.equal(leafLabel(3.9),"3 leaves");assert.equal(leafLabel(-1),"No leaves")});
