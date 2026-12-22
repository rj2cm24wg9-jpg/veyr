# Terrain-Mining UI Audit

> Transfer doc for the primary implementation lane.
> All citations reference read-only source; no game code was modified.

---

## 1 — Existing Behaviour (what the code already provides)

### 1.1 Seam data model
| Symbol | File | Role |
|---|---|---|
| `ORES` | `web/src/game/data/mining.ts` | 12 ore types, each with `tier`, `hits`, `item`, `yield`, `color` |
| `SEAMS` | `web/src/game/data/mining.ts` | Flat list of `Seam` records (`id`, `ore`, `zone`, `x`, `z`, `face`) placed via `seamField` / `lode` helpers |
| `SeamState` | `web/src/game/data/mining.ts` | Per-seam runtime state: `left` (remaining hits) and `resetAt` (epoch) |
| `SEAM_RESPAWN_SECONDS` | `web/src/game/data/mining.ts` | Constant `150` — respawn timer after depletion |
| `SEAM_REACH` | `web/src/game/data/mining.ts` | Constant `3` — interaction radius in world units |

### 1.2 Damage & tool gating
| Symbol | File | Notes |
|---|---|---|
| `seamDamage(ore, pickTier)` | `web/src/game/data/mining.ts` | Returns `0` when `pickTier < ORES[ore].tier`; otherwise `min(2, 1 + pickTier - tier)` — i.e. higher-tier picks deal 2 damage per swing |
| `seamDrops(ore, pickTier)` | `web/src/game/data/mining.ts` | Returns `[]` when damage is 0; otherwise `[item, yield]` plus `["mat_stone", 1]` for non-stone ores |
| `pickFor(tier)` | `web/src/game/data/mining.ts` | Resolves the lowest-tier craftable/buyable pick for a given ore tier (prefers non-soulbound) |

### 1.3 Vein gates (rockfall walls)
| Symbol | File | Notes |
|---|---|---|
| `VEINS` | `web/src/game/data/mining.ts` | 5 `Vein` records with `tier`, `needs` (human-readable pick name), `loot` table, `text` flavour |
| `veinRefusal(v, pickTier)` | `web/src/game/data/mining.ts` | Returns a refusal string when pick is too weak, or `null` on success. Two variants: no pick at all vs. wrong pick |
| `broken(mg, id)` | `web/src/game/data/mining.ts` | Checks codex array for already-broken walls |

### 1.4 Visual presentation
| Detail | File | Reference |
|---|---|---|
| Two instanced meshes per zone (loose rocks `face=false`, tall deposits `face=true`) | `web/src/game/world/mining.ts` → `seamNodes()` | Mesh names `"mining-rocks"` / `"mining-rock-faces"` |
| Per-instance `aCrack` attribute drives a procedural crack/fissure shader | `seamNodes()` shader in `mat.onBeforeCompile` | Crack widens with `1 - left / data.hits`; three fissure layers gated at 0.45 and 0.65 thresholds |
| `showDamage(left)` callback | `seamNodes()` | Rescales instance: upright when `left > 0`, flattened rubble when depleted; updates `aCrack` + instance matrix |
| Collision circles registered via `col.circle()` | `seamNodes()` | Radius 1.35 (face) / 1.0 (loose); disabled when `shown <= 0` |
| Ore colour set per instance via `mesh.setColorAt()` using `ORES[ore].color` | `seamNodes()` | Stripe/fleck pattern in fragment shader mixes ore colour into rock base |

### 1.5 Node integration
| Detail | File | Reference |
|---|---|---|
| `SeamNode` type | `web/src/game/world/nodes.ts` | Extends common `NodeSpot` with `kind: Ore`, `seam: Seam`, `showDamage` |
| `zoneNodes()` appends `seamNodes()` output | `web/src/game/world/nodes.ts` | Seams are returned alongside gather/tree nodes for unified scene list |
| `zoneBand(zone)` / `mineTierAt(z)` | `web/src/game/data/mining.ts` | Query helpers for tier range per zone or mine depth |

---

## 2 — Gaps: What the Excavation UI Still Needs

### 2.1 Aim / target feedback
- **Proximity highlight.** `SEAM_REACH` (3 units) defines the interaction radius, but no visual indicator (outline, glow, cursor change) signals that a seam is in range.
- **Targeted-seam HUD.** No tooltip or nameplate shows the ore type, remaining hits, or required pick tier when the player faces a seam.
- **Vein gate prompt.** `veinRefusal()` returns a string, but there is no in-world or HUD element to display it before the player swings.

### 2.2 Material yield feedback
- **Drop popup / floating text.** `seamDrops()` returns `[item, quantity]` pairs, but no UI element renders the reward on screen after a successful hit or depletion.
- **Inventory delta.** No toast or badge currently communicates that items were added to the player's inventory.
- **Bonus-damage indicator.** When `seamDamage` returns 2 (over-tiered pick), there is no visual distinction from a 1-damage hit.

### 2.3 Tool gating messages
- **"Pick too weak" feedback.** `seamDamage` returns 0 for under-tiered picks; the UI needs a bounce/shake or text message (could reuse the pattern from `veinRefusal`).
- **"No pick equipped" state.** Needs a distinct message when the player has no pick at all (parallel to `veinRefusal`'s no-pick branch).
- **Pick suggestion.** `pickFor(tier)` is available to recommend the correct tool; this should surface in the gating message.

### 2.4 Respawn & state
- **Respawn timer display.** `SEAM_RESPAWN_SECONDS` (150 s) governs regrowth; depleted seams (`showDamage(0)`) have no countdown or "exhausted" label.
- **Crack progress bar.** The shader-driven `aCrack` is purely visual; a discrete HP bar or hit-counter overlay would aid readability, especially on mobile.

### 2.5 Mobile / touch controls
- **Tap-to-mine target area.** Seam collision circles (radius 1.0–1.35) are small; touch targets may need a larger invisible hit-test or an explicit "Mine" action button when in range.
- **Action button placement.** No dedicated on-screen button exists for the mining swing; needs integration with whatever virtual-joystick / action-bar layout the primary lane defines.
- **Long-press vs. tap.** Decide whether repeated taps or a hold-to-mine interaction drives successive hits (each reducing `left` via `showDamage`).

---

## 3 — Summary for Primary Lane

| Category | Data already in code | UI work required |
|---|---|---|
| Range check | `SEAM_REACH = 3` | Proximity indicator, target lock |
| Damage calc | `seamDamage()`, `seamDrops()` | Floating loot text, bonus-damage flash |
| Tool gating | `seamDamage() → 0`, `veinRefusal()`, `pickFor()` | HUD refusal messages, pick suggestion |
| Visual state | `showDamage()`, `aCrack` shader | HP bar overlay, respawn timer |
| Vein walls | `VEINS`, `broken()`, `veinRefusal()` | Pre-swing prompt, post-break loot screen |
| Mobile | Collision circles via `col.circle()` | Touch targets, action button, hold-vs-tap policy |

All data-layer symbols cited above are stable and read-only for this lane. UI elements should consume them without modification.
