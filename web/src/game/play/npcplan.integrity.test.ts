import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  shade,
  gobFor,
  planNpc,
  silhouette,
  type NpcPlan,
  type PlanInput,
  type BodyKey,
  type ClassicBody,
  type GobKey,
  type PropKind,
  type Extra,
} from "./npcplan.ts";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

type HumanLook = PlanInput["look"];
/** Partial look overrides; armour pieces are booleans here (truthiness is all npcplan reads), not ArmourStyle values. */
type LookOverrides = Omit<Partial<HumanLook>, "armour"> & {
  armour?: { head?: boolean; chest?: boolean };
};

/** Minimal HumanLook that satisfies the source's field accesses */
function baseLook(overrides: LookOverrides = {}): HumanLook {
  return {
    hairStyle: "short" as const,
    hair: 0x553311,
    shirt: 0x8888aa,
    coat: 0x445566,
    ...overrides,
  } as unknown as HumanLook;
}

function baseDef(overrides: Partial<Omit<PlanInput, "look">> & { look?: LookOverrides } = {}): PlanInput {
  const { look, ...rest } = overrides;
  return {
    id: "TestNpc",
    role: "villager",
    look: baseLook(look),
    ...rest,
  };
}

const ALL_BODIES: BodyKey[] = ["knight", "rogue", "hooded", "barbarian", "mage", "druid", "ranger", "engineer"];
const CLASSIC_BODIES: ClassicBody[] = ["knight", "rogue", "hooded", "barbarian", "mage"];
const GOB_KEYS: GobKey[] = ["footman", "captain", "vendor", "militia", "shepherd"];

// ---------------------------------------------------------------------------
// shade()
// ---------------------------------------------------------------------------

describe("shade", () => {
  it("returns identity when k=1", () => {
    const c = 0x8040c0;
    assert.equal(shade(c, 1), c);
  });

  it("returns black when k=0", () => {
    assert.equal(shade(0xffffff, 0), 0x000000);
    assert.equal(shade(0x123456, 0), 0x000000);
  });

  it("doubles channel values with k=2, clamped to 255", () => {
    // 0x406080 → R=64→128, G=96→192, B=128→255(clamped from 256)
    const result = shade(0x406080, 2);
    assert.equal((result >> 16) & 255, 128);
    assert.equal((result >> 8) & 255, 192);
    assert.equal(result & 255, 255); // clamped
  });

  it("halves channel values with k=0.5", () => {
    // 0x804020 → R=128→64, G=64→32, B=32→16
    const result = shade(0x804020, 0.5);
    assert.equal((result >> 16) & 255, 64);
    assert.equal((result >> 8) & 255, 32);
    assert.equal(result & 255, 16);
  });

  it("clamps channels to [0,255] and never goes negative", () => {
    const result = shade(0xffffff, 3);
    assert.equal(result, 0xffffff);
    const result2 = shade(0xffffff, -1);
    assert.equal(result2, 0x000000);
  });

  it("result is always a non-negative 24-bit integer", () => {
    for (const k of [0, 0.3, 0.5, 1, 1.5, 2, 5]) {
      const r = shade(0xabcdef, k);
      assert.ok(r >= 0 && r <= 0xffffff);
      assert.equal(r, Math.floor(r));
    }
  });
});

// ---------------------------------------------------------------------------
// gobFor()
// ---------------------------------------------------------------------------

