# Weather & Erosion Support for Destructible Terrain

Support document for the primary terrain-engine lane.
Grounded in `web/src/game/data/mining.ts`; no game-code edits proposed.

---

## 1. Existing Terrain Primitives (reference)

| Symbol / constant | Location | Relevance |
|---|---|---|
| `ORES` | `mining.ts` | Each ore has a `tier` and `hits` (durability). Erosion must respect these tiers. |
| `Seam` (type) | `mining.ts` | Positioned via `x`, `z`, `face`; erosion geometry must align to seam coordinates. |
| `SEAM_RESPAWN_SECONDS` (150 s) | `mining.ts` | Depleted seams already reset; weather timers must not conflict with this cycle. |
| `SeamState` (`left`, `resetAt`) | `mining.ts` | Tracks remaining hits and respawn clock per seam instance. |
| `seamDamage(ore, pickTier)` | `mining.ts` | Returns 0 when pick tier is too low. Erosion damage should reuse this threshold logic. |
| `mineCenter(z)`, `mineWidth(z)` | `mining.ts` | Procedural tunnel shape for the Lanternvein Mine; collapse rules must read these. |
| `VEINS` / `broken()` | `mining.ts` | One-time destructible walls tracked in the codex. Erosion must never re-seal a broken vein. |
| `veinRefusal(v, pickTier)` | `mining.ts` | Gate check pattern; weather gates should follow the same null-means-allowed convention. |

---

## 2. Rain & Snow Effects on Dug Earth

### 2.1 Surface zones (Overworld, Kingdom, Hunt, Mire, Waste)

- **PROPOSAL:** Introduce a `weatherExposure` flag per `ZoneId`. Rain applies to `over`, `kingdom`, `hunt`, `mire`; snow applies to `waste`.
- Exposed `SeamState` entries (where `left < ORES[ore].hits`) accumulate a *saturation* counter each weather tick.
- When saturation reaches a zone-specific cap, the seam resets early (visual: mud/snow fills the cavity). The reset must still honour `SEAM_RESPAWN_SECONDS` as a minimum floor so the respawn contract is never shortened.

### 2.2 Underground (Mine)

- The Lanternvein Mine (`zone === "mine"`) is sheltered; no direct rain/snow.
- **PROPOSAL:** Drip effect only — cosmetic water particles inside `mineWidth(z)` bounds. No gameplay erosion underground; the procedural width from `mineWidth(z)` stays authoritative.

---

## 3. Collapse & Erosion Rules

### 3.1 Seam erosion

- Erosion acts as virtual `seamDamage()` ticks at weather intervals.
- Effective erosion damage per tick = `seamDamage(ore, weatherTier)` where `weatherTier` is a per-zone constant (PROPOSAL: 2 for rain, 3 for snow).
- Ores whose `tier` exceeds `weatherTier` are immune (mirrors the pick-tier gate in `seamDamage`).
- Erosion never reduces `SeamState.left` below 1; the final hit must always come from a player pick.

### 3.2 Vein walls — absolute protection

- Any `Vein` entry in `VEINS` is exempt from erosion and collapse.
- A vein already opened (`broken(codex, v.id) === true`) must never be re-sealed by weather fill. The `broken()` check is authoritative.

### 3.3 Mine tunnel stability

- **PROPOSAL:** Collapse events may narrow the walkable band but must keep a minimum passable width of `mineWidth(z) * 0.5` so the player is never trapped.
- Collapse debris is cosmetic geometry; it does not create new `Seam` entries or block seams whose `id` already exists in `SEAMS`.
- `mineTierAt(z, span)` should be consulted: collapse intensity scales with the returned tier (higher-tier stretches are harder rock, less collapse).

### 3.4 Player-build fairness guarantee

- Erosion and collapse must never destroy, displace, or obstruct:
  - Broken vein rewards (loot already granted via `VEINS[].loot`).
  - Any player-placed structure (outside mining.ts scope; primary lane defines).
- **PROPOSAL:** A `protectedRadius(x, z): number | null` callback supplied by the build system; erosion skips any cell inside a non-null radius.

---

## 4. Performance Budget

| Metric | Target | Rationale |
|---|---|---|
| Weather tick interval | ≥ 5 s | Aligns with `SEAM_RESPAWN_SECONDS` granularity (150 s / 30 ticks max). |
| Seams evaluated per tick | ≤ `SEAMS.length` (currently 70-ish) | Flat iteration; no spatial index required at this count. |
| Collapse geometry updates | ≤ 4 per tick | Only mine segments within player view distance. |
| Particle budget (rain/drip) | ≤ 200 active | Shader-instanced; no per-particle JS logic. |
| Memory overhead | < 8 KB | One `WeatherState` per seam + one saturation counter. |

- All erosion math reuses existing pure functions (`seamDamage`, `mineWidth`, `mineCenter`, `mineTierAt`). No new heavy computation.

---

## 5. Acceptance Checks

1. **Tier gate respected:** For every ore in `ORES`, confirm `seamDamage(ore, weatherTier) === 0` when `ORES[ore].tier > weatherTier`. No ore erodes above its tier.
2. **Respawn floor:** No seam resets sooner than `SEAM_RESPAWN_SECONDS` after depletion, even under maximum weather saturation.
3. **Vein integrity:** After 1 000 simulated weather ticks, every `VEINS` entry with `broken() === true` remains open; every entry with `broken() === false` remains sealed.
4. **Mine passability:** At every integer `z` from 0 to 90, walkable width after collapse ≥ `mineWidth(z) * 0.5`.
5. **Final-hit rule:** No `SeamState.left` reaches 0 from erosion alone; value floors at 1.
6. **Build protection:** With a mock `protectedRadius` returning 3 at five random positions, no erosion cell inside those radii is modified.
7. **Frame budget:** Weather tick completes in < 1 ms on reference hardware (flat loop over `SEAMS`).
8. **Particle cap:** At peak rain, active particle count ≤ 200.

---

*All items marked PROPOSAL require primary-lane approval before implementation.*
