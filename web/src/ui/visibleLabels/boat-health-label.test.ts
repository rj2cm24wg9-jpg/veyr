import assert from "node:assert/strict";import test from "node:test";import {boatHealthLabel} from "./boat-health-label.ts";
test("boat-health",()=>{assert.equal(boatHealthLabel(0),"Boat wrecked");assert.equal(boatHealthLabel(48.9),"Boat 48%");assert.equal(boatHealthLabel(200),"Boat 100%")});
