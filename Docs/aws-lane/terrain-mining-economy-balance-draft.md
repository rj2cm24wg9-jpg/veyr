# Terrain Mining Economy — Balance Draft

> **⚠️ PROPOSAL — NOT IMPLEMENTED ⚠️**
> All numbers below are **draft proposals** subject to playtesting.
> **Devin owns implementation.** This document is design-intent only.

---

## 1. Resource Tiers

| Tier | Resource        | Rarity   | Terrain Biome     | Notes (draft)                  |
|------|-----------------|----------|--------------------|--------------------------------|
| T1   | Stone / Dirt    | Common   | Plains, Forest     | Starter resource, near-infinite|
| T2   | Copper Ore      | Common   | Hills, Caves       | First metal gate               |
| T3   | Iron Ore        | Uncommon | Mountains, Caves   | Mid-game backbone              |
| T4   | Silver Ore      | Rare     | Deep Caves         | Crafting catalyst              |
| T5   | Mythril Crystal | Epic     | Volcanic, Abyss    | End-game, limited veins        |

## 2. Yield Per Tier (draft)

| Tier | Base Yield / Swing | Crit Chance | Crit Multiplier | Effective Yield / Min |
|------|--------------------|-------------|-----------------|----------------------|
| T1   | 3 units            | 10%         | 1.5×            | ~54                  |
| T2   | 2 units            | 8%          | 1.5×            | ~35                  |
| T3   | 1 unit             | 6%          | 2.0×            | ~18                  |
| T4   | 1 unit             | 4%          | 2.0×            | ~17                  |
| T5   | 1 unit             | 2%          | 3.0×            | ~16                  |

*Swing cadence: 1.0 s base, reduced by tool tier (see §3).*

## 3. Tool Progression & Time-to-Upgrade

| Tool Tier | Crafting Cost (draft)          | Swing Speed | Mining Tier Access | Est. Time-to-Craft |
|-----------|--------------------------------|-------------|--------------------|---------------------|
| Wood      | 10 T1                          | 1.0 s       | T1                 | 0 min (starter)     |
| Copper    | 20 T1 + 12 T2                  | 0.9 s       | T1–T2              | ~8 min              |
| Iron      | 15 T2 + 20 T3                  | 0.8 s       | T1–T3              | ~25 min             |
| Silver    | 10 T3 + 8 T4                   | 0.7 s       | T1–T4              | ~55 min             |
| Mythril   | 10 T4 + 5 T5 + 30 T3           | 0.6 s       | T1–T5              | ~120 min            |

*Times assume solo play, no trading. All values draft.*

## 4. Sink / Source Balance

### 4a. Sources (inflow)

| Source            | Rate Category | Notes (draft)                        |
|-------------------|---------------|--------------------------------------|
| Terrain mining    | Primary       | Player-driven, per yield table above |
| Quest rewards     | Secondary     | Capped per quest; one-time           |
| Mob drops         | Tertiary      | Low volume, randomized               |
| Event bonuses     | Spike         | Time-limited, monitored              |

### 4b. Sinks (outflow)

| Sink              | Rate Category | Notes (draft)                        |
|-------------------|---------------|--------------------------------------|
| Tool crafting     | Primary       | Permanent consumption                |
| Tool repair       | Recurring     | 15% of craft cost per repair (draft) |
| Building / base   | Large         | Encourages T1–T3 stockpiling         |
| Upgrade fees      | Gate          | NPC fee: flat 5 T(n-1) per tier-up   |
| Consumable craft  | Recurring     | Potions, torches, etc.               |

### 4c. Target Ratios (draft)

| Metric                         | Target        |
|--------------------------------|---------------|
| Source-to-sink ratio (session) | 1.2 : 1       |
| Surplus drift per hour         | ≤ +10% of inv |
| Repair drain vs. income        | ~20%          |

## 5. Anti-Grind Checks

- [ ] **Diminishing returns**: After 30 min continuous mining in one vein, yield drops 50% (draft).
- [ ] **Vein depletion**: Each vein has a finite HP (draft: 50–200 swings by tier). Respawn timer: 5–15 min.
- [ ] **Fatigue soft-cap**: After 60 min total mining per session, swing speed penalty +20% (draft). Resets on logout or non-mining activity for 10 min.
- [ ] **Tier gating**: Cannot mine tier N+2 with tier N tool — yields 0 and shows warning.
- [ ] **AFK detection**: No yield if no positional input change over 10 swings.
- [ ] **Daily bonus curve**: First 15 min of daily mining grants 1.25× yield; flattens after.

## 6. Playtest Metrics to Track

| # | Metric                              | Target Range (draft)  | Alert Threshold       |
|---|-------------------------------------|-----------------------|-----------------------|
| 1 | Median time-to-T2-tool              | 6–10 min              | < 4 min or > 15 min  |
| 2 | Median time-to-T3-tool              | 20–30 min             | < 15 min or > 45 min |
| 3 | Median time-to-T5-tool              | 100–140 min           | < 70 min or > 180 min|
| 4 | Session resource surplus (%)        | 10–25%                | > 40%                |
| 5 | Repair cost as % of session income  | 15–25%                | < 5% or > 40%        |
| 6 | Vein respawn wait (avg idle sec)    | < 20 s                | > 45 s               |
| 7 | Players hitting fatigue cap / day   | < 15%                 | > 30%                |
| 8 | AFK-kick rate                       | < 2%                  | > 5%                 |
| 9 | T5 resource in circulation (server) | Slow linear growth    | Exponential spike     |
|10 | Player-reported "grind feel" (1–5)  | ≥ 3.5                 | < 2.5                |

## 7. Open Questions

- [ ] Should repair costs scale with tool wear level or stay flat?
- [ ] Is 50% diminishing return too harsh? Test 30% variant.
- [ ] Multi-player vein sharing: split yield or duplicate?
- [ ] Event bonus magnitude — cap at 1.5× or allow 2×?
- [ ] T5 scarcity: fixed world veins vs. procedural respawn?

---

*All values are draft proposals. Adjust after first playtest pass.*
