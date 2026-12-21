import assert from "node:assert/strict";import test from "node:test";import {dandelionLabel} from "./dandelion-label.ts";
test("dandelion-label",()=>{assert.equal(dandelionLabel(0),"No dandelions");assert.equal(dandelionLabel(1),"1 dandelion");assert.equal(dandelionLabel(3.9),"3 dandelions");assert.equal(dandelionLabel(-1),"No dandelions")});
