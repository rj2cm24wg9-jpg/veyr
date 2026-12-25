import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { CUES } from "./cues.ts";

// Every sound the game can play is either captioned or has something on screen that says the same. A new one has to be
// put in one list or the other.
const SEEN: Record<string, string> = {
  swing: "the swing animation", hit: "damage numbers", hurt: "the health bar", crit: "damage numbers", dodge: "the roll",
  step: "the walker", gather: "the strike and the node", pickup: "the pickup notice", craft: "the item arrives",
  ui: "the button", deny: "the refusal message", ember: "the ember cast", burn: "damage numbers", yelp: "the creature flinching",
  wind: "the wind-up pose and ground shape", clack: "the thing that knocks", squeak: "the pose", twang: "the arrow",
  river: "the water life itself", thud: "the landing and its dust", charge: "the ground shape", beam: "the beam",
  death: "the death screen or the body", thunder: "the lightning flash",
};

const source = readFileSync(new URL("../game/engine/audio.ts", import.meta.url), "utf8");
const cueSection = source.slice(source.indexOf("// ------------------------------------------------------------ cues"), source.indexOf("/** Music box:"));
const methods = [...cueSection.matchAll(/^  (\w+)\([^\n]*\{\n([\s\S]*?)^  \}$|^  (\w+)\([^\n]*\{[^\n]*\}$/gm)]
  .map((m) => ({ name: m[1] ?? m[3], body: m[0] }))
  .filter((m) => !/^  private /.test(m.body));

test("every sound is captioned or has a visual cue", () => {
  assert.ok(methods.length > 30, `only ${methods.length} sounds found`);
  for (const { name, body } of methods) assert.ok(body.includes("this.tell(") || name in SEEN, `${name} has neither a caption nor a visual cue`);
});

test("every caption is told by some sound", () => {
  for (const cue of Object.keys(CUES)) assert.ok(source.includes(`"${cue}"`), `${cue} is never told`);
});
