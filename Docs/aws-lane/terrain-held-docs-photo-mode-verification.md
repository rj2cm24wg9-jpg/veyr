# Photo-Mode Verification — Terrain & Mining Support

**Lane:** AWS / Supporting  
**Primary lane:** Terrain engine (owns all game code)  
**Scope:** Verify that any photo-mode feature can be layered over the
terrain/mining systems in `web/src/game/data/mining.ts` without mutating
terrain, saves, multiplayer state or boss encounters. Flag exploit and
persistence gaps; mark proposals for primary-lane acceptance.

---

## 1 Relevant Symbols & Data Structures

| Symbol / Type | Path | Why it matters |
|---|---|---|
| `ORES` | `web/src/game/data/mining.ts` | Defines tier, hits, yield, colour per ore — photo mode must never change `hits` or `yield`. |
| `Seam` / `SEAMS` | same | World-positioned ore nodes with `id`, `zone`, `x`, `z`, `face`. Coordinates are authoritative; photo mode must not reposition or spawn seams. |
| `SeamState` (`left`, `resetAt`) | same | Per-seam mutable state (remaining HP, respawn timer). Must be frozen during photo mode. |
| `SEAM_RESPAWN_SECONDS` | same | 150 s respawn. Timer must not tick while photo mode is active. |
| `seamDamage()` | same | Returns damage dealt; must return 0 or be unreachable in photo mode. |
| `seamDrops()` | same | Produces loot tuples; must never execute in photo mode. |
| `Vein` / `VEINS` | same | One-time breakable walls (`v_over_quarry`, `v_king_cellar`, etc.) gated by `tier` and tracked by the codex `broken()` helper. |
| `broken()` | same | Reads the codex's `mg` string array. Photo mode must not append to this array. |
| `veinRefusal()` | same | Gate check; safe to call read-only, but the success path must be blocked. |
| `pickFor()` | same | Read-only lookup into `ITEMS`; safe in photo mode. |
| `zoneBand()` / `mineTierAt()` | same | Read-only queries; safe. |
| `mineCenter()` / `mineWidth()` | same | Pure geometry helpers for the Lanternvein Mine tunnel shape; safe. |

---

## 2 Invariants Photo Mode Must Preserve

1. **No terrain mutation.** `SeamState.left` and `SeamState.resetAt` must
   not change. No seam may be added, removed or relocated.
2. **No save-side-effects.** The codex `mg` array (consumed by `broken()`)
   must not gain entries. No `Vein` may transition to broken.
3. **No loot generation.** `seamDrops()` must be unreachable; no items or
   `coin_crown` values from `VEINS[*].loot` may be granted.
4. **No multiplayer broadcast.** Any seam-hit or vein-break events must be
   suppressed before reaching the network layer.
5. **No boss-encounter triggers.** Zone transitions that photo-mode camera
   movement might cross must not fire encounter logic.
6. **Respawn timers frozen.** `SEAM_RESPAWN_SECONDS` (150 s) countdowns
   must pause; a seam must not silently respawn while the player is in
   photo mode, granting a free re-mine on exit.

---

## 3 Exploit & Persistence Gaps

### 3.1 Seam-state desync (CRITICAL)
If photo mode only suppresses input but the game loop keeps ticking,
`SeamState.resetAt` can expire and `left` can be silently restored.
On exit the player gets a fully-healed seam without waiting.

> **PROPOSAL:** Snapshot every `SeamState` on photo-mode entry; restore
> the snapshot on exit. Primary lane to decide whether to pause the
> world clock instead.

### 3.2 Vein one-shot replay
`VEINS` entries (e.g. `v_mire_vault`, tier 6) are gated by `broken()`.
If photo mode allows the camera to reach a vein position and the
interaction path is not fully severed, a second break could be queued.

> **PROPOSAL:** Disable all interaction raycasts against `Vein` colliders
> while photo mode is active. Do not rely solely on `veinRefusal()`
> returning null — block upstream of the call.

### 3.3 Camera-driven zone loading
`mineCenter()` and `mineWidth()` define the Lanternvein tunnel.
A free camera could fly beyond the tunnel walls or past the deepest
`SEAMS` entry (z ≈ 86, the `ruby` lode) into unloaded terrain.

> **PROPOSAL:** Clamp photo-mode camera to the convex hull of the
> current zone's seam positions plus a margin, or to the tunnel
> geometry derived from `mineCenter(z)` ± `mineWidth(z)`.

### 3.4 Pick-tier information leak
`pickFor(tier)` and `zoneBand(zone)` expose future-tier requirements.
Displaying debug overlays in photo mode could leak progression data.

> **PROPOSAL:** Photo-mode UI must not surface `pickFor()`, `zoneBand()`,
> or `mineTierAt()` results beyond what the player has already
> discovered in normal play.

### 3.5 Multiplayer state bleed
`SEAMS` are documented as "Single-player worlds only" (file header
comment). If photo mode is ever extended to multiplayer, seam and vein
state packets must be suppressed bidirectionally.

> **PROPOSAL:** Gate photo mode behind the same single-player guard that
> `SEAMS` already requires. If multiplayer photo mode ships later,
> require a separate review.

---

## 4 Acceptance Checks

| # | Check | Pass criteria |
|---|---|---|
| A1 | Enter photo mode beside a seam; wait > 150 s; exit. | `SeamState.left` unchanged from entry snapshot. |
| A2 | Enter photo mode; attempt interaction key on any `Vein`. | No call to `broken()` write-path; `mg` array unchanged. |
| A3 | Fly camera through every zone boundary in photo mode. | No boss encounter triggered; no zone-enter side-effects. |
| A4 | Mine a seam to 1 hit remaining; enter photo mode; exit. | `SeamState.left` still 1; `seamDrops()` not called. |
| A5 | Open photo mode in Lanternvein Mine at depth z = 80. | Camera cannot exit tunnel beyond `mineCenter(z)` ± `mineWidth(z)` + margin. |
| A6 | Verify no network packets sent during photo mode. | Packet log empty for seam/vein/loot channels. |
| A7 | Exit photo mode and mine normally. | `seamDamage()` returns expected value; drops granted correctly. |

---

## 5 Transfer Notes for Primary Lane

- All proposals above are marked **PROPOSAL** and require primary-lane
  sign-off before any game-code changes.
- This document references only symbols and data in
  `web/src/game/data/mining.ts`; no coordinates, ids or APIs have been
  invented.
- The supporting lane will update this document if the primary lane
  requests revisions or additional checks.
