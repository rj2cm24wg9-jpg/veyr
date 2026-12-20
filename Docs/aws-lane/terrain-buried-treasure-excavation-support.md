# Buried Treasure Excavation Support

Support document for the primary terrain lane.
Covers hidden caches discovered by digging, clue trails, one-time reward safeguards, co-op fairness, and acceptance checks.

Source reference: `web/src/game/data/mining.ts`

---

## 1. Existing Patterns to Build On

### 1.1 Veins as One-Time Caches

The `VEINS` array already models one-time hidden rewards behind breakable walls.
Each `Vein` carries a `tier`, a `loot` table of `[string, number][]` pairs, a human-readable `needs` string, and descriptive `text`.
The `broken()` helper checks a string array (the player's codex, referred to as `mg`) to decide whether a vein has already been opened.
`veinRefusal()` gates access by comparing `pickTier` to `v.tier`.

### 1.2 Seam Infrastructure

`Seam` entries define mineable nodes with `zone`, positional fields (`x`, `z`, `face`), and an `ore` key into `ORES`.
`SeamState` tracks remaining hits (`left`) and a `resetAt` timestamp driven by `SEAM_RESPAWN_SECONDS` (150 s).
`seamDamage()` returns 0 when the pick tier is too low, preventing progress.
`seamDrops()` computes deterministic yields from `ORES[ore].yield`.

### 1.3 Tier Gating

`pickFor(tier)` resolves the lowest-tier, non-soulbound pick that can break a given ore tier.
`zoneBand()` summarises the tier range of seams in a zone via the `Band` type.
`mineTierAt()` scans seams near a depth to report the working tier.

---

## 2. Buried Cache Design (PROPOSAL)

### 2.1 Cache Data Shape

PROPOSAL — Define a `Cache` type extending the `Find` pattern used by `Vein`:

- `kind: "cache"` (distinguishes from `"vein"`).
- `tier` — minimum pick tier required, reusing the same scale as `ORES[ore].tier`.
- `loot: [string, number][]` — deterministic drops, same shape as `Vein.loot`.
- `needs` — human-readable tool hint, same convention as `Vein.needs`.
- `text` — discovery flavour text.
- `clueChain?: string` — optional id linking to the clue trail (see §3).

No new coordinates or ids are invented here; the primary lane assigns those when placing caches in terrain.

### 2.2 Excavation Flow

1. Player approaches a terrain patch flagged as diggable (terrain lane owns visual cues).
2. System calls the equivalent of `veinRefusal(cache, pickTier)` to gate access.
3. On success, `seamDamage()` logic determines hit count; `ORES`-style `hits` field controls durability.
4. On depletion, loot is granted per the `loot` array and the cache id is appended to the codex (`mg`), mirroring `broken()`.

### 2.3 Terrain Integration Points

The terrain lane controls surface marks (disturbed earth, cracks). This lane needs:

- A query: "is this cache already `broken(mg, id)`?" — already supported.
- A callback: "cache depleted" — to persist the id into `mg`.

---

## 3. Clue Trails Without Fetch Quests (PROPOSAL)

PROPOSAL — Clue trails are ordered sequences of environmental hints, not inventory items.

- Each clue is a terrain-placed readable (sign, carving, journal page) that references the next clue's zone via `ZoneId`.
- The final clue reveals the cache location; no item hand-in is required.
- Progress is tracked in the codex (`mg`) by recording each clue id through `broken()`.
- `zoneBand()` can inform clue placement: a clue in a zone with `Band.hi` of tier N naturally leads toward a tier-N cache.

This avoids fetch-quest loops: the player reads, travels, reads again, then digs.

---

## 4. Safeguards Against Missing or Destroying One-Time Rewards

### 4.1 Deterministic Loot

`Vein.loot` is a fixed `[string, number][]` array — no RNG. Caches should follow the same pattern so the reward is predictable and auditable.

### 4.2 Grant-Before-Mark

PROPOSAL — Loot must be confirmed in the player's inventory *before* the cache id is written to `mg` via `broken()`. If the grant fails (full inventory, disconnect), the cache remains unbroken and can be retried.

### 4.3 Codex as Source of Truth

`broken(mg, id)` is the sole check. Because `mg` is persisted with the codex on-device (as noted in the module doc comment for mining gates), a cache cannot be accidentally re-broken or silently lost — it is either in `mg` or not.

### 4.4 Tier Floor Prevents Premature Destruction

`veinRefusal()` returns a non-null message when `pickTier < v.tier`. The same guard applied to caches ensures a player cannot crack a cache before they have the intended tool, preserving progression pacing.

---

## 5. Co-op Fairness (PROPOSAL)

The module header notes "Single-player worlds only; the walls broken are kept with the codex on this device."

PROPOSAL — If co-op is added:

- Each player maintains their own `mg` array; `broken()` is evaluated per-player.
- Cache loot is instanced: every eligible player in range receives the full `loot` array independently.
- `veinRefusal()` is checked per-player so a high-tier partner cannot bypass the gate for a low-tier one.
- Clue trail progress (`mg` entries for clue ids) is likewise per-player; reading a clue grants it only to the reader.

This keeps the existing on-device codex model intact and avoids shared-state conflicts.

---

## 6. Acceptance Checks

| # | Check | Grounded In |
|---|-------|-------------|
| 1 | Cache with `tier` ≤ player `pickTier` can be excavated | `veinRefusal()` returns `null` |
| 2 | Cache with `tier` > player `pickTier` shows refusal text | `veinRefusal()` returns message string |
| 3 | Completed cache id appears in `mg` | `broken(mg, id)` returns `true` |
| 4 | Re-visiting a broken cache yields no loot | `broken()` gate prevents repeat |
| 5 | Loot quantities match `loot` array exactly | Deterministic `[string, number][]` |
| 6 | Clue trail entries recorded in `mg` independently of cache | `broken()` per clue id |
| 7 | Inventory-full scenario leaves cache unbroken | Grant-before-mark rule (§4.2) |
| 8 | `pickFor(tier)` resolves correct tool hint for cache tier | Existing helper in module |
| 9 | `zoneBand()` reports cache zone's tier range correctly | Existing helper in module |
| 10 | Co-op: each player's `mg` is independent | Per-player `broken()` evaluation |

---

## 7. Open Questions for Primary Lane

1. Should cache hit counts follow `ORES[ore].hits` or use a separate durability field?
2. Are terrain visual cues (disturbed earth) toggled by the same `broken()` query, or does the terrain lane maintain its own flag?
3. Should clue readables reuse the `Find` type or get a dedicated `Clue` type?

---

*End of document. All items marked PROPOSAL require primary-lane review before implementation.*
