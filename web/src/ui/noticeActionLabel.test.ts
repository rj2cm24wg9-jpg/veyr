import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { noticeActionLabel, noticeJournalLabel } from "./noticeActionLabel.ts";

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
  assert.ok(src.includes('import { noticeActionLabel, noticeJournalLabel } from "./noticeActionLabel";'), "buttons do not use the label helper");
  assert.ok(src.includes('const takeLabel = noticeActionLabel("take", n.title);'), "take name is not the note-specific helper");
  assert.ok(src.includes('const showLabel = noticeActionLabel("show", n.title);'), "show name is not the note-specific helper");
  assert.ok(src.includes('const putLabel = noticeActionLabel("put", n.title);'), "put name is not the note-specific helper");
  assert.equal(src.split('noticeActionLabel("take", n.title)').length - 1, 1, "take name is computed more than once");
  assert.equal(src.split('noticeActionLabel("show", n.title)').length - 1, 1, "show name is computed more than once");
  assert.equal(src.split('noticeActionLabel("put", n.title)').length - 1, 1, "put name is computed more than once");
  assert.ok(
    src.includes('<button type="button" className="vm-mbtn vm-nb-take" onClick={take} title={takeLabel} aria-label={takeLabel}>Take this work</button>'),
    "take button lost its handler, class, tooltip or visible words",
  );
  assert.ok(
    src.includes('<button type="button" className="vm-mbtn small vm-nb-follow" onClick={() => pick.set(false)} title={putLabel} aria-label={putLabel}>Put it back</button>'),
    "put-back button lost its handler, class, tooltip or visible words",
  );
  assert.ok(
    src.includes('<button type="button" className="vm-mbtn small vm-nb-follow" onClick={() => pick.set(true)} title={showLabel} aria-label={showLabel}>Show on objective line</button>'),
    "pick show button lost its handler, class, tooltip or visible words",
  );
  assert.ok(
    src.includes('<button type="button" className="vm-mbtn small vm-nb-follow" onClick={onFollow} title={showLabel} aria-label={showLabel}>Show on objective line</button>'),
    "follow show button lost its handler, class, tooltip or visible words",
  );
  assert.equal(src.split('>Take this work</button>').length - 1, 1, "take visible text changed");
  assert.equal(src.split('>Put it back</button>').length - 1, 1, "put-back visible text changed");
  assert.equal(src.split('>Show on objective line</button>').length - 1, 2, "show visible text changed");
  assert.equal(src.split("title={showLabel} aria-label={showLabel}").length - 1, 2, "one show button does not share its tooltip and name");
  assert.equal(src.split("title={takeLabel} aria-label={takeLabel}").length - 1, 1, "take tooltip and name can drift");
  assert.equal(src.split("title={putLabel} aria-label={putLabel}").length - 1, 1, "put-back tooltip and name can drift");
  assert.equal(src.includes('onClick={take}>Take this work</button>'), false, "take button is still unnamed");
  assert.equal(src.includes('pick.set(false)}>Put it back</button>'), false, "put-back button is still unnamed");
  assert.equal(src.includes('pick.set(true)}>Show on objective line</button>'), false, "pick show button is still unnamed");
  assert.equal(src.includes('onClick={onFollow}>Show on objective line</button>'), false, "follow show button is still unnamed");
  assert.ok(
    src.includes('<button ref={closeRef} className="vm-icon" onClick={() => api.press("close")} aria-label="Close">'),
    "close button changed",
  );
  assert.equal(src.includes('title="Close"'), false, "close button gained a tooltip");
});

test("Open the Journal shares one name for the tooltip and the reader", () => {
  assert.equal(noticeJournalLabel(), "Open the Journal");
  const src = readFileSync(new URL("./Noticeboard.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const journalLabel = noticeJournalLabel();"), "journal name is not the helper");
  assert.equal(src.split("noticeJournalLabel(").length - 1, 1, "journal name is computed more than once");
  assert.ok(
    src.includes('<button type="button" className="vm-mbtn vm-nb-journal" onClick={onJournal} title={journalLabel} aria-label={journalLabel}>Open the Journal</button>'),
    "journal button lost its handler, class, tooltip or visible words",
  );
  assert.equal(src.split(">Open the Journal</button>").length - 1, 1, "journal visible text changed");
  assert.equal(src.includes('onClick={onJournal}>Open the Journal</button>'), false, "journal button has no name");
  assert.equal(src.includes('aria-label="Open the Journal"'), false, "journal name is inlined");
  assert.equal(src.includes('title="Open the Journal"'), false, "journal tooltip is inlined");
});
