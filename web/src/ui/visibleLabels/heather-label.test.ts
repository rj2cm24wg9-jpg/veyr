import assert from "node:assert/strict";import test from "node:test";import {heatherLabel} from "./heather-label.ts";
test("heather-label",()=>{assert.equal(heatherLabel(0),"No heather");assert.equal(heatherLabel(1),"1 sprig of heather");assert.equal(heatherLabel(3.9),"3 sprigs of heather");assert.equal(heatherLabel(-1),"No heather")});
