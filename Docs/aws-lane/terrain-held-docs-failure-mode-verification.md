# Terrain / Mining Support — Failure-Mode Verification

> **Lane:** AWS-support (terrain-held docs)
> **Primary owner:** Terrain-engine lane — this document proposes no code changes.
> **Source of truth:** `web/src/game/data/mining.ts` (read-only reference)

---

## 1  Purpose

Verify that every foreseeable failure mode in terrain-adjacent mining
interactions has (or lacks) a **defined, player-visible outcome**. Where a
gap exists, flag it as a **PROPOSAL** for the primary lane to accept or
reject.

---

## 2  Failure Modes Examined

### 2.1  Interrupted Excavation (Seam)

**Scenario:** Player begins hitting a seam (`ORES` entry, e.g. `copper`,
`hits: 4`) but leaves reach (`SEAM_REACH = 3`) or is knocked back before
all hits land.

**Current coverage:**
- `SeamState` (`{ left: number; resetAt: number }`) tracks remaining HP.
- `SEAM_RESPAWN_SECONDS = 150` implies a timer resets the seam.

**Gap:** No symbol in the data file defines what happens to *partial*
progress when the player walks away mid-swing. If `resetAt` is only set on
full depletion, a half-mined seam could stay damaged indefinitely.

> **PROPOSAL FM-1:** Primary lane to confirm that `SeamState.resetAt` is
> written on *first hit* (not only on depletion) so partial progress
> expires after `SEAM_RESPAWN_SECONDS`. Player-visible outcome: seam
> visually regenerates; a brief HUD line such as "The rock settles back"
> is recommended.

**Acceptance check:** Unit test — hit a seam once, advance clock by 150 s,
assert `left` equals the ore's full `hits` value.

---

### 2.2  Full Inventory on Loot

**Scenario:** `seamDrops()` returns items (e.g. `[["mat_copper", 3],
["mat_stone", 1]]`) but the player's inventory is full.

**Current coverage:** `seamDrops` computes the drop list; it does not
reference an inventory cap or overflow path.

**Gap:** No player-visible refusal or ground-drop is defined in the data
layer.

> **PROPOSAL FM-2:** Primary lane to ensure the terrain/inventory bridge
> either (a) refuses the final swing with a HUD message ("Inventory full —
> make room first") or (b) spawns a ground pickup at the seam's `x, z`.
> Whichever path is chosen, `seamDrops` return value must not be silently
> discarded.

**Acceptance check:** Integration test — fill inventory, mine a seam to
zero `left`, assert no items are lost and a player-visible message fires.

---

### 2.3  Protected-Area / Tier Refusal

**Scenario:** Player swings a pick at a `Vein` whose `tier` exceeds the
pick's tier, or at ore whose `ORES[ore].tier` is too high.

**Current coverage:**
- `veinRefusal()` returns a descriptive string when `pickTier < v.tier`
  (two variants: no pick at all vs. weak pick). This is a **defined
  player-visible outcome** — no gap.
- `seamDamage()` returns `0` when `pickTier < ORES[ore].tier`, signalling
  the swing is ineffective.

**Gap:** `seamDamage` returning `0` is a silent no-op; no companion
message is defined for seam-tier refusal the way `veinRefusal` covers
veins.

> **PROPOSAL FM-3:** Primary lane to add a player-visible feedback path
> when `seamDamage` returns `0` — e.g. reuse the phrasing pattern from
> `veinRefusal`: "Your pick skates off the {ore}. You need {pickFor(tier)}
> or better." `pickFor()` already resolves the appropriate tool name.

**Acceptance check:** Swing a tier-2 pick at a `blackiron` seam
(`tier: 6`); assert a HUD string appears and no `SeamState` mutation
occurs.

---

### 2.4  Chunk / Seam Boundary Errors

**Scenario:** A seam's world position (`x, z`) falls exactly on a terrain
chunk boundary, or the procedural mine centre (`mineCenter`, `mineWidth`)
places a lode seam outside the walkable corridor.

**Current coverage:**
- `lode()` computes `x = mineCenter(z) + side * (mineWidth(z) - 1.65)`.
  The 1.65 m inset is a fixed margin; it does not validate against actual
  terrain collision.
- Surface seams in `SEAMS` use hand-placed coordinates per zone; no
  runtime bounds check is referenced.

**Gap:** If terrain generation shifts (new heightmap, chunk-size change),
seams could embed inside walls or float in air. No validation pass is
defined.

> **PROPOSAL FM-4:** Primary lane to add a dev-time assertion (not
> shipped) that, for every `Seam` in `SEAMS`, the position is walkable
> and within `SEAM_REACH` of a navigable tile. For mine seams, assert
> `|x - mineCenter(z)| < mineWidth(z)`.

**Acceptance check:** Run assertion over the full `SEAMS` array; zero
failures on current data. CI breaks if a future coordinate edit violates
the invariant.

---

## 3  Summary Matrix

| ID | Failure Mode | Defined Outcome? | Proposal |
|----|---|---|---|
| FM-1 | Interrupted excavation | Partial — timer exists, trigger unclear | PROPOSAL FM-1 |
| FM-2 | Full inventory on drop | **No** — silent discard possible | PROPOSAL FM-2 |
| FM-3 | Seam tier refusal | **No** — `seamDamage` returns 0 silently | PROPOSAL FM-3 |
| FM-3b | Vein tier refusal | **Yes** — `veinRefusal()` string | None |
| FM-4 | Chunk / seam boundary | **No** — no validation pass | PROPOSAL FM-4 |

---

## 4  Transfer Notes for Primary Lane

- All proposals are **PROPOSAL**-tagged; none modify game code.
- Cited symbols: `SeamState`, `SEAM_RESPAWN_SECONDS`, `seamDamage`,
  `seamDrops`, `veinRefusal`, `pickFor`, `mineCenter`, `mineWidth`,
  `SEAM_REACH`, `SEAMS`, `ORES` — all from `web/src/game/data/mining.ts`.
- No coordinates, IDs, or APIs have been invented.
- Each proposal includes a concrete acceptance check the primary lane can
  convert directly into a test case.
