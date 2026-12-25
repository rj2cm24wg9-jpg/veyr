import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { noticeActionLabel } from "./noticeActionLabel.ts";

// Pinned actions repeat the same words on every note. The name has to
// say which note, because the visible text does not.

test("take, show and put name the note and keep the action", () => {
  assert.equal(noticeActionLabel("take", "Find Cookie's Castle"), "Take this work: Find Cookie's Castle");
  assert.equal(noticeActionLabel("show", "Make a Leather Cap"), "Show Make a Leather Cap on objective line");
  assert.equal(noticeActionLabel("put", "Smoke and Bees"), "Put Smoke and Bees back");
  assert.equal(noticeActionLabel("take", "A: B"), "Take this work: A: B");
  assert.equal(noticeActionLabel("show", "Put it back"), "Show Put it back on objective line");
  assert.equal(noticeActionLabel("put", "Show on objective line"), "Put Show on objective line back");
});

test("pinned notice buttons speak the helper and keep their visible words", () => {
  const src = readFileSync(new URL("./Noticeboard.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { noticeActionLabel } from "./noticeActionLabel";'), "buttons do not use the label helper");
  assert.ok(
    src.includes('<button type="button" className="vm-mbtn vm-nb-take" onClick={take} aria-label={noticeActionLabel("take", n.title)}>Take this work</button>'),
    "take button lost its handler, class or visible words",
  );
  assert.ok(
    src.includes('<button type="button" className="vm-mbtn small vm-nb-follow" onClick={() => pick.set(false)} aria-label={noticeActionLabel("put", n.title)}>Put it back</button>'),
    "put-back button lost its handler, class or visible words",
  );
  assert.ok(
    src.includes('<button type="button" className="vm-mbtn small vm-nb-follow" onClick={() => pick.set(true)} aria-label={noticeActionLabel("show", n.title)}>Show on objective line</button>'),
    "pick show button lost its handler, class or visible words",
  );
  assert.ok(
    src.includes('<button type="button" className="vm-mbtn small vm-nb-follow" onClick={onFollow} aria-label={noticeActionLabel("show", n.title)}>Show on objective line</button>'),
    "follow show button lost its handler, class or visible words",
  );
  assert.equal(src.split('>Take this work</button>').length - 1, 1, "take visible text changed");
  assert.equal(src.split('>Put it back</button>').length - 1, 1, "put-back visible text changed");
  assert.equal(src.split('>Show on objective line</button>').length - 1, 2, "show visible text changed");
  assert.equal(src.split('noticeActionLabel("show", n.title)').length - 1, 2, "one show button is still unnamed");
  assert.equal(src.includes('onClick={take}>Take this work</button>'), false, "take button is still unnamed");
  assert.equal(src.includes('pick.set(false)}>Put it back</button>'), false, "put-back button is still unnamed");
  assert.equal(src.includes('pick.set(true)}>Show on objective line</button>'), false, "pick show button is still unnamed");
  assert.equal(src.includes('onClick={onFollow}>Show on objective line</button>'), false, "follow show button is still unnamed");
});
