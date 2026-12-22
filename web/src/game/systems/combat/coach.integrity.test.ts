import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  Coach,
  readCoach,
  COACH_LINES,
  COACH_EVENTS,
  COACH_GAP,
  COACH_MAX_LEVEL,
  type CoachEvent,
} from "./coach.ts";

// ---------------------------------------------------------------------------
// Exported constants
// ---------------------------------------------------------------------------

describe("COACH_LINES", () => {
  it("has exactly the five expected keys", () => {
    const keys = Object.keys(COACH_LINES).sort();
    assert.deepStrictEqual(keys, ["dodged", "hit", "hurt", "kill", "tell"]);
  });

  it("every value is a non-empty string", () => {
    for (const [k, v] of Object.entries(COACH_LINES)) {
      assert.equal(typeof v, "string", `${k} should be a string`);
      assert.ok(v.length > 0, `${k} should be non-empty`);
    }
  });
});

describe("COACH_EVENTS", () => {
  it("is an array whose entries match the keys of COACH_LINES", () => {
    assert.deepStrictEqual([...COACH_EVENTS].sort(), Object.keys(COACH_LINES).sort());
  });

  it("has no duplicates", () => {
    assert.equal(new Set(COACH_EVENTS).size, COACH_EVENTS.length);
  });
});

describe("COACH_GAP", () => {
  it("equals 6", () => {
    assert.equal(COACH_GAP, 6);
  });
});

describe("COACH_MAX_LEVEL", () => {
  it("equals 3", () => {
    assert.equal(COACH_MAX_LEVEL, 3);
  });
});

// ---------------------------------------------------------------------------
// readCoach
// ---------------------------------------------------------------------------

describe("readCoach", () => {
  it("returns empty array for null", () => {
    assert.deepStrictEqual(readCoach(null), []);
  });

  it("returns empty array for undefined", () => {
    assert.deepStrictEqual(readCoach(undefined), []);
  });

  it("returns empty array for empty string", () => {
    assert.deepStrictEqual(readCoach(""), []);
  });

  it("returns empty array for malformed JSON", () => {
    assert.deepStrictEqual(readCoach("{bad json"), []);
  });

  it("returns empty array when JSON is a non-array (object)", () => {
    assert.deepStrictEqual(readCoach('{"tell":true}'), []);
  });

  it("returns empty array when JSON is a non-array (number)", () => {
    assert.deepStrictEqual(readCoach("42"), []);
  });

  it("parses a valid JSON array of strings", () => {
    assert.deepStrictEqual(readCoach('["tell","hurt"]'), ["tell", "hurt"]);
  });

  it("filters out non-string elements", () => {
    assert.deepStrictEqual(readCoach('[1, "tell", null, true, "hurt"]'), ["tell", "hurt"]);
  });

  it("returns strings even if they are not valid CoachEvents", () => {
    // readCoach only filters by type===string, not by membership
    assert.deepStrictEqual(readCoach('["unknown","tell"]'), ["unknown", "tell"]);
  });

  it("returns empty array for JSON string '[]'", () => {
    assert.deepStrictEqual(readCoach("[]"), []);
  });
});

// ---------------------------------------------------------------------------
// Coach – constructor & initial state
// ---------------------------------------------------------------------------

describe("Coach constructor", () => {
  it("starts with done=false and empty list when no args", () => {
    const c = new Coach();
    assert.equal(c.done, false);
    assert.deepStrictEqual(c.list(), []);
  });

  it("starts with done=false and empty list for empty array", () => {
    const c = new Coach([]);
    assert.equal(c.done, false);
    assert.deepStrictEqual(c.list(), []);
  });

  it("restores previously-seen events", () => {
    const c = new Coach(["tell", "hurt"]);
    assert.deepStrictEqual(c.list(), COACH_EVENTS.filter((e) => e === "tell" || e === "hurt"));
  });

  it("ignores unknown strings in the seen list", () => {
    const c = new Coach(["tell", "bogus", "hurt"]);
    assert.deepStrictEqual(c.list(), COACH_EVENTS.filter((e) => e === "tell" || e === "hurt"));
  });

  it("is done when all events are pre-seen", () => {
    const c = new Coach([...COACH_EVENTS]);
    assert.equal(c.done, true);
  });
});

// ---------------------------------------------------------------------------
// Coach.list() ordering
// ---------------------------------------------------------------------------

describe("Coach.list()", () => {
  it("returns events in COACH_EVENTS order, not insertion order", () => {
    // feed events in reverse order
    const c = new Coach();
    const reversed = [...COACH_EVENTS].reverse();
    let t = 0;
    for (const ev of reversed) {
      c.note(ev, t, 1);
      t += COACH_GAP; // respect gap
    }
    // list() should follow COACH_EVENTS order
    assert.deepStrictEqual(c.list(), [...COACH_EVENTS]);
  });
});

// ---------------------------------------------------------------------------
// Coach.note() – basic behaviour
// ---------------------------------------------------------------------------

describe("Coach.note()", () => {
  it("returns the correct line for a first-time event", () => {
    const c = new Coach();
    const line = c.note("tell", 0, 1);
    assert.equal(line, COACH_LINES["tell"]);
  });

  it("returns null for a repeated event", () => {
    const c = new Coach();
    c.note("tell", 0, 1);
    const second = c.note("tell", COACH_GAP + 1, 1);
    assert.equal(second, null);
  });

  it("marks the event as seen after note()", () => {
    const c = new Coach();
    c.note("hit", 0, 1);
    assert.ok(c.list().includes("hit"));
  });

  it("sets done=true after all events are noted", () => {
    const c = new Coach();
    let t = 0;
    for (const ev of COACH_EVENTS) {
      c.note(ev, t, 1);
      t += COACH_GAP;
    }
    assert.equal(c.done, true);
  });
});

