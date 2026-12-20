# Cave Fauna Ecology — Support Document

> **Lane:** AWS / Support  
> **Audience:** Primary terrain-engine lane  
> **Source of truth:** `web/src/game/data/mining.ts`  
> **Status:** Transfer-ready — all proposals marked **PROPOSAL**

---

## 1. Existing Cave Geometry Grounding

The Lanternvein Mine already exposes two helpers that define its shape at any
depth `z`:

| Symbol | File | Purpose |
|---|---|---|
| `mineCenter(z)` | `mining.ts` | Horizontal centre of the tunnel |
| `mineWidth(z)` | `mining.ts` | Half-width of the passable corridor |

Together they give a continuous tube whose cross-section varies sinusoidally.
`mineTierAt(z, span)` returns the highest ore tier worked within `span` metres
of depth `z`, or `null` in a dead stretch — a ready-made difficulty gradient.

---

## 2. Depth Bands for Fauna

Ore tiers already partition the mine into escalating bands (see `ORES` tier
values and the `lode()` calls in `SEAMS`). Fauna should mirror these bands:

| Ore tier range | Approximate depth band | Fauna class (PROPOSAL) |
|---|---|---|
| 2 (stone / copper / tin) | z ≈ 8 – 26 | Ambient — bats, cave beetles |
| 3 (coal / amethyst) | z ≈ 28 – 47 | Nuisance — spore moths, blind rats |
| 4 (iron / silver / gold) | z ≈ 43 – 69 | Territorial — cave spiders, rock crabs |
| 6 (blackiron / sapphire / ruby) | z ≈ 62 – 86 | Predatory — tunnel wyrms |
| 7 (graveiron) | z ≈ 74 – 86 | Elite — bone crawlers |

Depth values are derived from the `z` coordinates already present in the `lode`
entries of `SEAMS`; no new coordinates are invented.

---

## 3. Spawn / Despawn Rules

### 3.1 Spawn Eligibility (PROPOSAL)

A fauna spawn point is valid when **all** of the following hold:

1. The point lies inside the mine corridor: distance from `mineCenter(z)` is
   less than `mineWidth(z) - 1.0` (keeps creatures off the walls).
2. `mineTierAt(z)` is non-null — dead stretches stay empty.
3. Light level at the point is below a darkness threshold (primary lane to
   define). Seam mining activity and player lanterns suppress spawns.
4. No player is within `SEAM_REACH` (3 m, from `mining.ts`) of the candidate
   point — prevents pop-in on top of a miner.

### 3.2 Despawn (PROPOSAL)

- Creatures despawn when a player moves more than `2 × span` (default span =
  10 m per `mineTierAt`) away, matching the existing query radius.
- Creatures also despawn immediately if the corridor light level rises above
  the darkness threshold (torch placed, seam broken open).

### 3.3 Respawn Cadence (PROPOSAL)

- Re-use the existing `SEAM_RESPAWN_SECONDS` (150 s) as the base cooldown
  between fauna waves in a band, keeping one shared timer constant.

---

## 4. Non-Griefing Behaviour (PROPOSAL)

Cave fauna must **never** destroy player progress:

| Rule | Rationale |
|---|---|
| Fauna cannot damage or reset `SeamState` | `SeamState.left` / `resetAt` belong to the mining system only. |
| Fauna cannot break `Vein` walls | `broken()` and `veinRefusal()` are player-pick interactions. |
| Fauna flee from active mining (pick swing within `SEAM_REACH`) | Prevents stun-lock while the player mines. |
| Ambient-class fauna deal zero damage | Bats and beetles are atmosphere, not threats. |
| Territorial+ fauna telegraph attacks ≥ 1 s | Gives the player time to stop mining and react. |

---

## 5. Acceptance Checks

| # | Check | Grounded in |
|---|---|---|
| 1 | No fauna spawns where `mineTierAt(z)` returns `null`. | `mineTierAt` in `mining.ts` |
| 2 | Fauna class at depth `z` matches the tier returned by `mineTierAt(z)`. | `ORES` tier values |
| 3 | Spawn points satisfy corridor bounds (`mineCenter`, `mineWidth`). | Geometry helpers |
| 4 | No spawn within `SEAM_REACH` (3 m) of any player. | `SEAM_REACH` constant |
| 5 | Despawn fires when player exceeds `2 × span` distance. | `mineTierAt` span default |
| 6 | `SeamState` and `broken()` state are unchanged after any fauna interaction. | `SeamState`, `broken()` |
| 7 | Ambient fauna deal zero damage; territorial+ telegraph ≥ 1 s. | Non-griefing rules above |
| 8 | Respawn cooldown equals `SEAM_RESPAWN_SECONDS` (150 s). | `SEAM_RESPAWN_SECONDS` |
| 9 | Light increase causes immediate despawn. | Darkness threshold rule |
| 10 | Pick swing within `SEAM_REACH` triggers fauna flee. | `SEAM_REACH` constant |

---

## 6. Open Questions for Primary Lane

1. What is the canonical light-level type and threshold for "darkness"?
2. Should `mineWidth` margin (currently proposed as 1.0 m) be configurable?
3. Are player-dug side tunnels tracked with the same `mineCenter`/`mineWidth`
   helpers, or will a separate spatial index be needed?
4. Should elite fauna (tier 7) gate behind `broken()` state of
   `v_waste_ossuary`, tying their appearance to endgame progression?

---

*End of document — 0 game-code edits, 0 invented coordinates or ids.*
