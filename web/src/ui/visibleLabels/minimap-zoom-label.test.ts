import assert from "node:assert/strict";import test from "node:test";import {minimapZoomLabel} from "./minimap-zoom-label.ts";
test("zoom",()=>{assert.equal(minimapZoomLabel(1),"Map zoom 1x");assert.equal(minimapZoomLabel(2.5),"Map zoom 2.5x");assert.equal(minimapZoomLabel(0),"Map zoom 1x");assert.equal(minimapZoomLabel(99),"Map zoom 4x")});
