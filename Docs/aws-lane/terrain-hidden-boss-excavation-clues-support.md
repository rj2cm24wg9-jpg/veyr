# Hidden Boss Excavation Clues — Support Spec

**Lane:** Devin Terrain Implementation
**Status:** Draft — awaiting Charlie review
**Scope:** Design rules and concrete proposals only. No implementation, no game code.

---

## 1. Purpose

Veyrmarch's 15 main bosses are fought in strict act order, but the game also
contains optional hidden bosses reachable through destructible terrain and
mining. This document specifies how **digging, cave features, and mined items**
can hint at those hidden bosses without introducing fetch quests, filler items,
or disconnected side content.

The goal is to reward attentive excavation play — solo or co-op — with
discoverable, self-contained clues that feel like part of the world rather than
a checklist.

---

## 2. Design Rules

| # | Rule |
|---|------|
| R1 | Every clue must be encountered **during normal digging or mining**. No dedicated "clue hunt" quest step. |
| R2 | Clues are **environmental or item-based**, never UI markers or journal popups. |
| R3 | Mined clue items must be **purposeful and interconnected** with existing crafting or lore systems — no filler. |
| R4 | Clues **never require** a specific party size; solo players can find every clue a 4-player group can. |
| R5 | Protected quest and boss locations **cannot be dug**; clues point *toward* those zones but do not breach them. |
| R6 | No clue may **gate** a hidden boss behind item collection. Clues inform; the player still reaches the boss through terrain traversal or skill. |
| R7 | New item IDs must not collide with existing IDs. All names below are **proposals** until Charlie assigns final IDs. |

---

## 3. Clue Categories

### 3.1 Environmental Clues (cave features while digging)

- **Resonant Walls** — certain rock faces in layers 3–5 emit a low audio hum
  and show faint particle veins when struck. Indicates a hidden boss chamber
  is within 20 tiles in the hum's direction.
- **Scarred Bedrock** — unbreakable floor patches with claw/impact textures
  found near protected boss zones. Purely visual; tells the player something
  large lives below.
- **Collapsed Passage Debris** — pre-placed rubble piles (destructible) that,
  once cleared, reveal a short dead-end tunnel with wall carvings depicting a
  creature silhouette matching the nearest hidden boss.

### 3.2 Mined Item Clues

Items found by mining ore veins or breaking specific rock types. Each proposed
item has a secondary crafting or trade use so it is never dead weight.

| Proposed Item Name | Found In | Secondary Use | Clue Meaning |
|--------------------|----------|---------------|--------------|
| `PROPOSAL: Ashen Bone Fragment` |ite veins, layers 4–5 | Crafting reagent (weapon tempering) | Bone composition hints at an undead hidden boss in Act 3 depths |
| `PROPOSAL: Vitrified Scale` | Obsidian deposits, layer 5 | Armor upgrade material | Heat-formed scale implies a fire-type hidden boss beneath Act 4 |
| `PROPOSAL: Echoing Geode` | Any crystal node, layers 2–4 | Sells to merchants / resonance crafting | When held near a Resonant Wall, geode glows brighter — directional hint |
| `PROPOSAL: Warden's Slag` | Rare drop from iron veins, layers 3–5 | Smithing catalyst | Artificial alloy suggests a constructed guardian boss in Act 2 ruins |

### 3.3 Contextual Quantity Gates

Clues become more explicit as the player accumulates them naturally through
mining, but **accumulation is never required** to access the boss.

| Threshold | Effect |
|-----------|--------|
| 1 clue item of a type | Item tooltip contains a vague lore line. |
| 3 of the same clue item | Ambient audio shifts when near the relevant hidden boss zone. |
| 5 of the same clue item | Nearby Resonant Walls display a faint directional particle trail (cosmetic only). |

These thresholds are **informational comfort**, not keys. The hidden boss
entrance is always accessible via digging the correct (unprotected) terrain.

---

## 4. Underground Layer Distribution

| Layer | Depth | Clue Density | Notes |
|-------|-------|-------------|-------|
| 1 | Surface caves | None | Tutorial-safe; no hidden boss content. |
| 2 | Shallow mines | Low | Echoing Geodes only; gentle introduction. |
| 3 | Deep mines | Medium | First Resonant Walls and Warden's Slag appear. |
| 4 | Abyssal caverns | High | All clue types present. Collapsed Passages begin. |
| 5 | Bedrock vaults | High | Scarred Bedrock and strongest item clues. Closest to hidden boss chambers. |

---

## 5. Edge Cases

### 5.1 Multiplayer (co-op up to 4)

- Mined clue items drop **per player** (instanced loot) so every participant
  receives the clue independently.
- Environmental clues (audio hum, particles) are **world-state** — all players
  in range perceive them simultaneously.
- Quantity thresholds (§3.3) are tracked **per character save**, not per
  session, so a player joining late retains their own count.

### 5.2 Saves and Existing Data

- Collapsed Passage Debris uses the existing destructible-terrain save flag;
  once cleared it stays cleared on that save.
- New clue items must be added with **new proposed IDs only**; no existing item
  IDs are reused or modified.
- Saves made before clue items exist will simply not contain those items;
  terrain clues will appear on next world load via layer generation rules.

### 5.3 Protected Areas

- Resonant Walls must **never spawn inside** a protected quest or boss zone.
- Particle trails from the 5-item threshold must terminate at the protected
  boundary, not reveal internal geometry.
- Scarred Bedrock is placed **on** the protected boundary to reinforce the
  "something is here" signal without allowing breach.

---

## 6. Acceptance Checks

| # | Check |
|---|-------|
| A1 | A solo player on a fresh save can encounter at least one environmental clue per layer 3–5 zone through normal mining. |
| A2 | Every proposed clue item has a confirmed secondary use in crafting or trade; none are inventory dead-ends. |
| A3 | No clue item or quantity threshold is **required** to enter a hidden boss fight. |
| A4 | Multiplayer: all 4 players receive instanced clue item drops from the same vein. |
| A5 | Loading a pre-clue save does not corrupt existing inventory or terrain state. |
| A6 | Resonant Wall audio and particles do not appear inside protected zones. |
| A7 | Collapsed Passage wall carvings match the silhouette of the correct hidden boss per act. |

---

## 7. Open Decisions for Charlie

1. **Hidden boss count** — How many optional hidden bosses exist across the 5
   acts? Clue variety scales with this number.
2. **Final item IDs** — All item names above are proposals. Charlie to assign
   IDs consistent with the existing registry.
3. **Clue-to-boss mapping** — Should each hidden boss have a unique clue item,
   or can some items hint at multiple bosses?
4. **Resonant Wall frequency** — Exact spawn rate per chunk in layers 3–5
   needs tuning. Propose starting at 1 per 40×40 tile region.
5. **Quantity threshold numbers** — Are 1 / 3 / 5 the right breakpoints, or
   should they scale with act difficulty?
6. **Stevie interaction** — Stevie is the final main boss, not hidden. Should
   any excavation clue foreshadow Stevie, or keep clue content strictly for
   optional bosses?
7. **Art pipeline** — Scarred Bedrock and Collapsed Passage carvings need
   unique textures. Confirm whether Devin terrain lane owns these assets or
   hands off to the art lane.
