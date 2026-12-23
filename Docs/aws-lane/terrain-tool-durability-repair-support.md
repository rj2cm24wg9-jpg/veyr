> **PROPOSAL — NOT IMPLEMENTED**
> Implementation ownership: **Devin**. This document is a design spec only.
> Do not treat any section below as shipped functionality.

---

# Terrain Tool Durability & Repair — Support Spec

**Programme:** Veyrmarch Terrain
**Domain:** Mining-tool lifecycle (durability, wear, repair, breakage)
**Last updated:** 2026-12-20

---

## 1. Overview

Mining tools in the Veyrmarch terrain programme have finite durability. Each
swing against a terrain block reduces the tool's remaining durability by a
wear cost that depends on the tool's material tier and the hardness of the
target block. When durability reaches zero the tool breaks and is removed
from the player's inventory. Players may repair tools at repair stations
before breakage occurs.

---

## 2. Material Tiers & Base Durability

| Tier | Material   | Base Durability | Swing Speed Modifier |
|------|------------|----------------:|---------------------:|
| 0    | Wood       |              60 |                 1.0x |
| 1    | Stone      |             132 |                 0.9x |
| 2    | Copper     |             250 |                 0.85x|
| 3    | Iron       |             500 |                 0.8x |
| 4    | Steel      |             1000|                 0.75x|
| 5    | Veyrite    |             2000|                 0.7x |

---

## 3. Terrain Hardness Classes

| Hardness Class | Example Blocks              | Wear Multiplier |
|----------------|-----------------------------|----------------:|
| Soft           | Dirt, Sand, Clay            |            0.5x |
| Medium         | Gravel, Sandstone, Limestone|            1.0x |
| Hard           | Granite, Basalt             |            1.5x |
| Reinforced     | Obsidian, Veyrmarch Crystal |            2.5x |

**Effective wear per swing** = `ceil(base_wear × hardness_multiplier)`
where `base_wear = 1` for all tiers (flat cost before multiplier).

---

## 4. Repair System

### 4.1 Repair Stations

| Station          | Unlocked At | Max Repairable Tier | Repair Efficiency |
|------------------|-------------|--------------------:|------------------:|
| Makeshift Anvil  | Tier 0      |                   1 |              0.70 |
| Forge Bench      | Tier 2      |                   3 |              0.85 |
| Master Forge     | Tier 4      |                   5 |              1.00 |

*Repair Efficiency* = fraction of max durability recoverable per repair action.

### 4.2 Repair Cost Formula

```
material_units = ceil((durability_lost / base_durability) × tier_material_cost)
```

| Tier | Material Required | tier_material_cost |
|------|-------------------:|-------------------:|
| 0    |          1 Wood    |                  2 |
| 1    |          1 Stone   |                  3 |
| 2    |          1 Copper Ingot |             4 |
| 3    |          1 Iron Ingot   |             5 |
| 4    |          1 Steel Ingot  |             7 |
| 5    |          1 Veyrite Shard|            10 |

### 4.3 Repair Rules

- A tool may be repaired any number of times before breakage.
- Each repair caps restored durability at `base_durability × efficiency`.
- Repair is unavailable during combat or while mid-swing.

---

## 5. Breakage Behaviour

1. Durability reaches **0** → tool destroyed, removed from hotbar/inventory.
2. A **break VFX** and **SFX** play at the player's position.
3. Any in-progress swing is cancelled; no terrain damage is applied.
4. A system chat message is shown: *"Your {tool_name} has broken."*
5. If auto-equip is enabled, the next available tool of the same category equips.

---

## 6. UI Warnings

| Durability % Remaining | Indicator                              |
|------------------------|-----------------------------------------|
| ≤ 25 %                | Hotbar icon turns **amber**; tooltip warns "Low durability" |
| ≤ 10 %                | Hotbar icon turns **red**; pulsing glow effect             |
| ≤ 5 %                 | On-screen toast: *"Tool about to break!"*                  |
| 0 %                   | Break notification (see §5)                                |

- Durability bar is always visible beneath the tool icon in the hotbar.
- Exact numeric durability shown in inventory tooltip: `current / max`.

---

## 7. Balance Test Checklist

- [ ] A Tier 0 Wood pick breaks after ≤ 120 soft-block swings (60 / 0.5 = 120).
- [ ] A Tier 5 Veyrite pick survives ≥ 800 reinforced-block swings (2000 / 2.5 = 800).
- [ ] Repair at Makeshift Anvil restores no more than 70 % of base durability.
- [ ] Repair at Master Forge restores exactly 100 % of base durability.
- [ ] Material cost rounds up (e.g., 1 % damage still costs ≥ 1 material unit).
- [ ] Breakage mid-swing cancels terrain damage for that swing.
- [ ] UI amber warning triggers at exactly 25 % remaining.
- [ ] UI red warning triggers at exactly 10 % remaining.
- [ ] Toast warning triggers at exactly 5 % remaining.
- [ ] Auto-equip fallback selects correct category tool after breakage.
- [ ] Repair option is greyed out when tool is at full durability.
- [ ] Repair option is hidden when station tier < tool tier.
- [ ] No durability loss occurs for swings that miss terrain (air swings).
- [ ] Durability persists correctly across save/load cycles.
- [ ] Multiplayer: durability is authoritative on the server; client displays synced value.

---

## 8. Open Questions

1. Should enchantments / buffs modify wear rate? (Deferred to enchantment spec.)
2. Should broken tools drop salvage materials? (Pending design review.)
3. Is there a gold/currency repair path in addition to material repair?

---

*End of spec.*
