import assert from "node:assert/strict";
import test from "node:test";
import { chartOf, type ChartInput } from "./chart.ts";
import { revealSurvey, type Discovery } from "./discovery.ts";
import { ZONES } from "./zones.ts";
import { HOLLOW } from "../world/mineLayout.ts";

const entrance = { x: ZONES.mine.ox, z: 4, yaw: 0 };
const input: ChartInput = { zone: "mine", me: entrance, shrines: new Set(), visited: ["mine"], objective: null, allies: [] };
const landmarks = (chart: ChartInput) => chartOf(chart).marks.filter((pin) => pin.k === "landmark");

test("Amethyst Hollow is absent from old, malformed and mine-entrance surveys", () => {
  const survey: Discovery = {};
  revealSurvey(survey, "mine", entrance.x, entrance.z);
  for (const saved of [undefined, "invalid", survey.mine]) assert.deepEqual(landmarks({ ...input, survey: saved }), []);
});

test("the existing survey reveals a single zone-local landmark and retains it on returning", () => {
  const survey: Discovery = {};
  revealSurvey(survey, "mine", ZONES.mine.ox + HOLLOW.x, HOLLOW.z);
  const reloaded: Discovery = JSON.parse(JSON.stringify(survey));
  const chart = { ...input, survey: reloaded.mine };
  assert.deepEqual(landmarks(chart), [{ k: "landmark", x: HOLLOW.x, z: HOLLOW.z, label: "The Amethyst Hollow" }]);
  assert.deepEqual(landmarks({ ...chart, zone: "kingdom" }), []);
});
