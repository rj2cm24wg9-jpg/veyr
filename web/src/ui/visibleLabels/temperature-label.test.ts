import assert from "node:assert/strict";import test from "node:test";import {temperatureLabel} from "./temperature-label.ts";
test("temp",()=>{assert.equal(temperatureLabel(-3.4),"-3°C — Freezing");assert.equal(temperatureLabel(5),"5°C — Cold");assert.equal(temperatureLabel(15),"15°C — Mild");assert.equal(temperatureLabel(28),"28°C — Hot");assert.equal(temperatureLabel(0),"0°C — Cold")});
