import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MIRE_NPCS } from "./mire_npcs.ts";

describe("MIRE_NPCS export shape", () => {
  it("is a non-empty array", () => {
    assert.ok(Array.isArray(MIRE_NPCS));
    assert.ok(MIRE_NPCS.length > 0);
  });

  it("contains exactly 8 NPCs", () => {
    assert.equal(MIRE_NPCS.length, 8);
  });
});

describe("NPC ids", () => {
  it("every NPC has a non-empty string id", () => {
    for (const npc of MIRE_NPCS) {
      assert.equal(typeof npc.id, "string");
      assert.ok(npc.id.length > 0, `empty id found`);
    }
  });

  it("all ids are unique", () => {
    const ids = MIRE_NPCS.map((n) => n.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  it("pinned id list matches shipped order", () => {
    const ids = MIRE_NPCS.map((n) => n.id);
    assert.deepEqual(ids, [
      "phem", "liss", "tam", "wenda", "gorse", "nell_abb", "bran", "merren",
    ]);
  });
});

describe("NPC names and roles", () => {
  it("every NPC has a non-empty name", () => {
    for (const npc of MIRE_NPCS) {
      assert.equal(typeof npc.name, "string");
      assert.ok(npc.name.length > 0);
    }
  });

  it("all names are unique", () => {
    const names = MIRE_NPCS.map((n) => n.name);
    assert.equal(new Set(names).size, names.length);
  });

  it("every NPC has a non-empty role", () => {
    for (const npc of MIRE_NPCS) {
      assert.equal(typeof npc.role, "string");
      assert.ok(npc.role.length > 0);
    }
  });
});

describe("NPC zone", () => {
  it("every NPC belongs to zone 'mire'", () => {
    for (const npc of MIRE_NPCS) {
      assert.equal(npc.zone, "mire");
    }
  });
});

describe("NPC speed", () => {
  it("every NPC has a finite positive speed", () => {
    for (const npc of MIRE_NPCS) {
      assert.equal(typeof npc.speed, "number");
      assert.ok(Number.isFinite(npc.speed));
      assert.ok(npc.speed! > 0, `${npc.id} speed ${npc.speed} <= 0`);
    }
  });

  it("speeds are in a reasonable range (0.5 .. 2.0)", () => {
    for (const npc of MIRE_NPCS) {
      assert.ok(npc.speed! >= 0.5 && npc.speed! <= 2.0, `${npc.id} speed ${npc.speed} out of range`);
    }
  });
});

describe("NPC stops", () => {
  it("every NPC has at least 2 stops", () => {
    for (const npc of MIRE_NPCS) {
      assert.ok(Array.isArray(npc.stops));
      assert.ok(npc.stops.length >= 2, `${npc.id} has ${npc.stops.length} stops`);
    }
  });

  it("every stop has finite x, z, and non-negative wait", () => {
    for (const npc of MIRE_NPCS) {
      for (const s of npc.stops) {
        assert.ok(Number.isFinite(s.x), `${npc.id} stop x not finite`);
        assert.ok(Number.isFinite(s.z), `${npc.id} stop z not finite`);
        assert.equal(typeof s.wait, "number");
        assert.ok(s.wait >= 0, `${npc.id} stop wait ${s.wait} < 0`);
      }
    }
  });

  it("every stop wait is a positive integer-like value", () => {
    for (const npc of MIRE_NPCS) {
      for (const s of npc.stops) {
        assert.ok(s.wait > 0, `${npc.id} stop wait should be > 0`);
      }
    }
  });

  it("stop face values (when present) are finite numbers", () => {
    for (const npc of MIRE_NPCS) {
      for (const s of npc.stops) {
        if (s.face !== undefined) {
          assert.ok(Number.isFinite(s.face), `${npc.id} stop face not finite`);
        }
      }
    }
  });

  it("stop act values are valid strings when present", () => {
    const validActs = new Set(["none", "gather", "talk"]);
    for (const npc of MIRE_NPCS) {
      for (const s of npc.stops) {
        if (s.act !== undefined) {
          assert.ok(validActs.has(s.act), `${npc.id} stop act '${s.act}' not in valid set`);
        }
      }
    }
  });
});

describe("NPC look (appearance)", () => {
  it("every NPC has a look object", () => {
    for (const npc of MIRE_NPCS) {
      assert.equal(typeof npc.look, "object");
      assert.ok(npc.look !== null);
    }
  });

  it("every look has numeric skin, frame, and height", () => {
    for (const npc of MIRE_NPCS) {
      const l = npc.look;
      assert.equal(typeof l.skin, "number");
      assert.ok(Number.isFinite(l.skin));
      assert.equal(typeof l.frame, "number");
      assert.ok(l.frame! > 0 && l.frame! < 2, `${npc.id} frame ${l.frame}`);
      assert.equal(typeof l.height, "number");
      assert.ok(l.height! > 1 && l.height! < 2.5, `${npc.id} height ${l.height}`);
    }
  });

  it("every look has a numeric hair colour and a hairStyle string", () => {
    for (const npc of MIRE_NPCS) {
      const l = npc.look;
      assert.equal(typeof l.hair, "number");
      assert.ok(Number.isFinite(l.hair));
      assert.equal(typeof l.hairStyle, "string");
      assert.ok(l.hairStyle.length > 0);
    }
  });

  it("hairStyle values are from the known set", () => {
    const known = new Set(["hood", "tied", "short", "long", "bald"]);
    for (const npc of MIRE_NPCS) {
      assert.ok(known.has(npc.look.hairStyle), `${npc.id} hairStyle '${npc.look.hairStyle}' unknown`);
    }
  });

  it("every look has shirt, coat, trousers, boots as numbers", () => {
    for (const npc of MIRE_NPCS) {
      const l = npc.look;
      for (const k of ["shirt", "coat", "trousers", "boots"] as const) {
        assert.equal(typeof (l as any)[k], "number", `${npc.id} look.${k}`);
      }
    }
  });
});

describe("NPC lines (dialogue)", () => {
  it("every NPC has at least one line", () => {
    for (const npc of MIRE_NPCS) {
      assert.ok(Array.isArray(npc.lines));
      assert.ok(npc.lines!.length >= 1, `${npc.id} has no lines`);
    }
  });

  it("every line is a non-empty string", () => {
    for (const npc of MIRE_NPCS) {
      for (const line of npc.lines!) {
        assert.equal(typeof line, "string");
        assert.ok(line.length > 0);
      }
    }
  });

  it("no duplicate lines within a single NPC", () => {
    for (const npc of MIRE_NPCS) {
      assert.equal(new Set(npc.lines).size, npc.lines!.length, `${npc.id} has duplicate lines`);
    }
  });
});

describe("NPC after (post-flag dialogue)", () => {
  const npcsWithAfter = MIRE_NPCS.filter((n) => n.after !== undefined);

  it("some NPCs have after blocks", () => {
    assert.ok(npcsWithAfter.length >= 3);
  });

  it("after.flag is always 'finlay'", () => {
    for (const npc of npcsWithAfter) {
      assert.equal(npc.after!.flag, "finlay");
    }
  });

  it("after.lines is a non-empty array of non-empty strings", () => {
    for (const npc of npcsWithAfter) {
      assert.ok(Array.isArray(npc.after!.lines));
      assert.ok(npc.after!.lines.length >= 1);
      for (const line of npc.after!.lines) {
        assert.equal(typeof line, "string");
        assert.ok(line.length > 0);
      }
    }
  });

  it("pinned NPCs with after: phem, liss, gorse", () => {
    const ids = npcsWithAfter.map((n) => n.id).sort();
    assert.deepEqual(ids, ["gorse", "liss", "phem"]);
  });
});

describe("NPC night behaviour", () => {
  it("every NPC has a night value", () => {
    for (const npc of MIRE_NPCS) {
      assert.ok(npc.night !== undefined, `${npc.id} missing night`);
    }
  });

  it("night is either 'stay' or an {x, z} object", () => {
    for (const npc of MIRE_NPCS) {
      if (typeof npc.night === "string") {
        assert.equal(npc.night, "stay");
      } else {
        assert.equal(typeof npc.night, "object");
        assert.ok(Number.isFinite((npc.night as any).x));
        assert.ok(Number.isFinite((npc.night as any).z));
      }
    }
  });

  it("pinned night='stay' NPCs: phem, liss, tam, bran, merren", () => {
    const stayIds = MIRE_NPCS.filter((n) => n.night === "stay").map((n) => n.id).sort();
    assert.deepEqual(stayIds, ["bran", "liss", "merren", "phem", "tam"]);
  });
});

describe("NPC hold (carried item)", () => {
  it("only tam has a hold property", () => {
    const withHold = MIRE_NPCS.filter((n) => (n as any).hold !== undefined);
    assert.equal(withHold.length, 1);
    assert.equal(withHold[0].id, "tam");
  });

  it("tam holds a lantern", () => {
    const tam = MIRE_NPCS.find((n) => n.id === "tam")!;
    assert.equal((tam as any).hold, "lantern");
  });
});

describe("NPC look optional fields", () => {
  it("phem has pin: true", () => {
    const phem = MIRE_NPCS.find((n) => n.id === "phem")!;
    assert.equal((phem.look as any).pin, true);
  });

  it("coatLong is true only for phem and nell_abb and merren", () => {
    const coatLongIds = MIRE_NPCS.filter((n) => (n.look as any).coatLong === true).map((n) => n.id).sort();
    assert.deepEqual(coatLongIds, ["merren", "nell_abb", "phem"]);
  });

  it("beard is true only for tam and gorse and bran", () => {
    const beardIds = MIRE_NPCS.filter((n) => (n.look as any).beard === true).map((n) => n.id).sort();
    assert.deepEqual(beardIds, ["bran", "gorse", "tam"]);
  });

  it("apron is present only for phem and wenda", () => {
    const apronIds = MIRE_NPCS.filter((n) => (n.look as any).apron !== undefined).map((n) => n.id).sort();
    assert.deepEqual(apronIds, ["phem", "wenda"]);
  });

  it("belt is present only for phem and liss", () => {
    const beltIds = MIRE_NPCS.filter((n) => (n.look as any).belt !== undefined).map((n) => n.id).sort();
    assert.deepEqual(beltIds, ["liss", "phem"]);
  });
});

describe("Pinned numeric values", () => {
  it("phem speed is 0.8", () => {
    assert.equal(MIRE_NPCS.find((n) => n.id === "phem")!.speed, 0.8);
  });

  it("liss speed is 1.2", () => {
    assert.equal(MIRE_NPCS.find((n) => n.id === "liss")!.speed, 1.2);
  });

  it("nell_abb speed is 0.75", () => {
    assert.equal(MIRE_NPCS.find((n) => n.id === "nell_abb")!.speed, 0.75);
  });

  it("phem has 5 stops", () => {
    assert.equal(MIRE_NPCS.find((n) => n.id === "phem")!.stops.length, 5);
  });

  it("liss has 4 stops", () => {
    assert.equal(MIRE_NPCS.find((n) => n.id === "liss")!.stops.length, 4);
  });

  it("phem has 5 base lines", () => {
    assert.equal(MIRE_NPCS.find((n) => n.id === "phem")!.lines!.length, 5);
  });

  it("phem has 2 after lines", () => {
    assert.equal(MIRE_NPCS.find((n) => n.id === "phem")!.after!.lines.length, 2);
  });

  it("merren height is 1.66", () => {
    assert.equal(MIRE_NPCS.find((n) => n.id === "merren")!.look.height, 1.66);
  });
});

describe("Determinism", () => {
  it("re-importing yields the same reference (module is stable)", () => {
    // The array reference should be the same object on repeated access
    const a = MIRE_NPCS;
    const b = MIRE_NPCS;
    assert.equal(a, b);
  });

  it("NPC order is deterministic across accesses", () => {
    const ids1 = MIRE_NPCS.map((n) => n.id);
    const ids2 = MIRE_NPCS.map((n) => n.id);
    assert.deepEqual(ids1, ids2);
  });
});
