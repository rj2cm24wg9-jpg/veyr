import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { MountCtx } from "./steed.ts";
import {
  STEED_LEVEL,
  STEED_SPEED,
  STEED_TURN,
  STEED_CALL,
  STEED_HEIGHT,
  SADDLE_Y,
  RIDER_HIP,
  GALLOP_STAM,
  mountRefusal,
  rideSpeed,
  galloping,
} from "./steed.ts";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** A valid outdoor, single-player, non-combat context that should be accepted. */
function baseCtx(overrides: Partial<MountCtx> = {}): MountCtx {
  return {
    level: STEED_LEVEL,
    online: false,
    zone: "over", // known outdoor zone
    inCombat: false,
    dead: false,
    busy: false,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Exported numeric constants – finite, positive, sane bounds
// ---------------------------------------------------------------------------

describe("steed constants integrity", () => {
  it("STEED_LEVEL is a positive integer", () => {
    assert.ok(Number.isInteger(STEED_LEVEL));
    assert.ok(STEED_LEVEL > 0);
    assert.ok(STEED_LEVEL <= 100); // sane upper bound
  });

  it("STEED_SPEED.trot and .gallop are finite positive numbers", () => {
    assert.ok(Number.isFinite(STEED_SPEED.trot));
    assert.ok(Number.isFinite(STEED_SPEED.gallop));
    assert.ok(STEED_SPEED.trot > 0);
    assert.ok(STEED_SPEED.gallop > 0);
  });

  it("STEED_SPEED has exactly trot and gallop keys", () => {
    const keys = Object.keys(STEED_SPEED).sort();
    assert.deepEqual(keys, ["gallop", "trot"]);
  });

  it("STEED_SPEED values are within plausible bounds (1–50 m/s)", () => {
    assert.ok(STEED_SPEED.trot >= 1 && STEED_SPEED.trot <= 50);
    assert.ok(STEED_SPEED.gallop >= 1 && STEED_SPEED.gallop <= 50);
  });

  it("gallop is strictly faster than trot", () => {
    assert.ok(STEED_SPEED.gallop > STEED_SPEED.trot);
  });

  it("STEED_TURN is finite, positive and within 0.5–20 rad/s", () => {
    assert.ok(Number.isFinite(STEED_TURN));
    assert.ok(STEED_TURN >= 0.5);
    assert.ok(STEED_TURN <= 20);
  });

  it("STEED_CALL is finite, positive and under 10 s", () => {
    assert.ok(Number.isFinite(STEED_CALL));
    assert.ok(STEED_CALL > 0);
    assert.ok(STEED_CALL <= 10);
  });

  it("STEED_HEIGHT is finite, positive and plausible (1–4 m)", () => {
    assert.ok(Number.isFinite(STEED_HEIGHT));
    assert.ok(STEED_HEIGHT >= 1);
    assert.ok(STEED_HEIGHT <= 4);
  });

  it("SADDLE_Y is finite and positive", () => {
    assert.ok(Number.isFinite(SADDLE_Y));
    assert.ok(SADDLE_Y > 0);
  });

  it("RIDER_HIP is finite and positive", () => {
    assert.ok(Number.isFinite(RIDER_HIP));
    assert.ok(RIDER_HIP > 0);
  });

  it("GALLOP_STAM is finite, positive and within 0.1–100", () => {
    assert.ok(Number.isFinite(GALLOP_STAM));
    assert.ok(GALLOP_STAM > 0);
    assert.ok(GALLOP_STAM <= 100);
  });
});

// ---------------------------------------------------------------------------
// Saddle / rider geometry consistency
// ---------------------------------------------------------------------------

describe("steed geometry consistency", () => {
  it("SADDLE_Y is below STEED_HEIGHT", () => {
    assert.ok(SADDLE_Y < STEED_HEIGHT);
  });

  it("RIDER_HIP is below SADDLE_Y", () => {
    assert.ok(RIDER_HIP < SADDLE_Y);
  });

  it("rider seat (SADDLE_Y + RIDER_HIP) does not exceed STEED_HEIGHT + 1 m headroom", () => {
    assert.ok(SADDLE_Y + RIDER_HIP <= STEED_HEIGHT + 1);
  });
});

// ---------------------------------------------------------------------------
// mountRefusal – precedence when multiple refusal reasons overlap
// ---------------------------------------------------------------------------

describe("mountRefusal precedence", () => {
  it("level too low takes priority over online", () => {
    const msg = mountRefusal(baseCtx({ level: 1, online: true }));
    assert.notEqual(msg, null);
    assert.ok(msg!.toLowerCase().includes("level"));
  });

  it("level too low takes priority over indoor zone", () => {
    const msg = mountRefusal(baseCtx({ level: 1, zone: "castle" }));
    assert.notEqual(msg, null);
    assert.ok(msg!.toLowerCase().includes("level"));
  });

  it("online takes priority over indoor zone", () => {
    const msg = mountRefusal(baseCtx({ online: true, zone: "castle" }));
    assert.notEqual(msg, null);
    assert.ok(msg!.toLowerCase().includes("shared") || msg!.toLowerCase().includes("single") || msg!.toLowerCase().includes("online"));
  });

  it("dead takes priority over inCombat", () => {
    // dead returns "" (silent refusal), combat returns a message
    const msg = mountRefusal(baseCtx({ dead: true, inCombat: true }));
    assert.equal(msg, "");
  });

  it("inCombat takes priority over busy", () => {
    const msg = mountRefusal(baseCtx({ inCombat: true, busy: true }));
    assert.notEqual(msg, null);
    assert.ok(msg!.toLowerCase().includes("fight"));
  });
});

// ---------------------------------------------------------------------------
// mountRefusal – distinct, non-empty messages for spoken refusals
// ---------------------------------------------------------------------------

describe("mountRefusal spoken messages are distinct and non-empty", () => {
  const spokenCases: Array<[string, Partial<MountCtx>]> = [
    ["low level", { level: 1 }],
    ["online", { online: true }],
    ["indoor zone", { zone: "castle" }],
    ["in combat", { inCombat: true }],
  ];

  const messages = new Map<string, string>();

  for (const [label, overrides] of spokenCases) {
    it(`"${label}" refusal is a non-empty string`, () => {
      const msg = mountRefusal(baseCtx(overrides));
      assert.notEqual(msg, null);
      assert.ok(typeof msg === "string");
      assert.ok(msg!.length > 0, `expected non-empty message for ${label}`);
      messages.set(label, msg!);
    });
  }

  it("all spoken refusal messages are distinct", () => {
    const vals = [...messages.values()];
    assert.equal(new Set(vals).size, vals.length, "duplicate refusal messages found");
  });
});

// ---------------------------------------------------------------------------
// mountRefusal – unknown zone id
// ---------------------------------------------------------------------------

describe("mountRefusal with unknown zone", () => {
  it("refuses for a completely unknown zone id", () => {
    const msg = mountRefusal(baseCtx({ zone: "__nonexistent_zone__" as MountCtx["zone"] }));
    assert.notEqual(msg, null, "unknown zone should be refused (treated as indoor / missing)");
  });
});

// ---------------------------------------------------------------------------
// rideSpeed – monotonicity in stick magnitude for trot
// ---------------------------------------------------------------------------

describe("rideSpeed monotonicity and bounds", () => {
  it("trot speed is monotonically non-decreasing with stick magnitude", () => {
    const steps = 50;
    let prev = 0;
    for (let i = 0; i <= steps; i++) {
      const mag = i / steps;
      const speed = rideSpeed(mag, false);
      assert.ok(speed >= prev, `trot speed decreased at mag=${mag}: ${speed} < ${prev}`);
      prev = speed;
    }
  });

  it("trot speed never exceeds gallop speed", () => {
    for (let i = 0; i <= 100; i++) {
      const mag = i / 100;
      const trot = rideSpeed(mag, false);
      assert.ok(trot <= STEED_SPEED.gallop, `trot ${trot} exceeded gallop ${STEED_SPEED.gallop} at mag=${mag}`);
    }
  });

  it("gallop speed is constant above the dead zone", () => {
    const gallopSpeeds: number[] = [];
    for (let i = 10; i <= 100; i++) {
      const mag = i / 100;
      gallopSpeeds.push(rideSpeed(mag, true));
    }
    const unique = new Set(gallopSpeeds);
    assert.equal(unique.size, 1, `expected one gallop speed above dead zone, got ${unique.size}: ${[...unique]}`);
  });

  it("gallop speed equals STEED_SPEED.gallop", () => {
    assert.equal(rideSpeed(1, true), STEED_SPEED.gallop);
  });

  it("rideSpeed returns 0 inside the dead zone for both gaits", () => {
    assert.equal(rideSpeed(0, false), 0);
    assert.equal(rideSpeed(0, true), 0);
    assert.equal(rideSpeed(0.05, false), 0);
    assert.equal(rideSpeed(0.05, true), 0);
  });

  it("rideSpeed returns positive just above the dead zone", () => {
    assert.ok(rideSpeed(0.1, false) > 0);
    assert.ok(rideSpeed(0.1, true) > 0);
  });
});

// ---------------------------------------------------------------------------
// galloping – threshold boundary behaviour
// ---------------------------------------------------------------------------

describe("galloping threshold boundaries", () => {
  it("just below 0.92 is not galloping (without shift)", () => {
    assert.equal(galloping(0.919, false), false);
  });

  it("exactly at 0.92 is not galloping (threshold is >0.92)", () => {
    assert.equal(galloping(0.92, false), false);
  });

  it("just above 0.92 is galloping", () => {
    assert.equal(galloping(0.921, false), true);
  });

  it("full stick (1.0) is galloping", () => {
    assert.equal(galloping(1.0, false), true);
  });

  it("zero stick is not galloping", () => {
    assert.equal(galloping(0, false), false);
  });

  it("shift overrides to galloping at any magnitude", () => {
    assert.equal(galloping(0, true), true);
    assert.equal(galloping(0.5, true), true);
    assert.equal(galloping(0.919, true), true);
    assert.equal(galloping(1.0, true), true);
  });
});
