import assert from "node:assert/strict";import test from "node:test";import {butterLabel} from "./butter-label.ts";
test("butter",()=>{assert.equal(butterLabel(0),"No butter");assert.equal(butterLabel(1),"1 pat of butter");assert.equal(butterLabel(3.9),"3 pats of butter");assert.equal(butterLabel(-1),"No butter")});
