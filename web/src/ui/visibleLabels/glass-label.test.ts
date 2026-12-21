import assert from "node:assert/strict";import test from "node:test";import {glassLabel} from "./glass-label.ts";
test("glass",()=>{assert.equal(glassLabel(0),"No glass");assert.equal(glassLabel(1),"1 pane of glass");assert.equal(glassLabel(3.9),"3 panes of glass");assert.equal(glassLabel(-1),"No glass")});
