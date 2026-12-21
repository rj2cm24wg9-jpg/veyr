import assert from "node:assert/strict";import test from "node:test";import {sapLabel} from "./sap-label.ts";
test("sap-label",()=>{assert.equal(sapLabel(0),"No sap");assert.equal(sapLabel(1),"1 vial of sap");assert.equal(sapLabel(3.9),"3 vials of sap");assert.equal(sapLabel(-1),"No sap")});
