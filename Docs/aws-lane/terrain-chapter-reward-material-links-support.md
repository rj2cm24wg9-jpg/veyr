# Terrain Chapter Reward Material Links

> **PROPOSAL** — This document is a design proposal, not an implementation spec.
> It exists to support Devin's terrain/mining work and the master storyline.
> No game code or engine changes are described here.

---

## Purpose

Define how storyline chapter completion rewards connect to mined materials and
terrain unlocks so that:

1. Players cannot bypass boss gates to access higher-tier materials.
2. Terrain mining progression stays tightly coupled to narrative progression.
3. Reward items feel earned, never filler, and every item ID is permanent.

---

## Design Rules

1. **Boss-Gated Terrain Tiers** — Each terrain tier is locked behind the
   corresponding chapter boss. Defeating boss N grants a Terrain Writ that
   unlocks tier N+1 mining zones. No writ, no access.
2. **No Skip Policy** — Terrain writs must be consumed in strict order.
   Possessing Writ-7 does not unlock tier 8 unless Writs 1–6 are already
   consumed. The save file tracks consumed writs as a bitmask.
3. **Material Rarity Follows Tier** — Materials mined in tier N zones have a
   rarity ceiling equal to N. Tier 1 yields only Common; tier 15 can yield
   Legendary.
4. **Chapter Rewards Include Exactly One Unique Material** — Every chapter
   reward bundle contains one material that cannot be mined. This material is
   required for at least one signature craft in the next tier.
5. **No Filler Items** — If an item has no crafting recipe, quest use, or
   mechanical effect, it must not exist. Every reward item must justify its
   slot.
6. **ID Preservation** — Once an item ID is assigned it is never reused or
   reassigned, even if the item is later removed from drop tables. Deleted IDs
   are marked `RETIRED` in the registry, never recycled.

---

## Boss Order (Strict — 15 Bosses)

| Order | Boss Name         | Chapter | Terrain Tier Unlocked | Reward Writ ID |
|------:|-------------------|---------|-----------------------|----------------|
|     1 | The Hollow Warden | I       | Tier 2                | WRIT-001       |
|     2 | Rotmother         | II      | Tier 3                | WRIT-002       |
|     3 | Ashveil Knight    | III     | Tier 4                | WRIT-003       |
|     4 | The Brinekeeper   | IV      | Tier 5                | WRIT-004       |
|     5 | Duskfang          | V       | Tier 6                | WRIT-005       |
|     6 | Ironwidow         | VI      | Tier 7                | WRIT-006       |
|     7 | The Pale Shepherd | VII     | Tier 8                | WRIT-007       |
|     8 | Gorethane         | VIII    | Tier 9                | WRIT-008       |
|     9 | Cindermaw         | IX      | Tier 10               | WRIT-009       |
|    10 | The Flayed Saint  | X       | Tier 11               | WRIT-010       |
|    11 | Voidlurker        | XI      | Tier 12               | WRIT-011       |
|    12 | Crownrot          | XII     | Tier 13               | WRIT-012       |
|    13 | The Nameless Pyre | XIII    | Tier 14               | WRIT-013       |
|    14 | Dreadhollow       | XIV     | Tier 15               | WRIT-014       |
|    15 | Stevie            | XV      | (Endgame)             | WRIT-015       |

Stevie is the final and hardest boss. WRIT-015 unlocks endgame replayable
terrain but no new tier — it instead removes rarity ceilings on all zones.

---

## Chapter Reward ↔ Material Link Table

| Chapter | Unique Reward Material     | Mat ID   | Used In Tier | Example Craft Use              |
|--------:|----------------------------|----------|--------------|--------------------------------|
|       I | Warden Heartwood           | MAT-0101 | Tier 2       | Reinforced Pickaxe             |
|      II | Rotbloom Essence           | MAT-0201 | Tier 3       | Blightward Lantern             |
|     III | Ashveil Cinder             | MAT-0301 | Tier 4       | Embered Drill Head             |
|      IV | Brine Crystal              | MAT-0401 | Tier 5       | Saltforged Chisel              |
|       V | Duskfang Shard             | MAT-0501 | Tier 6       | Shadowsteel Mattock            |
|      VI | Ironwidow Silk             | MAT-0601 | Tier 7       | Threadbound Excavator          |
|     VII | Shepherd's Marrow          | MAT-0701 | Tier 8       | Bonewrought Auger              |
|    VIII | Gorethane Blood Iron       | MAT-0801 | Tier 9       | Crimson Bore                   |
|      IX | Cindermaw Scale            | MAT-0901 | Tier 10      | Molten Corebreaker             |
|       X | Saintflesh Parchment       | MAT-1001 | Tier 11      | Sanctified Resonator           |
|      XI | Void Residue               | MAT-1101 | Tier 12      | Abyssal Sounding Rod           |
|     XII | Crownrot Spore             | MAT-1201 | Tier 13      | Fungal Siege Drill             |
|    XIII | Nameless Ember             | MAT-1301 | Tier 14      | Pyreclad Excavation Rig        |
|     XIV | Dreadhollow Ore            | MAT-1401 | Tier 15      | Dreadforged Worldbreaker       |
|      XV | Stevie's Crystallized Will | MAT-1501 | Endgame      | Veyrmarch Crown (prestige)     |

---

## Save / ID Preservation Rules

- **Item IDs** use the format `MAT-XXYY` where XX = chapter, YY = sequence.
  New items in a chapter increment YY; they never reuse a prior YY value.
- **Writ IDs** are `WRIT-NNN` and follow the same no-reuse rule.
- On save load, the engine must validate that every consumed writ ID exists in
  the current registry. Unknown IDs trigger a warning log, not a crash.
- Retired IDs are kept in a `retired_ids.json` manifest so future authors
  never accidentally collide.

---

## Gate Enforcement Logic (Conceptual)

```text
on_enter_terrain_zone(zone):
    required_tier = zone.tier
    for t in 1 .. required_tier - 1:
        if not save.writ_consumed(WRIT for tier t):
            deny entry, show "Requires [Boss N] defeated"
            return
    allow entry
```

This ensures sequential consumption. A player who somehow obtains WRIT-010
without WRIT-009 still cannot enter tier 11 zones.

---

## Acceptance Criteria

1. Every chapter (I–XV) maps to exactly one terrain writ and one unique
   material in the reward bundle.
2. No terrain tier N+1 zone is accessible without writs 1 through N consumed
   in the save file.
3. No unique reward material is obtainable from mining; it is chapter-reward
   exclusive.
4. Each unique reward material is a required ingredient for at least one
   recipe in the next tier's crafting table.
5. Item and writ IDs are never reused. A retired-ID manifest exists and is
   checked at build time.
6. Boss order is strictly 1–15 with Stevie as boss 15, final, and hardest.
7. No filler items ship in any chapter reward bundle.
8. Save files from older versions that reference retired IDs load without
   crashing; a warning is logged.

---

## Open Decisions for Charlie

- **Endgame ceiling removal scope**: Should WRIT-015 remove rarity caps on
  *all* zones or only zones the player has already visited?
- **Multi-material rewards**: Should chapters IV, VIII, and XII include a
  second (non-unique, mineable) bonus material to smooth crafting curves?
- **Writ tradability**: Are writs character-bound or account-bound in a
  future multiplayer context?
- **Retired-ID audit cadence**: Should the retired-ID manifest be validated
  per-commit in CI, or only at milestone builds?
- **Stevie prestige craft**: Is the Veyrmarch Crown cosmetic-only or does it
  carry a gameplay stat bonus?
