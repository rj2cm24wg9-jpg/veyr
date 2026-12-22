import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  SKINS,
  HAIRS,
  COATS,
  HAIR_STYLES,
  BODY_NAMES,
  lookToHuman,
} from "./look.ts";
import type { Look } from "./look.ts";
import type { ArmourLook } from "./engine/rig.ts";

// ---------------------------------------------------------------------------
// Constant arrays – lengths & contents
// ---------------------------------------------------------------------------

describe("SKINS", () => {
  it("has exactly 5 entries", () => {
    assert.equal(SKINS.length, 5);
  });

  it("contains the expected hex values in order", () => {
    assert.deepStrictEqual(SKINS, [0xf0d8c0, 0xe2c0a0, 0xc8a080, 0xa07858, 0x6e4a32]);
  });

  it("every entry is a positive integer (valid colour)", () => {
    for (const c of SKINS) {
      assert.equal(typeof c, "number");
      assert.ok(Number.isInteger(c) && c >= 0);
    }
  });
});

describe("HAIRS", () => {
  it("has exactly 6 entries", () => {
    assert.equal(HAIRS.length, 6);
  });

  it("contains the expected hex values in order", () => {
    assert.deepStrictEqual(HAIRS, [0x2a2118, 0x5a3a22, 0x8a5a2a, 0xb89a6a, 0x9a3a22, 0xd8d0c4]);
  });
});

describe("COATS", () => {
  it("has exactly 6 entries", () => {
    assert.equal(COATS.length, 6);
  });

  it("contains the expected hex values in order", () => {
    assert.deepStrictEqual(COATS, [0x7a6248, 0x5e6b45, 0x6a3b2a, 0x3c4458, 0x8a7a5a, 0x2e2a26]);
  });
});

describe("HAIR_STYLES", () => {
  it("has exactly 4 entries", () => {
    assert.equal(HAIR_STYLES.length, 4);
  });

  it("contains the expected strings in order", () => {
    assert.deepStrictEqual([...HAIR_STYLES], ["tied", "short", "long", "bald"]);
  });
});

describe("BODY_NAMES", () => {
  it("has exactly 3 entries", () => {
    assert.equal(BODY_NAMES.length, 3);
  });

  it("contains the expected strings in order", () => {
    assert.deepStrictEqual(BODY_NAMES, ["Slight", "Average", "Broad"]);
  });
});

// ---------------------------------------------------------------------------
// lookToHuman – basic field mapping
// ---------------------------------------------------------------------------

const baseLook: Look = { body: 0, skin: 0, hair: 0, hairColor: 0, coat: 0, beard: 0 };

describe("lookToHuman – basic mapping", () => {
  it("returns an object (not null/undefined)", () => {
    const h = lookToHuman(baseLook);
    assert.ok(h && typeof h === "object");
  });

  it("maps skin index 0 to SKINS[0]", () => {
    assert.equal(lookToHuman({ ...baseLook, skin: 0 }).skin, SKINS[0]);
  });

  it("maps skin index 4 (last) to SKINS[4]", () => {
    assert.equal(lookToHuman({ ...baseLook, skin: 4 }).skin, SKINS[4]);
  });

  it("maps hairColor index 0 to HAIRS[0]", () => {
    assert.equal(lookToHuman({ ...baseLook, hairColor: 0 }).hair, HAIRS[0]);
  });

  it("maps hairColor index 5 (last) to HAIRS[5]", () => {
    assert.equal(lookToHuman({ ...baseLook, hairColor: 5 }).hair, HAIRS[5]);
  });

  it("maps coat index 0 to COATS[0]", () => {
    assert.equal(lookToHuman({ ...baseLook, coat: 0 }).coat, COATS[0]);
  });

  it("maps coat index 5 (last) to COATS[5]", () => {
    assert.equal(lookToHuman({ ...baseLook, coat: 5 }).coat, COATS[5]);
  });

  it("maps hair index to HAIR_STYLES entry", () => {
    assert.equal(lookToHuman({ ...baseLook, hair: 0 }).hairStyle, "tied");
    assert.equal(lookToHuman({ ...baseLook, hair: 1 }).hairStyle, "short");
    assert.equal(lookToHuman({ ...baseLook, hair: 2 }).hairStyle, "long");
    assert.equal(lookToHuman({ ...baseLook, hair: 3 }).hairStyle, "bald");
  });
});

// ---------------------------------------------------------------------------
// lookToHuman – body axis (frame & height)
// ---------------------------------------------------------------------------

describe("lookToHuman – body axis", () => {
  it("body 0 (Slight) → frame 0.9, height 1.74", () => {
    const h = lookToHuman({ ...baseLook, body: 0 });
    assert.equal(h.frame, 0.9);
    assert.equal(h.height, 1.74);
  });

  it("body 1 (Average) → frame 1, height 1.8", () => {
    const h = lookToHuman({ ...baseLook, body: 1 });
    assert.equal(h.frame, 1);
    assert.equal(h.height, 1.8);
  });

  it("body 2 (Broad) → frame 1.12, height 1.84", () => {
    const h = lookToHuman({ ...baseLook, body: 2 });
    assert.equal(h.frame, 1.12);
    assert.equal(h.height, 1.84);
  });
});

