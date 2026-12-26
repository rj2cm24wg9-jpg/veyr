import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { padDeadZoneHint, padDeadZoneValueText } from "./padDeadZone.ts";

// Controller settings named these "dead zone" and spoke only a percent.
// A television player could not tell that leans up to that percent are
// ignored, or which way to move the slider when a resting stick walks
// or turns the view. The readout stays the percent. Speech says what
// that percent does. One line above the sliders says when to raise it.
// The button list already says which stick moves and which looks.

test("the dead zone line says what the number is and when to raise it", () => {
  assert.equal(
    padDeadZoneHint,
    "Dead zone is how far the stick can lean and still do nothing. Raise it if the character walks or the view turns while the stick is resting.",
  );
  assert.equal(padDeadZoneHint.includes("left stick moves"), false);
  assert.equal(padDeadZoneHint.includes("right stick looks"), false);
});

test("each stick's spoken value says leans up to the percent do nothing", () => {
  assert.equal(
    padDeadZoneValueText("left", 18),
    "18%. Leans of the left stick up to this do nothing. Past it, you walk.",
  );
  assert.equal(
    padDeadZoneValueText("right", 18),
    "18%. Leans of the right stick up to this do nothing. Past it, the view turns.",
  );
  assert.equal(
    padDeadZoneValueText("left", 5),
    "5%. Leans of the left stick up to this do nothing. Past it, you walk.",
  );
  assert.equal(
    padDeadZoneValueText("right", 45),
    "45%. Leans of the right stick up to this do nothing. Past it, the view turns.",
  );
});

test("the two sticks do not share a sentence", () => {
  const left = padDeadZoneValueText("left", 18);
  const right = padDeadZoneValueText("right", 22);
  assert.equal(left.includes("view"), false);
  assert.equal(left.includes("right"), false);
  assert.equal(right.includes("walk"), false);
  assert.equal(right.includes("left"), false);
  assert.equal(left.startsWith("18%."), true);
  assert.equal(right.startsWith("22%."), true);
});

test("the controller screen shows the line and speaks it on the dead zone sliders only", () => {
  const src = readFileSync(new URL("./PlatformSettings.tsx", import.meta.url), "utf8");
  const hintAt = src.indexOf("{k === \"deadLeft\" && <p>{padDeadZoneHint}</p>}");
  const slideAt = src.indexOf("valueText={k === \"deadLeft\"");
  const detailsAt = src.indexOf("<details");
  assert.ok(hintAt > 0 && slideAt > hintAt, "the line does not sit above the dead zone sliders");
  assert.ok(detailsAt > slideAt, "the line is inside the button list");
  assert.ok(
    src.includes('padDeadZoneValueText(k === "deadLeft" ? "left" : "right", set[k])'),
    "dead zone sliders do not speak the lean",
  );
  assert.ok(
    src.includes("aria-valuetext={valueText ?? `${value}%`}"),
    "a slider without its own spoken value does not keep the percent",
  );
  assert.ok(src.includes('["look", "Camera speed"]'), "camera speed label changed");
  assert.ok(src.includes('["aim", "Aiming speed"]'), "aiming speed label changed");
  assert.equal(src.split("padDeadZoneValueText").length - 1, 2, "dead zone speech is not used once");
});
