import assert from "node:assert/strict";import test from "node:test";import {windLabel} from "./wind-label.ts";
test("wind",()=>{assert.equal(windLabel(0),"Calm");assert.equal(windLabel(2.9),"Light breeze");assert.equal(windLabel(3),"Fresh wind");assert.equal(windLabel(7),"Strong wind");assert.equal(windLabel(12),"Gale");assert.equal(windLabel(-1),"Calm")});
