import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { pickRedcapAttack, REDCAP_PROPOSAL } from "./redcapRules.ts";

const slam = { name: "slam" };
const sweep = { name: "sweep" };
const low = REDCAP_PROPOSAL.sweep;
const eligible = [slam, sweep, low];

test("Redcap preserves its opening priority above half HP", () => {
  assert.equal(pickRedcapAttack(eligible, 46, 90, slam.name), slam);
  assert.equal(pickRedcapAttack([sweep, low], 90, 90, ""), sweep);
  assert.equal(pickRedcapAttack([low], 90, 90, ""), null);
});

test("at half HP Redcap alternates the new sweep with the overhead when both are in range", () => {
  assert.equal(pickRedcapAttack(eligible, 45, 90, slam.name), low);
  assert.equal(pickRedcapAttack(eligible, 45, 90, low.name), slam);
  assert.equal(pickRedcapAttack([slam], 1, 90, slam.name), slam);
  assert.equal(pickRedcapAttack([], 1, 90, ""), null);
});

test("Redcap appends its new attack so the two existing snapshot indices stay stable", () => {
  const source = readFileSync(new URL("./mobs.ts", import.meta.url), "utf8");
  const cfg = source.slice(source.indexOf("  redcap: {"), source.indexOf("  soldier: {"));
  assert.deepEqual(
    [...cfg.matchAll(/A\(\{ (?:name: "(\w+)"|(\.\.\.REDCAP_PROPOSAL\.sweep))/g)].map((m) => m[1] ?? m[2]),
    ["slam", "sweep", "...REDCAP_PROPOSAL.sweep"],
  );
});