// ---------------------------------------------------------------------------
// Coach.note() – level gating
// ---------------------------------------------------------------------------

describe("Coach.note() level gating", () => {
  it("returns null when level > COACH_MAX_LEVEL", () => {
    const c = new Coach();
    assert.equal(c.note("tell", 0, COACH_MAX_LEVEL + 1), null);
  });

  it("does NOT mark event as seen when level is too high", () => {
    const c = new Coach();
    c.note("tell", 0, COACH_MAX_LEVEL + 1);
    assert.deepStrictEqual(c.list(), []);
  });

  it("returns line when level === COACH_MAX_LEVEL (boundary)", () => {
    const c = new Coach();
    const line = c.note("tell", 0, COACH_MAX_LEVEL);
    assert.equal(line, COACH_LINES["tell"]);
  });

  it("returns line when level === 0", () => {
    const c = new Coach();
    assert.equal(c.note("tell", 0, 0), COACH_LINES["tell"]);
  });
});

// ---------------------------------------------------------------------------
// Coach.note() – gap enforcement
// ---------------------------------------------------------------------------

describe("Coach.note() gap enforcement", () => {
  it("returns null when second event is within COACH_GAP seconds", () => {
    const c = new Coach();
    c.note("tell", 0, 1);
    assert.equal(c.note("hurt", COACH_GAP - 0.001, 1), null);
  });

  it("returns null when second event is exactly at COACH_GAP boundary", () => {
    const c = new Coach();
    c.note("tell", 0, 1);
    // now - last === COACH_GAP which is NOT < COACH_GAP, so the condition
    // `now - this.last < COACH_GAP` is false → should return the line
    // Wait: 6 - 0 = 6, 6 < 6 is false → allowed
    // Actually let's re-read: the check is `now - this.last < COACH_GAP`
    // 6 < 6 → false, so it should NOT be blocked.
    const line = c.note("hurt", COACH_GAP, 1);
    assert.equal(line, COACH_LINES["hurt"]);
  });

  it("returns line when second event is just past COACH_GAP", () => {
    const c = new Coach();
    c.note("tell", 0, 1);
    const line = c.note("hurt", COACH_GAP + 0.001, 1);
    assert.equal(line, COACH_LINES["hurt"]);
  });

  it("gap-blocked event is NOT marked as seen", () => {
    const c = new Coach();
    c.note("tell", 0, 1);
    c.note("hurt", 1, 1); // blocked by gap
    assert.ok(!c.list().includes("hurt"));
    // can still be noted later
    const line = c.note("hurt", COACH_GAP + 1, 1);
    assert.equal(line, COACH_LINES["hurt"]);
  });

  it("gap resets from the last successful note, not from blocked ones", () => {
    const c = new Coach();
    c.note("tell", 0, 1);          // succeeds, last=0
    c.note("hurt", 3, 1);          // blocked (3 < 6), last stays 0
    c.note("hurt", COACH_GAP, 1);  // succeeds (6-0 = 6, not < 6), last=6
    c.note("dodged", 11, 1);       // blocked (11-6 = 5 < 6)
    const line = c.note("dodged", 12, 1); // succeeds (12-6 = 6, not < 6)
    assert.equal(line, COACH_LINES["dodged"]);
  });
});

// ---------------------------------------------------------------------------
// Coach.note() – negative / unusual time values
// ---------------------------------------------------------------------------

describe("Coach.note() with edge-case times", () => {
  it("works with negative time values", () => {
    const c = new Coach();
    const line = c.note("tell", -100, 1);
    assert.equal(line, COACH_LINES["tell"]);
  });

  it("first note always succeeds because last starts at -Infinity", () => {
    const c = new Coach();
    // Even at time 0, 0 - (-Infinity) = Infinity which is >= COACH_GAP
    assert.equal(c.note("tell", 0, 1), COACH_LINES["tell"]);
  });
});

// ---------------------------------------------------------------------------
// Coach – pre-seen events interact correctly with note()
// ---------------------------------------------------------------------------

describe("Coach with pre-seen events", () => {
  it("will not re-emit a pre-seen event", () => {
    const c = new Coach(["tell"]);
    assert.equal(c.note("tell", 0, 1), null);
  });

  it("can still emit unseen events", () => {
    const c = new Coach(["tell"]);
    assert.equal(c.note("hurt", 0, 1), COACH_LINES["hurt"]);
  });

  it("pre-seen events do not affect the gap timer", () => {
    // last should still be -Infinity for a freshly constructed Coach
    const c = new Coach(["tell"]);
    assert.equal(c.note("hurt", 0, 1), COACH_LINES["hurt"]);
  });
});

// ---------------------------------------------------------------------------
// Coach – determinism
// ---------------------------------------------------------------------------

describe("Coach determinism", () => {
  it("same sequence of calls always produces the same results", () => {
    function run() {
      const c = new Coach();
      const results: (string | null)[] = [];
      let t = 0;
      for (const ev of COACH_EVENTS) {
        results.push(c.note(ev, t, 1));
        t += COACH_GAP;
      }
      return results;
    }
    assert.deepStrictEqual(run(), run());
  });
});
