# Held-Docs: Tutorial-Skip Verification (Retry)

**Lane:** Terrain (supporting)
**Audience:** Primary-lane maintainers
**Source of truth:** `web/src/game/data/mining.test.ts` (read-only reference)

---

## 1  Purpose

Returning players who have already completed onboarding may skip the tutorial.
This document verifies that every terrain/mining support proposal lets them do so
**without losing tools, materials, quest flags, or save compatibility**, and flags
any dead ends discovered during the review.

---

## 2  Inventory & Material Preservation

### 2.1  Ore items are real and referenced

The test *"every ore wall sits in an outdoor land …"* asserts each vein's `loot`
entries resolve to `ITEMS[id]` with `n > 0`.
A skip must not clear the player's bag of these items.

**Acceptance check:** after skip, every `loot` id that was already in the bag
still has its original count.

### 2.2  Seam drops survive skip

`seamDrops(ore, tier)` returns tuples like `[[d.item, d.yield], ["mat_stone", 1]]`
(see *"ore seams require their pick tier …"* test).
A skip must preserve any `mat_stone` or ore-specific material already collected.

**Acceptance check:** `seamDrops` output ids present in the save remain after skip.

### 2.3  Smelted products

The test *"ore from one iron and one coal seam can be smelted at the smith"*
calls `tryCraft(bag, "recipe_steel", "blacksmith", …)` and expects `mat_steel`.
If the player already crafted steel, the skip must not remove `mat_steel`.

**Acceptance check:** `mat_steel` count unchanged post-skip.

---

## 3  Tool / Pick Preservation

### 3.1  Pick tier ladder

`pickFor(tier)` maps tiers to named picks (`"Stone Pick"` at 2, `"Iron Pick"` at 4,
etc. — see *"every ore names a pick to go and make"* test).
A skip must keep every pick the player already owns.

### 3.2  Soulbound vs plain picks

The test *"a tier asks for the plain pick before a soulbound reward …"* checks
tiers `[2, 3, 4, 6]`. If a soulbound pick was granted during onboarding, the
skip must not duplicate it **or** remove it.

**Acceptance check:** pick count and `soulbound` flag unchanged; no duplicates.

---

## 4  Vein / Seam State & Quest Flags

### 4.1  Broken-wall flags

`broken(undefined, id)` returns `false`; `broken([id], id)` returns `true`
(test *"a wall refuses a weaker pick …"*).
Old saves store broken walls as an array (or `undefined`).
A skip must not reset this array.

**Acceptance check:** previously broken vein ids still return `true` from `broken`.

### 4.2  Seam uniqueness

`SEAMS` ids are unique (test *"ore seams are unique …"*).
A skip must not re-seed seams that the player has already depleted.

**Acceptance check:** depleted-seam set in save unchanged.

### 4.3  Mine depth progression flags

`mineTierAt(z, pickTier)` gates deeper galleries (test *"the mine asks more of a
pick the deeper it goes …"*). Any quest flag that records "player reached depth Z"
must survive the skip.

**Acceptance check:** depth-progress flags unchanged.

---

## 5  Save Compatibility

### 5.1  Old saves with no broken array

`broken(undefined, id)` is explicitly tested for `undefined` input.
**PROPOSAL:** The skip handler should treat a missing `broken` field the same as
`[]` — never coerce it to a populated array.

### 5.2  Zone-band metadata

`zoneBand("citadel")` returns `null`; other zones return `{ lo, hi, ores }`
(test *"each land's band spans its ores …"*).
**PROPOSAL:** Skip logic should not write zone-band data into the save; it is
derived at runtime from `SEAMS` and `ORES`.

---

## 6  Dead-End Flags

| # | Risk | Evidence | Status |
|---|------|----------|--------|
| 1 | Skip grants a pick the player hasn't earned, breaking `veinRefusal` gate | `veinRefusal(v, tier-1)` must still block | **PROPOSAL: verify pick grant list against `pickFor` ladder** |
| 2 | Skip clears `broken` array, locking loot behind re-breakable walls with no remaining pick durability | `broken` test expects persistence | **PROPOSAL: skip must be read-only on `broken`** |
| 3 | Skip teleports player inside mine past `mineTierAt` gate without matching pick tier | `mineTierAt(z, 3)` returns `null` for z < threshold | **PROPOSAL: spawn point must respect `zoneBand` lo tier** |

---

## 7  Summary of Proposals

All items below are **PROPOSAL** — require primary-lane acceptance.

1. **PROPOSAL:** Skip handler treats missing `broken` field as `[]`, never seeds it.
2. **PROPOSAL:** Skip logic must not persist derived zone-band data into saves.
3. **PROPOSAL:** Pick grant list during skip validated against `pickFor` tier ladder.
4. **PROPOSAL:** Skip is read-only on the `broken` vein array.
5. **PROPOSAL:** Post-skip spawn respects `zoneBand(zone).lo` so the player holds
   a pick of sufficient tier.

---

## 8  Acceptance Checklist (for primary lane)

- [ ] Bag item counts unchanged for all `ITEMS` ids already present.
- [ ] `broken` array identical before and after skip.
- [ ] Depleted-seam set identical before and after skip.
- [ ] No duplicate soulbound picks.
- [ ] `mineTierAt` depth-progress flags unchanged.
- [ ] Old saves with `undefined` broken field load without error.
- [ ] `tryCraft` for `recipe_steel` still succeeds with pre-skip inventory.

---

*Document generated by terrain supporting lane — transfer-ready for primary lane review.*
