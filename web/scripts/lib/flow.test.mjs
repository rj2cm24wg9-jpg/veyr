import { test } from "node:test";
import assert from "node:assert/strict";
import { createFlow, bagEqual, bagGained } from "./flow.mjs";

const quiet = () => { const lines = []; return { lines, log: (s) => lines.push(s) }; };

test("flow check records only failures and keeps the ok/FAIL log format", () => {
  const { lines, log } = quiet();
  const flow = createFlow(log);
  assert.equal(flow.check(true, "a swing damages the wolf"), true);
  assert.equal(flow.check(false, "the mill cache opens"), false);
  assert.deepEqual(lines, ["ok   a swing damages the wolf", "FAIL the mill cache opens"]);
  assert.deepEqual(flow.fails, ["the mill cache opens"]);
  assert.equal(flow.exitCode, 1);
});

test("flow with no failures exits 0; fail() records a harness error", () => {
  const { log } = quiet();
  const flow = createFlow(log);
  assert.equal(flow.exitCode, 0);
  flow.fail("harness: never reached play");
  assert.deepEqual(flow.fails, ["harness: never reached play"]);
  assert.equal(flow.exitCode, 1);
});

test("flow pageErrors ignores resource-load noise but fails on real errors", () => {
  const { lines, log } = quiet();
  const flow = createFlow(log);
  flow.pageErrors(["net::ERR_FAILED https://x", "Failed to load resource: 404"], []);
  assert.equal(flow.exitCode, 0);
  flow.pageErrors(["TypeError: boom", "ReferenceError: gone"], ["https://fonts.googleapis.com/css2"]);
  assert.equal(flow.exitCode, 1);
  assert.match(lines.at(-2), /^FAIL no page errors: TypeError: boom \| ReferenceError: gone$/);
  assert.match(lines.at(-1), /^FAIL no requests to Google Fonts: https:\/\/fonts\.googleapis\.com\/css2$/);
});

test("bagEqual compares bags as multisets, duplicates included", () => {
  assert.equal(bagEqual(["ore", "ore", "sword"], ["sword", "ore", "ore"]), true);
  assert.equal(bagEqual(["ore", "ore"], ["ore"]), false);
  assert.equal(bagEqual(["ore"], ["ore", "ore"]), false);
  assert.equal(bagEqual([], []), true);
  assert.equal(bagEqual(undefined, []), true);
});

test("bagGained reports only net gains, with counts", () => {
  assert.deepEqual(bagGained(["ore"], ["ore", "ore", "gem"]), [{ id: "ore", n: 1 }, { id: "gem", n: 1 }]);
  assert.deepEqual(bagGained(["ore", "gem"], ["ore"]), []);
  assert.deepEqual(bagGained([], []), []);
});
