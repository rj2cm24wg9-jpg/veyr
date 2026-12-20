# Digging Stamina & Tool-Wear Balance Support

> **Lane role**: Supporting (balance analysis & proposals).
> **Primary lane**: Terrain engine — all code changes are theirs.
> **Source of truth**: `web/src/game/data/mining.ts`

---

## 1  Existing Data Anchors

| Symbol / Constant | Location | Relevance |
|---|---|---|
| `ORES` | `mining.ts` | Defines `tier` (2-7), `hits` (3-7), `yield` (1-3), per ore |
| `seamDamage(ore, pickTier)` | `mining.ts` | Returns 0 when `pickTier < tier`; otherwise `min(2, 1 + pickTier - tier)` |
| `seamDrops(ore, pickTier)` | `mining.ts` | Loot table; stone always drops; other ores add a bonus `mat_stone` |
| `SEAM_RESPAWN_SECONDS` | `mining.ts` | Fixed at 150 s — the only existing anti-grind timer |
| `SEAM_REACH` | `mining.ts` | Interaction radius of 3 m |
| `VEINS` / `veinRefusal()` | `mining.ts` | One-time breakable walls gated by `tier`; hard gate, no partial progress |
| `pickFor(tier)` | `mining.ts` | Resolves the cheapest non-soulbound pick for a given tier |
| `zoneBand(zone)` | `mining.ts` | Returns `lo`/`hi` tier and ore list per zone |
| `mineTierAt(z, span)` | `mining.ts` | Highest ore tier within `span` m of depth `z` in the Lanternvein Mine |

---

## 2  Excavation Pace

Each seam already requires `ORES[ore].hits` swings to deplete.
`seamDamage` lets an over-tiered pick deal up to 2 damage per swing, halving the swing count.

| Ore | Tier | Hits | Min-tier pick swings | Over-tier (+1) swings |
|---|---|---|---|---|
| stone | 2 | 3 | 3 | 2 |
| copper / tin | 2 | 4 | 4 | 2 |
| coal / amethyst | 3 | 4-5 | 4-5 | 2-3 |
| iron | 4 | 5 | 5 | 3 |
| blackiron | 6 | 6 | 6 | 3 |
| graveiron | 7 | 7 | 7 | 4 |

**Observation**: swing counts compress quickly with over-tier picks. Stamina costs
should scale with `hits`, not just flat-per-swing, to keep higher ores meaningfully expensive.

---

## 3  PROPOSAL — Stamina Cost per Swing

> Mark: **PROPOSAL**

Suggested formula (for primary lane to implement):

```
staminaCost = baseCost + (ORES[ore].tier - 1) * tierPenalty
```

Recommended starting constants: `baseCost = 4`, `tierPenalty = 2`.

| Ore tier | Cost / swing | Full-seam cost (min-tier pick) |
|---|---|---|
| 2 | 6 | 18-24 |
| 3 | 8 | 32-40 |
| 4 | 10 | 50 |
| 6 | 14 | 84 |
| 7 | 16 | 112 |

This keeps stone/copper casual while making graveiron a serious stamina commitment.

---

## 4  PROPOSAL — Tool-Wear per Swing

> Mark: **PROPOSAL**

Durability loss mirrors `seamDamage` inversion — harder ore wears the pick more:

```
wear = max(1, ORES[ore].tier - pickTier + 2)
```

An at-tier pick takes 2 wear; an over-tier pick takes 1. Under-tier picks already
deal 0 damage (`seamDamage` returns 0), so wear is moot.

---

## 5  PROPOSAL — Anti-Grind Guardrails

> Mark: **PROPOSAL**

| Guardrail | Mechanism | Grounded in |
|---|---|---|
| Respawn cooldown | `SEAM_RESPAWN_SECONDS` (150 s) already exists; no change needed | `mining.ts` constant |
| Zone-tier ceiling | `zoneBand(zone).hi` caps the best ore reachable without travel | `zoneBand()` |
| Depth gating | `mineTierAt(z)` ensures high-tier mine ores require physical depth progress | `mineTierAt()` |
| Vein one-time gates | `VEINS` loot is non-repeatable (`broken()` check); prevents farming | `broken()`, `VEINS` |
| Stamina pool limit | Proposed stamina costs (§3) make continuous mining self-limiting | §3 above |
| Diminishing yield | PROPOSAL: after 3 consecutive seams of the same ore within one `SEAM_RESPAWN_SECONDS` window, halve `yield` until the player mines a different ore or waits | `ORES[ore].yield` |

---

## 6  PROPOSAL — Acceptance Checks

> Mark: **PROPOSAL**

The primary lane should verify the following before shipping any stamina/wear system:

1. **Damage gate preserved** — `seamDamage(ore, pickTier) === 0` still blocks under-tier picks entirely; stamina is never spent on a zero-damage swing.
2. **Vein refusal unchanged** — `veinRefusal(v, pickTier)` returns a non-null message for under-tier picks; no stamina deducted.
3. **Drop parity** — `seamDrops` output unchanged; stamina/wear must not alter loot tables.
4. **Respawn timing** — `SEAM_RESPAWN_SECONDS` remains 150 s; no stamina-based shortcut.
5. **Reach unchanged** — `SEAM_REACH` (3 m) is not widened by any tool or buff.
6. **Pick resolution** — `pickFor(tier)` still returns the cheapest non-soulbound pick; UI hints must use this.
7. **Zone band accuracy** — `zoneBand(zone)` reflects any new ores if added; stamina costs must reference `ORES[ore].tier` dynamically, not hardcoded values.
8. **Mine depth consistency** — `mineTierAt(z)` span default (10 m) unchanged; stamina scaling must not bypass depth gating.
9. **Regression** — all existing `VEINS` entries (`v_over_quarry` through `v_waste_ossuary`) remain breakable at their stated tier with zero stamina-related side effects beyond the proposed cost.

---

## 7  Open Questions for Primary Lane

- Should stamina regenerate passively or require consumables? (Affects anti-grind ceiling.)
- Is tool wear per-swing or per-seam? Per-swing is proposed above; per-seam simplifies but weakens the tier incentive.
- Should `SEAM_RESPAWN_SECONDS` vary by ore tier? Currently flat at 150 s.

---

*Document prepared for transfer. No game code modified.*
