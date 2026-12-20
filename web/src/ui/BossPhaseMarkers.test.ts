import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BossPhaseMarkers } from "./BossPhaseMarkers.ts";

const offsets = (id: string) =>
  Array.from(renderToStaticMarkup(createElement(BossPhaseMarkers, { id })).matchAll(/style="left:(\d+%)"/g), ([, left]) => left);

test("Grave King HUD marks the 62% and 28% phase transitions", () => {
  assert.deepEqual(offsets("grave_king"), ["62%", "28%"]);
});

test("other bosses retain the existing HUD marker offsets", () => {
  for (const id of ["cookie", "boe", "bram", "finlay", "stevie"]) assert.deepEqual(offsets(id), ["66%", "33%"]);
});
