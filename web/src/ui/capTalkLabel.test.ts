import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { seraSays } from "../game/systems/cap-loop.ts";
import { capTalkLabel } from "./capTalkLabel.ts";

test("the talk phrase names the speaker, the role, and the full line", () => {
  assert.equal(
    capTalkLabel({ name: "Sera", role: "Hunter", text: "A proper edge. Good." }),
    "Sera, Hunter. A proper edge. Good.",
  );
  assert.equal(
    capTalkLabel({ name: "Brother Caldus", role: "Priest of the last rites", text: "The road takes whom it takes." }),
    "Brother Caldus, Priest of the last rites. The road takes whom it takes.",
  );
});

test("a missing name or role is left out, and an empty line is just the speaker", () => {
  assert.equal(capTalkLabel({ name: "Sera", role: "", text: "Hello." }), "Sera. Hello.");
  assert.equal(capTalkLabel({ name: "", role: "Hunter", text: "Hello." }), "Hunter. Hello.");
  assert.equal(capTalkLabel({ name: "", role: "", text: "Hello." }), "Hello.");
  assert.equal(capTalkLabel({ name: "Sera", role: "Hunter", text: "" }), "Sera, Hunter");
  assert.equal(capTalkLabel({ name: "", role: "", text: "" }), "");
});

test("blank talk and surrounding space add no extra words", () => {
  assert.equal(capTalkLabel(null), "");
  assert.equal(capTalkLabel(undefined), "");
  assert.equal(capTalkLabel({ name: "  ", role: " \n", text: "  " }), "");
  assert.equal(capTalkLabel({ name: " Sera ", role: " Hunter ", text: " Hello. " }), "Sera, Hunter. Hello.");
});

test("Sera's substituted greeting stays one phrase under her name", () => {
  const text = seraSays(() => 0).join(" ");
  const phrase = capTalkLabel({ name: "Sera", role: "Hunter", text });
  assert.equal(phrase, `Sera, Hunter. ${text}`);
  assert.equal(phrase.slice(phrase.length - text.length), text);
  assert.equal(phrase.split(text).length, 2);
});

test("CapTalk speaks that phrase once, for the line the player is shown", () => {
  const src = readFileSync(new URL("./CapTalk.tsx", import.meta.url), "utf8");
  assert.match(src, /import \{ capTalkLabel \} from "\.\/capTalkLabel"/);
  assert.match(src, /const next = said && talk \? \{ \.\.\.hud, talk: \{ \.\.\.talk, text: lines! \} \} : hud;/);
  assert.match(src, /<div className="vm-prompt-announcement" aria-live="polite" aria-atomic="true" title=\{title\}>\{capTalkLabel\(next\.talk\)\}<\/div>/);
  assert.equal(src.includes("aria-label={capTalkLabel"), false);
  assert.equal(src.includes('aria-label={next'), false);
});