describe("gobFor", () => {
  it("returns a valid GobKey for every call", () => {
    const roles = ["guard", "captain", "trader", "farmer", "shepherd", "villager", "smith", "hunter", ""];
    for (const role of roles) {
      const g = gobFor(baseDef({ role }));
      assert.ok(GOB_KEYS.includes(g), `gobFor returned '${g}' for role '${role}'`);
    }
  });

  it("captain/sergeant/reeve/marshal → captain", () => {
    for (const kw of ["captain", "sergeant", "reeve", "marshal"]) {
      assert.equal(gobFor(baseDef({ role: kw })), "captain");
    }
  });

  it("armour with head piece → captain", () => {
    assert.equal(
      gobFor(baseDef({ look: { armour: { head: true, chest: true } } })),
      "captain"
    );
  });

  it("armour without head → footman", () => {
    assert.equal(
      gobFor(baseDef({ look: { armour: { head: false, chest: true } } })),
      "footman"
    );
  });

  it("guard/watch/soldier → footman", () => {
    for (const kw of ["guard", "watchman", "soldier"]) {
      assert.equal(gobFor(baseDef({ role: kw })), "footman");
    }
  });

  it("trader/merchant/innkeep/baker → vendor", () => {
    for (const kw of ["trader", "merchant", "innkeeper", "baker"]) {
      assert.equal(gobFor(baseDef({ role: kw })), "vendor");
    }
  });

  it("shepherd/beekeeper/elder → shepherd", () => {
    for (const kw of ["shepherd", "beekeeper", "elder"]) {
      assert.equal(gobFor(baseDef({ role: kw })), "shepherd");
    }
  });

  it("grey-haired NPC (high lum, low sat) → shepherd", () => {
    // hair = 0xc8c8c8 → lum ≈ 200, sat = 0
    assert.equal(
      gobFor(baseDef({ role: "villager", look: { hair: 0xc8c8c8 } })),
      "shepherd"
    );
  });

  it("farmer/hunter/smith/fisher → militia", () => {
    for (const kw of ["farmer", "hunter", "smith", "fisher"]) {
      assert.equal(gobFor(baseDef({ role: kw })), "militia");
    }
  });

  it("kit flag → militia", () => {
    assert.equal(gobFor(baseDef({ role: "villager", look: { kit: true } })), "militia");
  });

  it("fallback cycles deterministically among 4 values based on id hash", () => {
    const allowed: GobKey[] = ["militia", "vendor", "shepherd", "militia"];
    const seen = new Set<GobKey>();
    // try many ids to cover all 4 slots
    for (let i = 0; i < 100; i++) {
      const g = gobFor(baseDef({ id: `person_${i}`, role: "villager" }));
      assert.ok(allowed.includes(g), `unexpected fallback: ${g}`);
      seen.add(g);
    }
    // should hit at least militia, vendor, shepherd
    assert.ok(seen.has("militia"));
    assert.ok(seen.has("vendor"));
    assert.ok(seen.has("shepherd"));
  });

  it("is deterministic: same input → same output", () => {
    const def = baseDef({ id: "stable_id", role: "villager" });
    const a = gobFor(def);
    const b = gobFor(def);
    assert.equal(a, b);
  });
});

// ---------------------------------------------------------------------------
// planNpc() – structural invariants
// ---------------------------------------------------------------------------

describe("planNpc structural invariants", () => {
  it("returns all required keys", () => {
    const plan = planNpc(baseDef());
    const keys: (keyof NpcPlan)[] = [
      "gob", "body", "lowBody", "head", "colourway",
      "stock", "height", "width", "depth", "headScale",
      "child", "props",
    ];
    for (const k of keys) {
      assert.ok(k in plan, `missing key: ${k}`);
    }
  });

  it("body is always a valid BodyKey", () => {
    const roles = ["guard", "trader", "farmer", "hunter", "villager", "smith", "carter", "infirmarian"];
    for (const role of roles) {
      const p = planNpc(baseDef({ role }));
      assert.ok(ALL_BODIES.includes(p.body), `body '${p.body}' for role '${role}'`);
    }
  });

  it("lowBody is always a ClassicBody", () => {
    for (const role of ["guard", "trader", "farmer", "hunter", "villager", "smith"]) {
      const p = planNpc(baseDef({ role }));
      assert.ok(CLASSIC_BODIES.includes(p.lowBody), `lowBody '${p.lowBody}'`);
    }
  });

  it("head is null or a ClassicBody", () => {
    for (let i = 0; i < 50; i++) {
      const p = planNpc(baseDef({ id: `npc_${i}` }));
      assert.ok(p.head === null || CLASSIC_BODIES.includes(p.head), `head '${p.head}'`);
    }
  });

  it("colourway is 0–3", () => {
    for (let i = 0; i < 50; i++) {
      const p = planNpc(baseDef({ id: `cw_${i}` }));
      assert.ok(p.colourway >= 0 && p.colourway <= 3, `colourway ${p.colourway}`);
    }
  });

  it("gob is always a valid GobKey", () => {
    for (let i = 0; i < 30; i++) {
      const p = planNpc(baseDef({ id: `g_${i}`, role: "villager" }));
      assert.ok(GOB_KEYS.includes(p.gob));
    }
  });

  it("stock.extras contains only valid Extra values", () => {
    const validExtras: Extra[] = ["Backpack", "Goggles", "Quiver"];
    const roles = ["trader", "smith", "hunter", "villager", "herbalist", "infirmarian"];
    for (const role of roles) {
      const p = planNpc(baseDef({ role }));
      for (const e of p.stock.extras) {
        assert.ok(validExtras.includes(e), `invalid extra '${e}'`);
      }
    }
  });

  it("props contain only valid PropKind values", () => {
    const validKinds: PropKind[] = [
      "beard", "strawHat", "coif", "apron", "tabard", "satchel",
      "pack", "pouches", "basket", "staff", "lantern", "mantle",
    ];
    const roles = ["guard", "trader", "farmer", "lamplighter", "smith", "villager", "laundress", "old man"];
    for (const role of roles) {
      const p = planNpc(baseDef({ role, id: role }));
      for (const pr of p.props) {
        assert.ok(validKinds.includes(pr.kind), `invalid prop kind '${pr.kind}'`);
        assert.equal(typeof pr.color, "number");
        assert.ok(pr.color >= 0 && pr.color <= 0xffffff);
      }
    }
  });

  it("is fully deterministic: identical input → identical plan", () => {
    const def = baseDef({ id: "det_test", role: "farmer" });
    const a = planNpc(def);
    const b = planNpc(def);
    assert.deepStrictEqual(a, b);
  });
});

