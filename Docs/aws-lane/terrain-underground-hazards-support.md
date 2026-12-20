# Terrain Lane — Underground Environmental Hazards

**Status:** PROPOSAL — nothing described here exists yet.
**Lane:** Primary Terrain (procedural caves, five underground layers, mining progression)
**Genre context:** Dark-medieval browser RPG

---

## 1. Purpose

This document proposes a system of environmental hazards that would scale with
underground depth, giving each of the five procedural cave layers a distinct
survival identity beyond monster encounters. Every recommendation below is
marked **PROPOSAL**.

---

## 2. Hazard Catalogue by Depth

### Layer 1 — Shallow Warrens (surface to ~50 m)

| Hazard | Description |
|--------|-------------|
| **Stale Air** | Oxygen thins in dead-end chambers. **PROPOSAL**: a breath meter would appear when the player enters an unventilated pocket, draining over 45 seconds. |

### Layer 2 — Limestone Galleries (~50–150 m)

| Hazard | Description |
|--------|-------------|
| **Flooding Seeps** | Water trickles through porous rock. **PROPOSAL**: tile water-level would rise one step every 20 seconds in sealed rooms, applying a slow movement penalty before submersion damage begins. |

### Layer 3 — Iron Depths (~150–300 m)

| Hazard | Description |
|--------|-------------|
| **Cave-ins** | Unsupported spans wider than four tiles risk collapse. **PROPOSAL**: ceiling dust particles would spawn 8 seconds before a cave-in, giving time to place timber braces or retreat. Collapse would deal heavy blunt damage and block the passage until cleared. |

### Layer 4 — Sulphur Veins (~300–500 m)

| Hazard | Description |
|--------|-------------|
| **Gas Pockets** | Methane-like pockets ignite near open flame. **PROPOSAL**: a faint green haze would render on affected tiles; carrying an uncovered lantern into the zone would trigger an explosion radius of three tiles. Closed lanterns or glow-moss would be safe alternatives. |

### Layer 5 — Molten Threshold (~500 m+)

| Hazard | Description |
|--------|-------------|
| **Extreme Heat** | Ambient temperature would tick fire damage every 10 seconds. **PROPOSAL**: unprotected players would suffer escalating burns; heat-resistant armour would reduce ticks to every 30 seconds. |

---

## 3. Telegraphing — PROPOSAL

Each hazard would provide at least two advance warnings so damage never feels
arbitrary:

1. **Visual tell** — particle effect or colour shift on affected tiles (dust,
   bubbles, green haze, heat shimmer, stale-air fog).
2. **Audio cue** — a unique ambient loop would fade in when the player is
   within five tiles of the hazard source.
3. **Tooltip ping** — the first time a player encounters a new hazard type, a
   brief tooltip would name the danger and suggest counterplay.

---

## 4. Counterplay Gear — PROPOSAL

| Gear Item | Crafted From | Mitigates |
|-----------|-------------|-----------|
| Breathing Bladder | Leather + Reeds | Stale Air — extends breath meter by 60 s |
| Wax-sealed Boots | Iron Greaves + Beeswax | Flooding Seeps — negates movement penalty |
| Timber Braces (consumable) | Oak Planks + Iron Nails | Cave-ins — stabilises a four-tile span |
| Closed Lantern | Iron + Glass Pane | Gas Pockets — prevents ignition |
|Ite-lined Cloak |Ite Ore + Linen | Extreme Heat — halves fire tick rate |

All items would be craftable from resources found one layer above the hazard
they counter, encouraging incremental mining progression.

---

## 5. Damage Pacing — PROPOSAL

- Hazard damage would follow a **ramp curve**: negligible for the first few
  seconds, then accelerating. This rewards quick reaction without instant kills.
- No single environmental tick would exceed 15 % of a baseline health pool.
- Simultaneous hazards (e.g., flooding + stale air) would cap combined tick
  damage at 25 % per interval to prevent unavoidable deaths.

---

## 6. Co-op Rescue — PROPOSAL

- A buried player (cave-in) would enter a **pinned state** lasting up to 90
  seconds, during which party members could clear rubble to free them.
- A submerged player (flooding) could be pulled to an air pocket by an adjacent
  ally using a rope-pull action.
- Rescue actions would grant both players a small shared XP bonus to encourage
  cooperative play over abandonment.

---

## 7. Acceptance Tests — PROPOSAL

| # | Test | Expected Outcome |
|---|------|-----------------|
| AT-1 | Player enters an unventilated Layer 1 pocket without a Breathing Bladder. | Breath meter appears; damage begins after 45 s; exiting the pocket restores normal breathing within 5 s. |
| AT-2 | Player stands in a Layer 2 sealed room for 60 s. | Water rises three steps; movement penalty applies at step 2; submersion damage starts at step 3. |
| AT-3 | Player remains in a four-tile unsupported span in Layer 3. | Dust particles appear at T+0 s; collapse occurs at T+8 s; passage is blocked; health drops by no more than 40 %. |
| AT-4 | Player carries an open lantern into a Layer 4 gas zone. | Green haze visible at five tiles; explosion triggers on entry; three-tile radius damage applied. |
| AT-5 | Player carries a Closed Lantern into the same gas zone. | No explosion; traversal proceeds normally. |
| AT-6 | Player enters Layer 5 without Ite-lined Cloak. | Fire tick every 10 s; each tick ≤ 15 % base HP. |
| AT-7 | Player enters Layer 5 wearing Ite-lined Cloak. | Fire tick every 30 s. |
| AT-8 | Two hazards overlap (flooding + stale air). | Combined tick damage does not exceed 25 % per interval. |
| AT-9 | Ally clears rubble from a pinned player within 90 s. | Pinned player is freed; both receive rescue XP bonus. |
| AT-10 | Pinned player receives no rescue within 90 s. | Player character dies; rubble remains until cleared. |

---

*End of proposal. All items above are recommendations only and do not describe
shipped functionality.*
