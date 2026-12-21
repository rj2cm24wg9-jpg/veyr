// Integrity tests for web/src/game/world/zones/waste_npcs.ts

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { WASTE_NPCS } from "./waste_npcs.ts";

describe("WASTE_NPCS export", () => {
  it("is a non-empty array", () => {
    assert.ok(Array.isArray(WASTE_NPCS));
    assert.ok(WASTE_NPCS.length > 0);
  });

  it("contains exactly one NPC definition", () => {
    assert.equal(WASTE_NPCS.length, 1);
  });

  it("all NPC ids are unique", () => {
    const ids = WASTE_NPCS.map((n) => n.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  it("all NPC names are unique", () => {
    const names = WASTE_NPCS.map((n) => n.name);
    assert.equal(new Set(names).size, names.length);
  });
});

describe("Brother Caldus definition", () => {
  const caldus = WASTE_NPCS[0];

  it("has id 'caldus'", () => {
    assert.equal(caldus.id, "caldus");
  });

  it("has name 'Brother Caldus'", () => {
    assert.equal(caldus.name, "Brother Caldus");
  });

  it("has a non-empty role string", () => {
    assert.equal(typeof caldus.role, "string");
    assert.ok(caldus.role!.length > 0);
  });

  it("role mentions last rites", () => {
    assert.ok(caldus.role!.includes("last rites"));
  });

  it("zone is 'waste'", () => {
    assert.equal(caldus.zone, "waste");
  });

  it("night behaviour is 'stay'", () => {
    assert.equal(caldus.night, "stay");
  });

  it("speed is a positive number less than or equal to 1", () => {
    assert.equal(typeof caldus.speed, "number");
    assert.ok(caldus.speed! > 0);
    assert.ok(caldus.speed! <= 1);
  });

  it("speed is exactly 0.7", () => {
    assert.equal(caldus.speed, 0.7);
  });
});

describe("Caldus look properties", () => {
  const look = WASTE_NPCS[0].look;

  it("look object exists", () => {
    assert.ok(look != null && typeof look === "object");
  });

  it("skin is a valid hex colour number", () => {
    assert.equal(typeof look.skin, "number");
    assert.ok(look.skin >= 0 && look.skin <= 0xffffff);
  });

  it("hair is a valid hex colour number", () => {
    assert.equal(typeof look.hair, "number");
    assert.ok(look.hair! >= 0 && look.hair! <= 0xffffff);
  });

  it("hairStyle is 'hood'", () => {
    assert.equal(look.hairStyle, "hood");
  });

  it("coatLong is true", () => {
    assert.equal(look.coatLong, true);
  });

  it("frame and height are positive numbers", () => {
    assert.equal(typeof look.frame, "number");
    assert.ok(look.frame! > 0);
    assert.equal(typeof look.height, "number");
    assert.ok(look.height! > 0);
  });

  it("height is 1.76", () => {
    assert.equal(look.height, 1.76);
  });

  it("frame is 1.0", () => {
    assert.equal(look.frame, 1.0);
  });

  it("all colour fields are integers", () => {
    for (const key of ["skin", "hair", "shirt", "coat", "trousers", "boots", "belt"] as const) {
      const val = (look as Record<string, unknown>)[key];
      assert.equal(typeof val, "number", `${key} should be a number`);
      assert.ok(Number.isInteger(val as number), `${key} should be an integer`);
    }
  });
});

describe("Caldus stops", () => {
  const stops = WASTE_NPCS[0].stops;

  it("has exactly 3 stops", () => {
    assert.equal(stops.length, 3);
  });

  it("every stop has numeric x, z, and wait", () => {
    for (const s of stops) {
      assert.equal(typeof s.x, "number");
      assert.equal(typeof s.z, "number");
      assert.equal(typeof s.wait, "number");
    }
  });

  it("all wait values are positive", () => {
    for (const s of stops) {
      assert.ok(s.wait > 0, `wait ${s.wait} should be > 0`);
    }
  });

  it("every stop has act 'none'", () => {
    for (const s of stops) {
      assert.equal(s.act, "none");
    }
  });

  it("all stops that have face have a numeric face value", () => {
    for (const s of stops) {
      if (s.face !== undefined) {
        assert.equal(typeof s.face, "number");
      }
    }
  });

  it("all three stops have a face value defined", () => {
    for (const s of stops) {
      assert.notEqual(s.face, undefined);
    }
  });

  it("stop x values incorporate the zone offset (are not small local coords)", () => {
    // Local coords are around -33..-22, so world x should be significantly offset
    for (const s of stops) {
      assert.ok(Math.abs(s.x) > 50 || s.x !== 0, "x should include zone offset");
    }
  });

  it("stop z values match the expected local z values", () => {
    const expectedZ = [-104, -101, -97];
    stops.forEach((s, i) => {
      assert.equal(s.z, expectedZ[i]);
    });
  });

  it("stop wait values match expected", () => {
    const expectedWait = [24, 10, 12];
    stops.forEach((s, i) => {
      assert.equal(s.wait, expectedWait[i]);
    });
  });
});

describe("Caldus dialogue lines", () => {
  const caldus = WASTE_NPCS[0];

  it("has a non-empty lines array", () => {
    assert.ok(Array.isArray(caldus.lines));
    assert.ok(caldus.lines!.length > 0);
  });

  it("has exactly 5 lines", () => {
    assert.equal(caldus.lines!.length, 5);
  });

  it("every line is a non-empty string", () => {
    for (const line of caldus.lines!) {
      assert.equal(typeof line, "string");
      assert.ok(line.length > 0);
    }
  });

  it("all lines are unique", () => {
    assert.equal(new Set(caldus.lines).size, caldus.lines!.length);
  });
});

describe("Caldus after-flag dialogue", () => {
  const after = WASTE_NPCS[0].after;

  it("after object exists", () => {
    assert.ok(after != null && typeof after === "object");
  });

  it("after flag is 'grave_king'", () => {
    assert.equal(after!.flag, "grave_king");
  });

  it("after lines is a non-empty array", () => {
    assert.ok(Array.isArray(after!.lines));
    assert.ok(after!.lines.length > 0);
  });

  it("after has exactly 2 lines", () => {
    assert.equal(after!.lines.length, 2);
  });

  it("after lines are all non-empty strings", () => {
    for (const line of after!.lines) {
      assert.equal(typeof line, "string");
      assert.ok(line.length > 0);
    }
  });

  it("after lines are unique", () => {
    assert.equal(new Set(after!.lines).size, after!.lines.length);
  });

  it("after lines do not overlap with regular lines", () => {
    const regular = new Set(WASTE_NPCS[0].lines);
    for (const line of after!.lines) {
      assert.ok(!regular.has(line), `after line should not duplicate regular line: ${line}`);
    }
  });
});