// ---------------------------------------------------------------------------
// lookToHuman – beard
// ---------------------------------------------------------------------------

describe("lookToHuman – beard", () => {
  it("beard 0 → false", () => {
    assert.equal(lookToHuman({ ...baseLook, beard: 0 }).beard, false);
  });

  it("beard 1 → true", () => {
    assert.equal(lookToHuman({ ...baseLook, beard: 1 }).beard, true);
  });

  it("missing beard key (pre-beard save) → false", () => {
    const noBeard = { body: 0, skin: 0, hair: 0, hairColor: 0, coat: 0 } as Look;
    assert.equal(lookToHuman(noBeard).beard, false);
  });
});

// ---------------------------------------------------------------------------
// lookToHuman – constant / hard-coded fields
// ---------------------------------------------------------------------------

describe("lookToHuman – constant fields", () => {
  it("shirt is always 0xcdbba6", () => {
    assert.equal(lookToHuman(baseLook).shirt, 0xcdbba6);
  });

  it("trousers is always 0x3a342c", () => {
    assert.equal(lookToHuman(baseLook).trousers, 0x3a342c);
  });

  it("boots is always 0x2a2420", () => {
    assert.equal(lookToHuman(baseLook).boots, 0x2a2420);
  });

  it("belt is always 0x3c2a1c", () => {
    assert.equal(lookToHuman(baseLook).belt, 0x3c2a1c);
  });

  it("pin is always true", () => {
    assert.equal(lookToHuman(baseLook).pin, true);
  });

  it("kit is always true", () => {
    assert.equal(lookToHuman(baseLook).kit, true);
  });
});

// ---------------------------------------------------------------------------
// lookToHuman – out-of-range index fallbacks
// ---------------------------------------------------------------------------

describe("lookToHuman – out-of-range fallbacks", () => {
  it("skin out of range falls back to SKINS[1]", () => {
    const h = lookToHuman({ ...baseLook, skin: 99 });
    assert.equal(h.skin, SKINS[1]);
  });

  it("negative skin falls back to SKINS[1]", () => {
    const h = lookToHuman({ ...baseLook, skin: -1 as any });
    assert.equal(h.skin, SKINS[1]);
  });

  it("hairColor out of range falls back to HAIRS[1]", () => {
    const h = lookToHuman({ ...baseLook, hairColor: 99 });
    assert.equal(h.hair, HAIRS[1]);
  });

  it("coat out of range falls back to COATS[0]", () => {
    const h = lookToHuman({ ...baseLook, coat: 99 });
    assert.equal(h.coat, COATS[0]);
  });

  it("hair (style) out of range falls back to 'tied'", () => {
    const h = lookToHuman({ ...baseLook, hair: 99 as any });
    assert.equal(h.hairStyle, "tied");
  });
});

// ---------------------------------------------------------------------------
// lookToHuman – armour parameter
// ---------------------------------------------------------------------------

describe("lookToHuman – armour parameter", () => {
  it("armour is undefined when not provided", () => {
    assert.equal(lookToHuman(baseLook).armour, undefined);
  });

  it("armour is passed through when provided", () => {
    const armour = { head: 1, chest: 2 } as unknown as ArmourLook;
    const h = lookToHuman(baseLook, armour);
    assert.equal(h.armour, armour);
  });

  it("explicit undefined armour yields undefined", () => {
    const h = lookToHuman(baseLook, undefined);
    assert.equal(h.armour, undefined);
  });
});

// ---------------------------------------------------------------------------
// lookToHuman – determinism
// ---------------------------------------------------------------------------

describe("lookToHuman – determinism", () => {
  it("returns deeply equal results for the same input across calls", () => {
    const look: Look = { body: 2, skin: 3, hair: 1, hairColor: 4, coat: 2, beard: 1 };
    const a = lookToHuman(look);
    const b = lookToHuman(look);
    assert.deepStrictEqual(a, b);
  });

  it("returns a new object each call (no shared reference)", () => {
    const a = lookToHuman(baseLook);
    const b = lookToHuman(baseLook);
    assert.notEqual(a, b);
  });
});

// ---------------------------------------------------------------------------
// lookToHuman – full combination spot-check
// ---------------------------------------------------------------------------

describe("lookToHuman – full combination spot-check", () => {
  it("maps a fully specified look correctly", () => {
    const look: Look = { body: 2, skin: 4, hair: 3, hairColor: 5, coat: 5, beard: 1 };
    const h = lookToHuman(look);
    assert.equal(h.skin, SKINS[4]);
    assert.equal(h.hair, HAIRS[5]);
    assert.equal(h.hairStyle, "bald");
    assert.equal(h.coat, COATS[5]);
    assert.equal(h.frame, 1.12);
    assert.equal(h.height, 1.84);
    assert.equal(h.beard, true);
    assert.equal(h.shirt, 0xcdbba6);
    assert.equal(h.trousers, 0x3a342c);
    assert.equal(h.boots, 0x2a2420);
    assert.equal(h.belt, 0x3c2a1c);
    assert.equal(h.pin, true);
    assert.equal(h.kit, true);
    assert.equal(h.armour, undefined);
  });
});
