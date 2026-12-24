import test from "node:test";
import assert from "node:assert/strict";
import { bearing, cueSays, doing, gotUp, tagSays, plateY, crafted } from "./doing.ts";

// What others are told a player is doing comes only from the action and its length, which is all that is sent.
test("each job is named by the length Game gives it", () => {
  for (const s of [1.2, 0.9, 0.68]) assert.equal(doing("gather", s), "Chopping"); // the three axe tiers
  assert.equal(doing("gather", 0.7), "Mining");
  for (const s of [0.62, 0.53, 0.5]) assert.equal(doing("gather", s), "Gathering"); // by hand, with or without the forage mark
  for (const s of [1.1, 3.3, 4.3]) assert.equal(doing("gather", s), "Tending"); // a revive or a kill being dressed
});

test("fighting, moving and standing still are not jobs", () => {
  for (const a of ["none", "light1", "heavy", "dodge", "cast", "dead", "hurt"]) assert.equal(doing(a, 0.7), "");
});

// The one shared step a partner can be watched through from what is sent: down, tended, up again, then nothing.
test("the tag asks for help while they are down, says so when they rise, and then settles", () => {
  assert.equal(tagSays(true, 0, 0, ""), "Needs help");
  assert.equal(tagSays(true, 2, 1, "Mining"), "Needs help"); // down comes before anything older
  assert.equal(tagSays(false, 2.5, 0, ""), "Up again");
  assert.equal(tagSays(false, 0, 1, "Tending"), "Tending");
  assert.equal(tagSays(false, 0, 0, "Tending"), "");
});

test("rising where they fell is being helped up; waking somewhere else is not", () => {
  assert.equal(gotUp(10, 5, 10.4, 5.2), true);
  assert.equal(gotUp(10, 5, 0, -6), false);
  assert.equal(gotUp(null, null, 10, 5), false); // never seen down
});

// The marker for a partner you cannot see: which way they are from where you look, and the one thing most worth knowing.
test("the bearing is measured from the way the camera looks: ahead 0, right a quarter turn, behind a half", () => {
  const near = (got: number, want: number) => assert.ok(Math.abs(got - want) < 1e-6, `${got} is not ${want}`);
  near(bearing(0, -5, 0, -1), 0); // looking north (-z), they are north
  near(bearing(5, 0, 0, -1), Math.PI / 2); // east is to the right
  near(bearing(-5, 0, 0, -1), -Math.PI / 2);
  near(Math.abs(bearing(0, 5, 0, -1)), Math.PI);
  near(bearing(5, 0, 1, 0), 0); // turned to face east, they are ahead
});

test("the marker says the most pressing thing first", () => {
  assert.equal(cueSays("Needs help", true, true), "Needs help");
  assert.equal(cueSays("Mining", true, true), "Mining"); // the tag over their head, when they have one
  assert.equal(cueSays("", true, true), "Fighting");
  assert.equal(cueSays("", false, true), "Travelling");
  assert.equal(cueSays("", false, false), "");
});

// The tag over a partner in view: a fight shows, a journey does not, and being down still comes before either.
test("the tag says Fighting while they trade blows, nothing while they travel, and down before both", () => {
  assert.equal(tagSays(false, 0, 0, "", true, false), "Fighting");
  assert.equal(tagSays(false, 0, 1, "Mining", true, false), "Fighting");
  assert.equal(tagSays(false, 0, 0, "", true, true), "Fighting"); // a fight on the move is still a fight
  assert.equal(tagSays(false, 0, 1, "Chopping", false, true), ""); // gone from the tree
  assert.equal(tagSays(true, 0, 1, "Chopping", true, true), "Needs help");
  assert.equal(tagSays(false, 1, 0, "", true, false), "Up again");
});

test("a nameplate moves under the objective banner only where the banner would cover it", () => {
  const banner = { l: 300, r: 540, t: 32, b: 66 };
  assert.equal(plateY(420, 110, 80, 50, banner), 118); // the tag's top would be behind it
  assert.equal(plateY(420, 90, 80, 30, banner), 98); // the name would be
  assert.equal(plateY(560, 60, 80, 30, banner), 98); // an edge of the plate overlaps
  assert.equal(plateY(581, 60, 80, 30, banner), 60); // just past its right edge
  assert.equal(plateY(259, 60, 80, 30, banner), 60); // just past its left edge
  assert.equal(plateY(420, 97, 80, 30, banner), 97); // clear below
  assert.equal(plateY(420, 30, 80, 20, banner), 30); // clear above
  assert.equal(plateY(420, 60, 80, 30, null), 60); // no banner on show
});

test("a partner has crafted only when their count goes up, never on the first one heard", () => {
  assert.equal(crafted(null, 12), false); // joining someone who has made things before
  assert.equal(crafted(12, 13), true);
  assert.equal(crafted(12, 17), true); // several at once
  assert.equal(crafted(12, 12), false);
  assert.equal(crafted(12, 3), false);
  assert.equal(crafted(12, undefined), false); // a client that sends no count
});

test("a nameplate moves off a townsperson's name label, the shorter way, and never back under the banner", () => {
  const banner = { l: 300, r: 540, t: 32, b: 66 };
  const label = { l: 390, r: 450, t: 120, b: 150 };
  assert.equal(plateY(420, 130, 80, 30, banner, [label]), 118); // mostly above it: up
  assert.equal(plateY(420, 170, 80, 30, banner, [label]), 182); // mostly below it: down
  assert.equal(plateY(600, 140, 80, 30, banner, [label]), 140); // to one side of it: left alone
  const high = { l: 390, r: 450, t: 70, b: 100 };
  assert.equal(plateY(420, 60, 80, 30, banner, [high]), 132); // no room between banner and label: under both
  const stacked = [label, { l: 390, r: 450, t: 152, b: 180 }];
  assert.equal(plateY(420, 170, 80, 30, banner, stacked), 212); // clear of the pair, not just of one
  assert.equal(plateY(420, 20, 80, 30, null, [{ l: 390, r: 450, t: 10, b: 40 }]), 72); // never off the top of the screen
});

test("a nameplate is not moved off a label in behind the HUD", () => {
  const label = { l: 390, r: 450, t: 120, b: 150 };
  const panel = { l: 0, r: 400, t: 0, b: 119 };
  assert.equal(plateY(420, 130, 80, 30, null, [label], [panel]), 182); // above is under the panel: go below
  assert.equal(plateY(420, 60, 80, 30, null, [label], [panel]), 60); // on no label: stays with its owner
  const banner = { l: 300, r: 540, t: 152, b: 190 };
  assert.equal(plateY(420, 130, 80, 30, banner, [label], [panel]), 222); // panel above, banner below the label: under the banner
});