// ---------------------------------------------------------------------------
// planNpc() – dimension ranges
// ---------------------------------------------------------------------------

describe("planNpc dimensions", () => {
  it("height equals the look's height (or default 1.75)", () => {
    assert.equal(planNpc(baseDef()).height, 1.75);
    assert.equal(planNpc(baseDef({ look: { height: 1.9 } })).height, 1.9);
    assert.equal(planNpc(baseDef({ look: { height: 1.3 } })).height, 1.3);
  });

  it("width is clamped to [0.8, 1.22] for adults", () => {
    const wide = planNpc(baseDef({ look: { frame: 2.0 } }));
    assert.ok(wide.width <= 1.22);
    const narrow = planNpc(baseDef({ look: { frame: 0.3 } }));
    assert.ok(narrow.width >= 0.8);
  });

  it("child width is scaled down by 0.96", () => {
    const childPlan = planNpc(baseDef({ look: { height: 1.3, frame: 1.0 } }));
    assert.ok(childPlan.child);
    assert.ok(Math.abs(childPlan.width - 1.0 * 0.96) < 0.001);
  });

  it("depth is in [0.86, 1.14]", () => {
    for (const frame of [0.3, 0.8, 1.0, 1.2, 2.0]) {
      const p = planNpc(baseDef({ look: { frame } }));
      assert.ok(p.depth >= 0.86 && p.depth <= 1.14, `depth ${p.depth} for frame ${frame}`);
    }
  });

  it("headScale for adults is in [0.55, 0.6]", () => {
    for (let i = 0; i < 50; i++) {
      const p = planNpc(baseDef({ id: `hs_${i}` }));
      assert.ok(!p.child);
      assert.ok(p.headScale >= 0.55 && p.headScale <= 0.6, `headScale ${p.headScale}`);
    }
  });

  it("headScale for children is 0.64", () => {
    const p = planNpc(baseDef({ look: { height: 1.2 } }));
    assert.ok(p.child);
    assert.equal(p.headScale, 0.64);
  });
});

// ---------------------------------------------------------------------------
// planNpc() – child detection
// ---------------------------------------------------------------------------

