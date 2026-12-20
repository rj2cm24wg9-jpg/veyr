# Legendary & Ritual Material Sinks

> **PROPOSAL** — Supporting spec for Devin terrain/mining work and master storyline.
> Not approved for implementation. No game code.

---

## Purpose

Mined materials (ores, gems, reagents) accumulate rapidly once players reach
mid-game terrain zones. Without meaningful endgame drains the economy inflates
and mining loses purpose. This spec defines **two sink categories**:

1. **Legendary Crafting** — one-time recipes that consume large, specific
   material stacks to produce unique legendary items.
2. **Ritual Sites** — terrain-embedded world structures that accept bulk
   material offerings to unlock story progression, boss access, or permanent
   world-state changes.

Both sinks are **permanent removals** — materials are destroyed, never
refunded.

---

## Design Rules

1. Every sink must consume a **minimum of three distinct mined material types**
   to prevent single-resource hoarding.
2. Quantities must be tuned so a solo player needs **4–8 hours of targeted
   mining** per sink (co-op scales down linearly).
3. No filler items. Every material required must already serve at least one
   other purpose in normal crafting. No "Legendary Dust" invented solely to
   gate a recipe.
4. Legendary items produced are **unique per save file** — craft once, own
   forever. If lost, re-craft from the same recipe (materials consumed again).
5. Item IDs are **never reused**. A legendary item receives a permanent unique
   ID at creation; if the item is destroyed the ID is retired, not recycled.
6. Save/ID preservation: save files store the full legendary item manifest.
   Loading a save with missing IDs must surface a warning, never silently
   spawn replacements.
7. Ritual sites are **one-time per world instance**. Once activated they
   become inert lore landmarks.
8. If bosses are referenced they follow the **strict 15-boss order** with
   **Stevie as boss 15 — final and hardest**.

---

## Legendary Crafting Table

| # | Legendary Item | Primary Ore | Secondary Ore | Reagent | Qty (Pri / Sec / Rea) | Unlocked After Boss |
|---|---------------|-------------|---------------|---------|-----------------------|---------------------|
| L1 | Ashen Greatsword | Blackite | Veyr Iron | Ember Root | 120 / 80 / 40 | Boss 5 |
| L2 | Hollowbone Talisman | Paleite | Gloomite | Bone Ash | 100 / 100 / 60 | Boss 7 |
| L3 | Dreadweave Mantle | Gloomite | Shadowvein | Silk Blight | 150 / 90 / 50 | Boss 10 |
| L4 | Oathbreaker Sigil | Veyr Iron | Blackite | Cursed Resin | 200 / 120 / 80 | Boss 12 |
| L5 | Crown of the Final March | Shadowvein | Pale ite | Ember Root + Bone Ash | 250 / 150 / 60+60 | Boss 14 |

*Total material drain across all five legendaries: 820 primary, 540 secondary,
350+ reagent units.*

---

## Ritual Site Table

| Site | Terrain Zone | Materials Consumed | Qty Each | World Effect |
|------|-------------|--------------------|----------|--------------|
| Pyre of Echoes | Ashfen Hollow | Blackite, Ember Root, Bone Ash | 80 / 50 / 50 | Opens passage to Boss 8 arena |
| Sunken Altar | Drowned Vein | Pale ite, Gloomite, Cursed Resin | 100 / 70 / 40 | Reveals hidden lore + shortcut |
| Warden Circle | Thornkeep Ridge | Veyr Iron, Shadowvein, Silk Blight | 130 / 90 / 60 | Unlocks Stevie (Boss 15) arena gate |
| Ashen Communion | The Last Hearth | ALL six ores/reagents | 60 each (360 total) | Post-Stevie epilogue ritual |

*Ritual sites remove a combined 1,280+ material units from the economy.*

---

## Anti-Inflation Mechanics

- **No sell-back**: legendary items and ritual rewards have zero vendor value.
- **Decay on excess**: if a player's raw-material inventory exceeds 999 of any
  single type, a 1 % per-rest passive decay applies (rounded down, minimum
  loss of 1). This soft cap discourages infinite stockpiling.
- **Scaling sink (optional — see Open Decisions)**: a repeatable "Offering
  Brazier" at each ritual site that accepts 50 of any ore for a small,
  non-tradeable consumable buff (10 min). Pure destruction sink.

---

## Boss Order Reference (Strict 15-Boss Canon)

| # | Boss | Notes |
|---|------|-------|
| 1–4 | (Early bosses per master storyline) | No legendary gates |
| 5 | *Gate boss* | Unlocks L1 recipe |
| 7 | *Gate boss* | Unlocks L2 recipe |
| 8 | *Pyre of Echoes required* | Ritual-gated arena |
| 10 | *Gate boss* | Unlocks L3 recipe |
| 12 | *Gate boss* | Unlocks L4 recipe |
| 14 | *Gate boss* | Unlocks L5 recipe |
| 15 | **Stevie** | Final & hardest. Arena unlocked via Warden Circle ritual |

Boss names 1–14 are placeholders pending master-storyline lock.

---

## Save / ID Preservation Rules

1. Each legendary item ID follows the format `LEG-<save_uuid>-<seq>` where
   `seq` is a monotonically increasing integer that never resets.
2. Ritual site completion flags are stored as `RIT-<site_name>-<timestamp>`.
3. On save load, the engine validates all `LEG-*` and `RIT-*` entries against
   the manifest. Missing entries trigger a **player-visible warning log** —
   never silent regeneration.
4. Deleted or corrupted legendary items are marked `RETIRED` in the manifest;
   their IDs are permanently reserved.

---

## Acceptance Criteria

- [ ] Each legendary recipe consumes ≥ 3 distinct mined materials.
- [ ] No material exists solely as a sink gate (no filler).
- [ ] Total endgame sink drains ≥ 2,000 material units across all legendaries
      and rituals combined.
- [ ] Item IDs are unique, never reused, and persist across save/load.
- [ ] Ritual sites are one-time activations; re-activation is blocked.
- [ ] Boss gating follows strict 15-boss order; Stevie is boss 15, final and
      hardest.
- [ ] Decay mechanic caps runaway stockpiles without punishing normal play.
- [ ] Save load with missing legendary IDs produces a visible warning.

---

## Open Decisions for Charlie

1. **Repeatable Offering Brazier** — include as a soft infinite sink, or rely
   solely on one-time sinks? Risk: repeatable sink may feel like busywork.
2. **Decay threshold** — 999 cap appropriate, or should it scale with
   storyline progression (e.g., cap rises after each boss)?
3. **Co-op scaling** — linear reduction in ritual costs for 2–4 players, or
   flat costs with shared contribution tracking?
4. **Post-Stevie Ashen Communion** — cosmetic-only reward, or grant a
   mechanical bonus for NG+ runs?
5. **Material naming** — placeholder names (Blackite, Pale ite, etc.) need
   final lore-pass approval before any data files reference them.
