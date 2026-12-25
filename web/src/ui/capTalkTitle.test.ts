import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { capTalkLabel } from "./capTalkLabel.ts";
import { capTalkTitle } from "./capTalkTitle.ts";

// The spoken phrase already names the speaker, the role, and the line.
// The line itself had no title, so hovering named nobody.

test("the title names the speaker and the role when both are present", () => {
  assert.equal(capTalkTitle({ name: "Sera", role: "Hunter" }), "Sera, Hunter");
  assert.equal(
    capTalkTitle({ name: "Brother Caldus", role: "Priest of the last rites" }),
    "Brother Caldus, Priest of the last rites",
  );
});

test("a missing name or role is left out, and blank talk has no title", () => {
  assert.equal(capTalkTitle({ name: "Sera", role: "" }), "Sera");
  assert.equal(capTalkTitle({ name: "", role: "Hunter" }), "Hunter");
  assert.equal(capTalkTitle({ name: "", role: "" }), "");
  assert.equal(capTalkTitle(null), "");
  assert.equal(capTalkTitle(undefined), "");
});

test("surrounding space adds nothing, and the line is not part of the title", () => {
  assert.equal(capTalkTitle({ name: "  ", role: " \n" }), "");
  assert.equal(capTalkTitle({ name: " Sera ", role: " Hunter " }), "Sera, Hunter");
  const talk = { name: "Sera", role: "Hunter", text: "A proper edge. Good." };
  assert.equal(capTalkTitle(talk), "Sera, Hunter");
  assert.equal(capTalkTitle(talk).includes(talk.text), false);
  assert.equal(capTalkLabel(talk), `${capTalkTitle(talk)}. ${talk.text}`);
  assert.equal(capTalkLabel({ name: "Sera", role: "", text: "Hello." }), `${capTalkTitle({ name: "Sera", role: "" })}. Hello.`);
  assert.equal(capTalkTitle({ name: "Sera", role: "Hunter", text: "" }), capTalkLabel({ name: "Sera", role: "Hunter", text: "" }));
});

test("CapTalk titles the shown line with that name and does not aria-label the phrase", () => {
  const src = readFileSync(new URL("./CapTalk.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { capTalkTitle } from "./capTalkTitle";'), "talk does not use the title helper");
  assert.equal(src.split("capTalkTitle(").length - 1, 1, "speaker title is computed more than once");
  assert.ok(src.includes("const title = capTalkTitle(next.talk);"), "title is not the shown line's speaker");
  assert.ok(
    src.includes('<div className="vm-prompt-announcement" aria-live="polite" aria-atomic="true" title={title}>{capTalkLabel(next.talk)}</div>'),
    "the speaker line has no title",
  );
  assert.ok(src.includes("<div title={title}>{children(next)}</div>"), "hovering the talk the player sees does not name the speaker");
  assert.equal(src.includes("aria-label={capTalkLabel"), false);
  assert.equal(src.includes("aria-label={capTalkTitle"), false);
  assert.equal(src.includes("aria-label={title"), false);
  assert.equal(src.includes("aria-label={next"), false);
});
