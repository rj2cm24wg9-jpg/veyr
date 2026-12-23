import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  RIPOSTE_WINDOW,
  GUARD_BREAK_STAGGER,
  riposteMul,
  openRiposte,
  riposteOpen,
  riposteFor,
  guardBroken,
} from "./riposte.ts";

// ---------------------------------------------------------------------------
// Exported constants – ranges & ordering
// ---------------------------------------------------------------------------

describe("RIPOSTE_WINDOW", () => {
  it("is exactly 0.8 s", () => {
    assert.equal(RIPOSTE_WINDOW, 0.8);
  });

  it("is a positive finite number", () => {
    assert.equal(typeof RIPOSTE_WINDOW, "number");
    assert.ok(RIPOSTE_WINDOW > 0);
    assert.ok(Number.isFinite(RIPOSTE_WINDOW));
  });
});

describe("GUARD_BREAK_STAGGER", () => {
  it("is exactly 0.9 s", () => {
    assert.equal(GUARD_BREAK_STAGGER, 0.9);
  });

  it("is a positive finite number", () => {
    assert.equal(typeof GUARD_BREAK_STAGGER, "number");
    assert.ok(GUARD_BREAK_STAGGER > 0);
    assert.ok(Number.isFinite(GUARD_BREAK_STAGGER));
  });

  it("stagger lasts longer than the riposte window", () => {
    assert.ok(GUARD_BREAK_STAGGER > RIPOSTE_WINDOW);
  });
});

// ---------------------------------------------------------------------------
// riposteMul
// ---------------------------------------------------------------------------

describe("riposteMul", () => {
  it("returns ×2 for sword family", () => {
    assert.equal(riposteMul("sword"), 2);
  });

  it("returns ×1.6 for non-sword families", () => {
    for (const family of ["axe", "mace", "spear", "dagger", "fist", "staff", ""]) {
      assert.equal(riposteMul(family), 1.6, `expected 1.6 for "${family}"`);
    }
  });

  it("sword multiplier is strictly greater than non-sword multiplier", () => {
    assert.ok(riposteMul("sword") > riposteMul("axe"));
  });

  it("all multipliers are > 1 (always a damage bonus)", () => {
    assert.ok(riposteMul("sword") > 1);
    assert.ok(riposteMul("mace") > 1);
  });

  it("is case-sensitive – 'Sword' is not 'sword'", () => {
    assert.equal(riposteMul("Sword"), 1.6);
    assert.equal(riposteMul("SWORD"), 1.6);
  });
});

// ---------------------------------------------------------------------------
// openRiposte
// ---------------------------------------------------------------------------

describe("openRiposte", () => {
  it("returns now + RIPOSTE_WINDOW", () => {
    assert.equal(openRiposte(0), RIPOSTE_WINDOW);
    assert.equal(openRiposte(10), 10 + RIPOSTE_WINDOW);
  });

  it("is monotonically increasing with now", () => {
    const a = openRiposte(1);
    const b = openRiposte(2);
    const c = openRiposte(100);
    assert.ok(b > a);
    assert.ok(c > b);
  });

  it("works with fractional timestamps", () => {
    const t = 3.1415;
    assert.equal(openRiposte(t), t + RIPOSTE_WINDOW);
  });

  it("works with zero", () => {
    assert.equal(openRiposte(0), RIPOSTE_WINDOW);
  });

  it("works with negative timestamps (hypothetical clock)", () => {
    assert.equal(openRiposte(-5), -5 + RIPOSTE_WINDOW);
  });
});

// ---------------------------------------------------------------------------
// riposteOpen
// ---------------------------------------------------------------------------

describe("riposteOpen", () => {
  it("is open when now < until", () => {
    assert.equal(riposteOpen(10, 9), true);
    assert.equal(riposteOpen(10, 9.999), true);
  });

  it("is closed exactly at the boundary (now === until)", () => {
    assert.equal(riposteOpen(10, 10), false);
  });

  it("is closed after the window (now > until)", () => {
    assert.equal(riposteOpen(10, 10.001), false);
    assert.equal(riposteOpen(10, 100), false);
  });

  it("round-trips with openRiposte: open just before, closed at boundary", () => {
    const parryTime = 5;
    const until = openRiposte(parryTime);
    // Immediately after parry → open
    assert.equal(riposteOpen(until, parryTime), true);
    // Epsilon before deadline → open
    assert.equal(riposteOpen(until, until - 1e-9), true);
    // Exactly at deadline → closed
    assert.equal(riposteOpen(until, until), false);
    // After deadline → closed
    assert.equal(riposteOpen(until, until + 1e-9), false);
  });

  it("handles both arguments equal to zero", () => {
    assert.equal(riposteOpen(0, 0), false);
  });
});

// ---------------------------------------------------------------------------
// riposteFor
// ---------------------------------------------------------------------------

describe("riposteFor", () => {
  const until = openRiposte(0); // 0.8

  describe("light blow inside window", () => {
    it("returns sword multiplier for sword family", () => {
      assert.equal(riposteFor(until, 0, "sword", false), riposteMul("sword"));
    });

    it("returns non-sword multiplier for other families", () => {
      assert.equal(riposteFor(until, 0, "axe", false), riposteMul("axe"));
      assert.equal(riposteFor(until, 0, "mace", false), riposteMul("mace"));
    });
  });

  describe("heavy blow inside window", () => {
    it("always returns 1 – heavy blows never get the riposte", () => {
      assert.equal(riposteFor(until, 0, "sword", true), 1);
      assert.equal(riposteFor(until, 0, "axe", true), 1);
    });
  });

  describe("light blow outside window", () => {
    it("returns 1 when now === until (boundary)", () => {
      assert.equal(riposteFor(until, until, "sword", false), 1);
    });

    it("returns 1 when now > until", () => {
      assert.equal(riposteFor(until, until + 1, "sword", false), 1);
    });
  });

  describe("heavy blow outside window", () => {
    it("returns 1", () => {
      assert.equal(riposteFor(until, until + 1, "sword", true), 1);
    });
  });

  it("multiplier is always >= 1 for any combination", () => {
    for (const heavy of [true, false]) {
      for (const family of ["sword", "axe", "mace", ""]) {
        for (const now of [0, until - 0.01, until, until + 1]) {
          const m = riposteFor(until, now, family, heavy);
          assert.ok(m >= 1, `expected >= 1, got ${m} (heavy=${heavy}, family="${family}", now=${now})`);
        }
      }
    }
  });

  it("light blow just before deadline gets the bonus, just after does not", () => {
    const eps = 1e-12;
    assert.ok(riposteFor(until, until - eps, "sword", false) > 1);
    assert.equal(riposteFor(until, until + eps, "sword", false), 1);
  });
});

// ---------------------------------------------------------------------------
// guardBroken
// ---------------------------------------------------------------------------

describe("guardBroken", () => {
  it("is broken at exactly 0 stamina", () => {
    assert.equal(guardBroken(0), true);
  });

  it("is broken when stamina is negative", () => {
    assert.equal(guardBroken(-1), true);
    assert.equal(guardBroken(-0.001), true);
    assert.equal(guardBroken(-Infinity), true);
  });

  it("is not broken when stamina is positive", () => {
    assert.equal(guardBroken(1), false);
    assert.equal(guardBroken(0.001), false);
    assert.equal(guardBroken(100), false);
  });

  it("boundary: smallest positive float is not broken", () => {
    assert.equal(guardBroken(Number.MIN_VALUE), false);
  });

  it("boundary: -0 is treated as broken (<=0)", () => {
    // In JS, -0 <= 0 is true
    assert.equal(guardBroken(-0), true);
  });
});
