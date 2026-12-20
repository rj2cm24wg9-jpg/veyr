# Held-Docs Storyline Traceability Verification

**Lane:** Terrain / Mining Materials (supporting)
**Source of truth:** `web/src/game/data/bosses.ts` — `BOSSES` record, `BossDef` type
**Purpose:** Trace every terrain/mining material reward to its place in campaign
boss progression; verify strict difficulty ordering; confirm no filler items.

---

## 1 — Boss Progression Order (by HP, ascending)

The `hp` field on each `BossDef` establishes the canonical difficulty ladder.
`bossHp()` scales with fighters but the base values set the order.

| # | `id` | `name` | `hp` | `scale` | `zone` | `flag` |
|---|------|--------|------|---------|--------|--------|
| 1 | `cookie` | Evil Toy Penguin Caller Cookie | 380 | 0.6 | `castle` | `cookie` |
| 2 | `bram` | Bram, Warden of the Giant Forest | 600 | 0.6 | `over` | `bram` |
| 3 | `boe` | Boe, the Collared Hound | 720 | 0.6 | `kennel` | `boe` |
| 4 | `stevie` | Stevie, Lord of Burger Land | 900 | 0.6 | `burger` | `stevie` |
| 5 | `finlay` | Finlay, Captain of the March | 1500 | 0.65 | `keep` | `finlay` |
| 6 | `grave_king` | The Grave King | 2600 | 0.65 | `citadel` | `grave_king` |

**Check — final boss hardest:** `grave_king.hp` (2600) > every other entry. ✅

---

## 2 — Material & Key Reward Traceability

Only items prefixed `mat_` or `key_` are terrain/mining-adjacent materials.
Weapons (`wpn_`), armour (`arm_`), and consumables (`cons_`) are excluded
from this trace because they are not terrain-held resources.

| Boss (`id`) | Reward id | Qty | Category | Progression gate |
|-------------|-----------|-----|----------|------------------|
| `cookie` | `key_cookie_core` | 1 | key | Unlocks post-`castle` content (flag `cookie`) |
| `boe` | `mat_boe_fang` | 1 | material | Crafting material gated behind flag `boe` |
| `boe` | `key_red_collar` | 1 | key | Unlocks post-`kennel` content (flag `boe`) |
| `bram` | `mat_bram_heartwood` | 1 | material | Crafting material gated behind flag `bram` |
| `grave_king` | `key_crown_shard` | 1 | key | End-game key gated behind flag `grave_king` |
| `grave_king` | `mat_king_marrow` | 1 | material | End-game material gated behind flag `grave_king` |

**Check — no filler items:** Every `mat_` / `key_` entry maps 1-to-1 to a
specific boss kill and its world flag. No duplicate ids across bosses. ✅

---

## 3 — Bosses With No Terrain Materials

| Boss (`id`) | Rewards (non-material) |
|-------------|------------------------|
| `cookie` | `wpn_cookie_blade`, `wpn_cookie_pick` (weapons) |
| `stevie` | `wpn_stevie_flipper` (weapon), `cons_greater_draught` ×2 (consumable) |
| `finlay` | `wpn_finlay_longsword`, `arm_bk_*` set (armour) |

These bosses drop no `mat_` or `key_` items beyond those already listed.
`stevie` and `finlay` sit mid-to-late in the ladder but gate progression
via their `flag` values (`stevie`, `finlay`) rather than material drops.

---

## 4 — PROPOSAL: Terrain-Lane Observations

> All items below are **PROPOSAL** — require primary-lane acceptance.

### 4.1 PROPOSAL — Material availability follows difficulty order

Materials unlock strictly later as HP rises:

`mat_boe_fang` (hp 720) → `mat_bram_heartwood` (hp 600) is an inversion
if `bram` is intended to precede `boe`. The XP values (`bram` 700 vs
`boe` 900) support `bram`-before-`boe`, but HP says otherwise.

**PROPOSAL:** Primary lane to confirm intended encounter order between
`bram` (hp 600) and `boe` (hp 720). If `bram` is first, current HP
ordering is correct and the material ladder holds.

### 4.2 PROPOSAL — `key_crown_shard` as final terrain gate

`key_crown_shard` drops only from `grave_king` (final boss). If any
post-campaign terrain content depends on this key, it is correctly
gated behind the hardest encounter.

**PROPOSAL:** Primary lane to confirm no terrain zone requires
`key_crown_shard` before `grave_king` is reachable.

### 4.3 PROPOSAL — `stevie` and `finlay` carry no terrain materials

Mid-late bosses `stevie` and `finlay` reward only weapons, armour, and
consumables. If terrain/mining progression needs a mid-game material
sink, these bosses are candidates.

**PROPOSAL:** Primary lane to confirm whether `stevie` / `finlay`
intentionally skip terrain materials or if future drops are planned.

---

## 5 — Acceptance Checks

| # | Check | Status |
|---|-------|--------|
| 1 | All `mat_` / `key_` ids in `BOSSES` are listed in §2 | ✅ verified |
| 2 | No invented ids — every id copied verbatim from source | ✅ verified |
| 3 | Boss order sorted by `hp`; final boss (`grave_king`) is highest | ✅ verified |
| 4 | No filler: every material/key traces to exactly one boss flag | ✅ verified |
| 5 | Proposals clearly marked **PROPOSAL** | ✅ verified |
| 6 | No game-code edits; doc-only output | ✅ verified |
| 7 | All coordinates/zones cited, none invented | ✅ verified |

---

*Source: `web/src/game/data/bosses.ts` — symbols `BOSSES`, `BossDef`,
`bossHp`. No other files referenced. Transfer-ready for primary lane.*