describe("planNpc child flag", () => {
  it("child is true when height < 1.45", () => {
    assert.ok(planNpc(baseDef({ look: { height: 1.0 } })).child);
    assert.ok(planNpc(baseDef({ look: { height: 1.44 } })).child);
  });

  it("child is false when height >= 1.45", () => {
    assert.ok(!planNpc(baseDef({ look: { height: 1.45 } })).child);
    assert.ok(!planNpc(baseDef({ look: { height: 1.75 } })).child);
  });

  it("children never get staff, satchel, pack, pouches, basket, lantern, mantle props", () => {
    const adultOnly: PropKind[] = ["staff", "satchel", "pack", "pouches", "basket", "lantern", "mantle"];
    const roles = ["trader", "farmer", "lamplighter", "old man", "hunter", "villager"];
    for (const role of roles) {
      const p = planNpc(baseDef({ role, id: role, look: { height: 1.2, belt: 0x333333, cape: 0x444444, kit: true } }));
      assert.ok(p.child);
      for (const pr of p.props) {
        assert.ok(!adultOnly.includes(pr.kind), `child got '${pr.kind}' for role '${role}'`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// planNpc() – body selection
// ---------------------------------------------------------------------------

describe("planNpc body selection", () => {
  it("armour → knight body", () => {
    const p = planNpc(baseDef({ role: "guard", look: { armour: { head: true, chest: true } } }));
    assert.equal(p.body, "knight");
  });

  it("coatLong without hood and not healer → mage body", () => {
    const p = planNpc(baseDef({ role: "villager", look: { coatLong: true, hairStyle: "short" } }));
    assert.equal(p.body, "mage");
  });

  it("hood hairStyle → druid body", () => {
    const p = planNpc(baseDef({ role: "villager", look: { hairStyle: "hood" } }));
    assert.equal(p.body, "druid");
  });

  it("healer roles → druid body", () => {
    for (const role of ["infirmarian", "sister", "herbalist"]) {
      const p = planNpc(baseDef({ role, look: { hairStyle: "short" } }));
      assert.equal(p.body, "druid", `expected druid for '${role}'`);
    }
  });

  it("workshop smith with apron → engineer body", () => {
    const p = planNpc(baseDef({ role: "smith", look: { apron: 0x888888 } }));
    assert.equal(p.body, "engineer");
  });

  it("hunter → ranger body", () => {
    const p = planNpc(baseDef({ role: "hunter" }));
    assert.equal(p.body, "ranger");
  });

  it("carter → ranger body", () => {
    const p = planNpc(baseDef({ role: "carter" }));
    assert.equal(p.body, "ranger");
  });

  it("kit flag with non-workshop role → ranger body", () => {
    const p = planNpc(baseDef({ role: "villager", look: { kit: true } }));
    assert.equal(p.body, "ranger");
  });
});

// ---------------------------------------------------------------------------
// planNpc() – lowBody mapping
// ---------------------------------------------------------------------------

describe("planNpc lowBody", () => {
  it("druid body with hood → hooded lowBody", () => {
    const p = planNpc(baseDef({ role: "villager", look: { hairStyle: "hood" } }));
    assert.equal(p.body, "druid");
    assert.equal(p.lowBody, "hooded");
  });

  it("mage body without hood → mage lowBody", () => {
    const p = planNpc(baseDef({ role: "villager", look: { coatLong: true, hairStyle: "short" } }));
    assert.equal(p.body, "mage");
    assert.equal(p.lowBody, "mage");
  });

  it("knight body → knight lowBody", () => {
    const p = planNpc(baseDef({ role: "guard", look: { armour: { head: false, chest: true } } }));
    assert.equal(p.lowBody, "knight");
  });

  it("ranger body → rogue lowBody", () => {
    const p = planNpc(baseDef({ role: "hunter" }));
    assert.equal(p.body, "ranger");
    assert.equal(p.lowBody, "rogue");
  });

  it("engineer body → barbarian lowBody", () => {
    const p = planNpc(baseDef({ role: "smith", look: { apron: 0x888888 } }));
    assert.equal(p.body, "engineer");
    assert.equal(p.lowBody, "barbarian");
  });
});

// ---------------------------------------------------------------------------
// planNpc() – stock flags
// ---------------------------------------------------------------------------

describe("planNpc stock", () => {
  it("helmet is true only with armour.head", () => {
    const withHelm = planNpc(baseDef({ look: { armour: { head: true, chest: true } } }));
    assert.ok(withHelm.stock.helmet);
    const noHelm = planNpc(baseDef({ look: { armour: { head: false, chest: true } } }));
    assert.ok(!noHelm.stock.helmet);
    const noArmour = planNpc(baseDef());
    assert.ok(!noArmour.stock.helmet);
  });

  it("cape is true when look has cape or armour on knight body", () => {
    const withCape = planNpc(baseDef({ look: { cape: 0x334455 } }));
    assert.ok(withCape.stock.cape);
    const armourKnight = planNpc(baseDef({ role: "guard", look: { armour: { head: true, chest: true } } }));
    assert.equal(armourKnight.body, "knight");
    assert.ok(armourKnight.stock.cape);
  });

  it("cape is false when no cape and no armour", () => {
    const p = planNpc(baseDef());
    assert.ok(!p.stock.cape);
  });
});

// ---------------------------------------------------------------------------
// planNpc() – extras
// ---------------------------------------------------------------------------

describe("planNpc extras", () => {
  it("Backpack for druid trader", () => {
    const p = planNpc(baseDef({ role: "trader", look: { hairStyle: "hood" } }));
    assert.equal(p.body, "druid");
    assert.ok(p.stock.extras.includes("Backpack"));
  });

  it("Goggles for engineer smith", () => {
    const p = planNpc(baseDef({ role: "smith", look: { apron: 0x888888 } }));
    assert.equal(p.body, "engineer");
    assert.ok(p.stock.extras.includes("Goggles"));
  });

  it("Quiver for ranger hunter", () => {
    const p = planNpc(baseDef({ role: "hunter" }));
    assert.equal(p.body, "ranger");
    assert.ok(p.stock.extras.includes("Quiver"));
  });

  it("no extras for plain villager", () => {
    const p = planNpc(baseDef({ role: "villager" }));
    assert.equal(p.stock.extras.length, 0);
  });
});

// ---------------------------------------------------------------------------
// planNpc() – props
// ---------------------------------------------------------------------------

describe("planNpc props", () => {
  it("beard prop when look.beard is truthy", () => {
    const p = planNpc(baseDef({ look: { beard: true } }));
    assert.ok(p.props.some((pr) => pr.kind === "beard"));
  });

  it("no beard prop when look.beard is falsy", () => {
    const p = planNpc(baseDef());
    assert.ok(!p.props.some((pr) => pr.kind === "beard"));
  });

  it("strawHat prop when look.hat is 'straw'", () => {
    const p = planNpc(baseDef({ look: { hat: "straw" } }));
    const hat = p.props.find((pr) => pr.kind === "strawHat");
    assert.ok(hat);
    assert.equal(hat!.color, 0xb89c5a);
  });

  it("apron prop when look.apron is set and not guard", () => {
    const p = planNpc(baseDef({ role: "smith", look: { apron: 0xaabbcc } }));
    const apron = p.props.find((pr) => pr.kind === "apron");
    assert.ok(apron);
    assert.equal(apron!.color, 0xaabbcc);
  });

  it("no apron prop for guard even with look.apron", () => {
    const p = planNpc(baseDef({ role: "guard", look: { apron: 0xaabbcc, armour: { head: false, chest: true } } }));
    assert.ok(!p.props.some((pr) => pr.kind === "apron"));
  });

  it("tabard when armour exists but no chest piece", () => {
    const p = planNpc(baseDef({ role: "guard", look: { armour: { head: true, chest: false }, coat: 0x112233 } }));
    const tabard = p.props.find((pr) => pr.kind === "tabard");
    assert.ok(tabard);
    assert.equal(tabard!.color, 0x112233);
  });

  it("no tabard when armour has chest", () => {
    const p = planNpc(baseDef({ role: "guard", look: { armour: { head: true, chest: true }, coat: 0x112233 } }));
    assert.ok(!p.props.some((pr) => pr.kind === "tabard"));
  });

  it("pouches when belt is set and no armour", () => {
    const p = planNpc(baseDef({ look: { belt: 0x222222 } }));
    assert.ok(p.props.some((pr) => pr.kind === "pouches"));
  });

  it("no pouches when armour is present", () => {
    const p = planNpc(baseDef({ role: "guard", look: { belt: 0x222222, armour: { head: false, chest: true } } }));
    assert.ok(!p.props.some((pr) => pr.kind === "pouches"));
  });

  it("basket for laundress without hold", () => {
    const p = planNpc(baseDef({ role: "laundress" }));
    assert.ok(p.props.some((pr) => pr.kind === "basket"));
  });

  it("no basket when hold is set", () => {
    const p = planNpc(baseDef({ role: "laundress", hold: "bucket" }));
    assert.ok(!p.props.some((pr) => pr.kind === "basket"));
  });

  it("lantern for lamp role", () => {
    const p = planNpc(baseDef({ role: "lamplighter", id: "lamplighter" }));
    const lantern = p.props.find((pr) => pr.kind === "lantern");
    assert.ok(lantern);
    assert.equal(lantern!.color, 0xffb25a);
  });

  it("staff for grey-haired elder without hold or armour", () => {
    // grey hair: high lum, low sat
    const p = planNpc(baseDef({ role: "villager", id: "old Gammer", look: { hair: 0xd0d0d0 } }));
    assert.ok(p.props.some((pr) => pr.kind === "staff"));
  });

  it("no staff when hold is set", () => {
    const p = planNpc(baseDef({ role: "villager", id: "old Gammer", look: { hair: 0xd0d0d0 }, hold: "broom" }));
    assert.ok(!p.props.some((pr) => pr.kind === "staff"));
  });

  it("mantle when cape is set, no armour, and body is not knight", () => {
    const p = planNpc(baseDef({ role: "villager", look: { cape: 0x556677 } }));
    assert.notEqual(p.body, "knight");
    assert.ok(p.props.some((pr) => pr.kind === "mantle"));
    const mantle = p.props.find((pr) => pr.kind === "mantle")!;
    assert.equal(mantle.color, 0x556677);
  });

  it("no mantle when body is knight (armour)", () => {
    const p = planNpc(baseDef({ role: "guard", look: { cape: 0x556677, armour: { head: false, chest: true } } }));
    assert.equal(p.body, "knight");
    assert.ok(!p.props.some((pr) => pr.kind === "mantle"));
  });

  it("coif for adult with tied hair, apron, no hat, no guard", () => {
    const p = planNpc(baseDef({ role: "smith", look: { hairStyle: "tied", apron: 0x888888, shirt: 0xaaaaaa } }));
    assert.ok(!p.child);
    assert.ok(p.props.some((pr) => pr.kind === "coif"));
  });

  it("no coif when hat is straw (strawHat takes priority)", () => {
    const p = planNpc(baseDef({ role: "smith", look: { hairStyle: "tied", apron: 0x888888, hat: "straw" } }));
    assert.ok(p.props.some((pr) => pr.kind === "strawHat"));
    assert.ok(!p.props.some((pr) => pr.kind === "coif"));
  });

  it("pack for trader adult without Backpack extra", () => {
    // boat role: ranger body, so no Backpack extra, pack prop instead
    const p = planNpc(baseDef({ role: "boatman" }));
    assert.ok(p.props.some((pr) => pr.kind === "pack"));
  });

  it("satchel for hunter adult", () => {
    const p = planNpc(baseDef({ role: "hunter" }));
    assert.ok(p.props.some((pr) => pr.kind === "satchel"));
  });
});

// ---------------------------------------------------------------------------
// planNpc() – head selection
// ---------------------------------------------------------------------------

describe("planNpc head", () => {
  it("hooded lowBody keeps head null", () => {
    const p = planNpc(baseDef({ look: { hairStyle: "hood" } }));
    assert.equal(p.lowBody, "hooded");
    assert.equal(p.head, null);
  });

  it("guard keeps head null", () => {
    const p = planNpc(baseDef({ role: "guard", look: { armour: { head: false, chest: true } } }));
    assert.equal(p.head, null);
  });

  it("short hair on knight lowBody → head null (same as lowBody)", () => {
    const p = planNpc(baseDef({ role: "guard", look: { armour: { head: false, chest: true }, hairStyle: "short" } }));
    // guard → head null regardless
    assert.equal(p.head, null);
  });

  it("bald hair → mage head (when lowBody is not mage)", () => {
    // Need a non-mage lowBody with bald hair and not guard/hooded
    const p = planNpc(baseDef({ role: "hunter", look: { hairStyle: "bald" } }));
    assert.equal(p.body, "ranger");
    assert.equal(p.lowBody, "rogue");
    assert.equal(p.head, "mage");
  });

  it("long hair → barbarian head (when lowBody is not barbarian)", () => {
    const p = planNpc(baseDef({ role: "hunter", look: { hairStyle: "long" } }));
    assert.equal(p.lowBody, "rogue");
    assert.equal(p.head, "barbarian");
  });

  it("tied hair → rogue head (null when lowBody is already rogue)", () => {
    const p = planNpc(baseDef({ role: "hunter", look: { hairStyle: "tied" } }));
    assert.equal(p.lowBody, "rogue");
    // HEAD_BY_STYLE["tied"] = "rogue" which equals lowBody, so head is null
    assert.equal(p.head, null);
  });
});

// ---------------------------------------------------------------------------
// silhouette()
// ---------------------------------------------------------------------------

describe("silhouette", () => {
  it("returns a string", () => {
    const p = planNpc(baseDef());
    assert.equal(typeof silhouette(p), "string");
  });

  it("contains the body name", () => {
    const p = planNpc(baseDef({ role: "guard", look: { armour: { head: true, chest: true } } }));
    assert.ok(silhouette(p).includes("knight"));
  });

  it("contains 'helm' when helmet is true", () => {
    const p = planNpc(baseDef({ role: "guard", look: { armour: { head: true, chest: true } } }));
    assert.ok(silhouette(p).includes("helm"));
  });

  it("contains 'cape' when cape is true", () => {
    const p = planNpc(baseDef({ look: { cape: 0x334455 } }));
    assert.ok(silhouette(p).includes("cape"));
  });

  it("contains 'child' for children", () => {
    const p = planNpc(baseDef({ look: { height: 1.2 } }));
    assert.ok(silhouette(p).includes("child"));
  });

  it("does not contain 'child' for adults", () => {
    const p = planNpc(baseDef());
    assert.ok(!silhouette(p).includes("child"));
  });

  it("contains prop kinds", () => {
    const p = planNpc(baseDef({ look: { beard: true, hat: "straw" } }));
    const s = silhouette(p);
    assert.ok(s.includes("beard"));
    assert.ok(s.includes("strawHat"));
  });

  it("contains width and height as fixed-2 decimals", () => {
    const p = planNpc(baseDef());
    const s = silhouette(p);
    assert.ok(s.includes(p.width.toFixed(2)));
    assert.ok(s.includes(p.height.toFixed(2)));
  });

  it("uses '-' when head is null", () => {
    const p = planNpc(baseDef({ role: "guard", look: { armour: { head: false, chest: true } } }));
    assert.equal(p.head, null);
    assert.ok(silhouette(p).includes("-"));
  });

  it("is pipe-delimited", () => {
    const p = planNpc(baseDef());
    assert.ok(silhouette(p).includes("|"));
  });

  it("is deterministic", () => {
    const def = baseDef({ id: "sil_test", role: "farmer" });
    assert.equal(silhouette(planNpc(def)), silhouette(planNpc(def)));
  });
});

// ---------------------------------------------------------------------------
// Cross-cutting: uniqueness / variation
// ---------------------------------------------------------------------------

describe("variation across ids", () => {
  it("different ids produce at least some different bodies", () => {
    const bodies = new Set<BodyKey>();
    for (let i = 0; i < 200; i++) {
      bodies.add(planNpc(baseDef({ id: `var_${i}` })).body);
    }
    // The fallback cycles through rogue, ranger, engineer, barbarian (5 options)
    assert.ok(bodies.size >= 3, `only ${bodies.size} distinct bodies`);
  });

  it("different ids produce at least some different colourways", () => {
    const cws = new Set<number>();
    for (let i = 0; i < 100; i++) {
      cws.add(planNpc(baseDef({ id: `cw2_${i}` })).colourway);
    }
    assert.ok(cws.size >= 3, `only ${cws.size} distinct colourways`);
  });

  it("different ids produce at least some different silhouettes", () => {
    const sils = new Set<string>();
    for (let i = 0; i < 100; i++) {
      sils.add(silhouette(planNpc(baseDef({ id: `sil_${i}` }))));
    }
    assert.ok(sils.size >= 3, `only ${sils.size} distinct silhouettes`);
  });
});
