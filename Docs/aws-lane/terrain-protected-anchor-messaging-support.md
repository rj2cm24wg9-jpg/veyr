# Protected-Anchor Player Messaging Support

> **Lane:** AWS / Terrain-support  
> **Audience:** Primary terrain-engine lane  
> **Scope:** In-world messaging when a player attempts to dig, mine, or otherwise modify protected anchors (castles, roads, quest sites, boss arenas). Grounded in `web/src/game/data/mining.ts`.

---

## 1  Terminology

| Term | Meaning |
|------|---------|
| **Protected anchor** | A terrain cell or volume the engine marks as non-modifiable (castle, road, quest site, boss arena). |
| **Refusal message** | The line shown to the player when a tool action is rejected by an acceptance check. |
| **Acceptance check** | The gate that decides whether a tool action proceeds — analogous to the tier gate in `veinRefusal()` (`mining.ts`). |
| **Anchor boundary** | The outermost ring of cells belonging to a protected anchor, adjacent to diggable terrain. |

---

## 2  Existing Pattern: `veinRefusal()`

The codebase already solves a closely related problem. `veinRefusal()` in `mining.ts` returns either `null` (action allowed) or a flavour string explaining *why* the wall resists:

- **No pick at all** — `"The rock is packed tight with ore. It wants ${v.needs}, and you carry no pick at all."`
- **Pick too weak** — `"Your pick skates off it. This wall wants ${v.needs} or better."`

The function checks `pickTier >= v.tier`; if the check passes it returns `null`, letting the caller proceed. This two-branch refusal pattern (no tool / wrong tool) is the template for protected-anchor messaging.

---

## 3  PROPOSAL — Refusal Feedback for Protected Anchors

Adopt the same `null | string` return convention. Each anchor category gets its own flavour so the world explains itself without UI chrome:

| Anchor category | Suggested refusal line | Rationale |
|-----------------|------------------------|-----------|
| **Castle / fortification** | *"The stonework is mortared beyond any pick's reach."* | Implies craft, not magic — stays grounded. |
| **Road / paved path** | *"The road-stones are set too deep to pry loose."* | Matches the physical language of `seamDamage()` / `seamDrops()`. |
| **Quest site** | *"Something holds this ground firm — it is not yours to break."* | Vague enough for any quest context. |
| **Boss arena** | *"The earth here is fused shut. Whatever sealed it is stronger than iron."* | Echoes the tier language (`tier`, `needs`) used by `VEINS` entries. |

### 3.1  No-tool branch

Following `veinRefusal()`'s two-branch model, if the player has **no pick equipped** the message should still fire but with a softer line:

*"You have nothing that could scratch this, and nothing ever will."*

This tells the player the anchor is permanent, not a tier gate they can return to later — distinct from the `veinRefusal()` pattern where a better pick *would* work.

---

## 4  PROPOSAL — Acceptance-Check Flow

```
playerAction(cell)
  → is cell inside a protected anchor?
      YES → return refusal string (never null)
      NO  → fall through to normal mining acceptance
              (seamDamage / veinRefusal / etc.)
```

Key differences from the `veinRefusal()` gate:

1. **Always refuses.** `veinRefusal()` can return `null`; a protected-anchor check never does.
2. **No tier comparison.** There is no `pickTier >= v.tier` equivalent — no tool ever passes.
3. **Checked first.** The anchor check must run *before* `seamDamage()` or `veinRefusal()` so a seam or vein that overlaps an anchor boundary cannot be partially mined.

---

## 5  PROPOSAL — Edge Cases at Anchor Boundaries

### 5.1  Seams adjacent to anchors

`SEAMS` positions are hand-placed (`seamField()` in `mining.ts`). A seam whose `x, z` falls within `SEAM_REACH` (3 metres) of an anchor boundary could let the player stand on protected ground and mine diggable rock, or vice-versa. The acceptance check should test the **target cell**, not the player position.

### 5.2  Mine entrance overlap

`MINE_ENTRANCE` (`{ x: 111, z: 60 }`) sits in the `"kingdom"` zone near kingdom seams. If the entrance structure is a protected anchor, ensure the `mineCenter()` / `mineWidth()` corridor cells immediately inside are *not* protected, or the first lode seams (`stone` at z ≈ 8, `copper` at z ≈ 12) become unreachable.

### 5.3  Vein sites inside anchors

Each `VEINS` entry has a fixed `x, z` and a `tier` gate. If a vein is intentionally placed inside a protected structure (e.g. `v_king_cellar` at `x: 72, z: 96` in `"kingdom"`), the vein's own `veinRefusal()` check must take priority over the blanket anchor refusal — the wall *is* breakable once the player has the right pick. Mark such cells as **vein-exempt** in the anchor map.

### 5.4  Respawn timing irrelevance

`SEAM_RESPAWN_SECONDS` (150 s) governs seam regrowth. Protected anchors never deplete, so respawn logic must be skipped entirely for anchor cells to avoid unnecessary timer allocation.

---

## 6  PROPOSAL — Immersion Guidelines

1. **No meta language.** Never say "this area is protected" or reference game systems. Follow the precedent set by `veinRefusal()` which names the *tool needed*, not the mechanic.
2. **Consistent physical register.** Use words already in the data: *pick*, *rock*, *ore*, *stone*, *iron*. The `VEINS` `text` fields demonstrate the tone — short, past-tense world-building.
3. **Single-line cap.** Every refusal must fit one HUD line, matching the length of existing `veinRefusal()` strings (~90 chars max).
4. **No loot tease.** Unlike `VEINS` entries which describe hidden treasure, anchor refusals must not imply hidden rewards — the player should understand there is nothing to gain.

---

## 7  Summary for Primary Lane

| Item | Status | Notes |
|------|--------|-------|
| Refusal string convention (`null \| string`) | Existing | Reuse from `veinRefusal()` |
| Per-category flavour lines | **PROPOSAL** | §3 |
| Acceptance-check ordering | **PROPOSAL** | §4 — anchor check before seam/vein checks |
| Boundary overlap handling | **PROPOSAL** | §5.1–5.4 |
| Vein-exempt cells | **PROPOSAL** | §5.3 — lets `veinRefusal()` govern breakable walls inside anchors |
| Immersion tone rules | **PROPOSAL** | §6 |

All proposals are ready for primary-lane review. No game code has been modified.
