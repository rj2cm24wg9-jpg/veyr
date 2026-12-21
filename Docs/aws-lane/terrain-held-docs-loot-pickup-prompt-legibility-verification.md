# Loot & Pickup Prompt Legibility — Verification Checklist

> **Status: PROPOSAL — nothing described here is confirmed as implemented.**
> All items below are things to verify, not statements of existing behaviour.
> Game: *Veyrmarch* (browser action RPG — terrain / mining / boss gameplay, co-op up to 4 players).

---

## 1  Purpose

Ensure that every loot drop and interactive-pickup prompt is readable, correctly
tiered, and gracefully handled across input methods and viewport sizes — including
the edge case where the player's backpack is full.

This checklist is intended to be executed against a running build. Results should
be recorded in the primary terrain-held lane tracker.

---

## 2  Definitions (for this checklist only)

| Term | Meaning (to verify) |
|---|---|
| **Prompt** | The UI element that appears when a player is near a lootable item or pickup. |
| **Tier indicator** | Any visual treatment (colour, icon, label) that communicates item rarity / tier. |
| **Backpack-full state** | The condition where a player's inventory cannot accept another item. |
| **Small viewport** | Browser window ≤ 960 × 540 CSS pixels. |

---

## 3  Checks

### 3.1  Item name & tier display

| # | Check | How to verify | Pass criterion |
|---|---|---|---|
| 1 | Prompt shows the item's full name | Drop several items of different name lengths; walk over each. | Name is fully visible or has a readable truncation (e.g. ellipsis) with a tooltip/expand option. |
| 2 | Tier is visually distinct | Drop one item of every tier side-by-side. | Each tier is distinguishable by at least two visual cues (e.g. colour + icon or colour + label). |
| 3 | Tier text/icon does not overlap item name | Use the longest known item name at every tier. | No clipping or overlap at default and small viewports. |
| 4 | Prompt remains legible over varied terrain | Trigger prompts on light terrain, dark terrain, and during a boss arena phase. | Text contrast ratio meets WCAG AA (≥ 4.5 : 1) or a background scrim is present. |

### 3.2  Backpack-full / overflow behaviour

| # | Check | How to verify | Pass criterion |
|---|---|---|---|
| 5 | Player is informed when backpack is full | Fill inventory, then walk over a loot drop. | A clear message or visual indicator appears stating the inventory is full. |
| 6 | Loot is not silently destroyed | Attempt to pick up an item with a full backpack, then free a slot and return. | The item is still present in the world and can be picked up after making space. |
| 7 | Overflow prompt does not block gameplay | With a full backpack, engage a boss or mine a node while standing on loot. | The overflow message does not obscure health, ability bar, or boss mechanics. |
| 8 | Co-op: other players can claim uncollected loot | In a 2–4 player session, verify a second player can pick up loot the first player could not. | Item is collected by the second player if their inventory has space (assuming loot rules allow it). |

### 3.3  Controller prompts

| # | Check | How to verify | Pass criterion |
|---|---|---|---|
| 9 | Correct button glyph shown for gamepad | Connect a standard gamepad; approach a pickup. | Prompt displays the mapped gamepad button, not a keyboard key. |
| 10 | Glyph updates on input switch | Start with keyboard, then press a gamepad button (and vice-versa). | Prompt glyph switches to match the last-used input device within one frame/update. |
| 11 | Prompt readable with long button names | If platform shows textual labels (e.g. "Options", "Share"), verify no truncation. | Full label is visible or a recognisable icon is used instead. |

### 3.4  Small viewports

| # | Check | How to verify | Pass criterion |
|---|---|---|---|
| 12 | Prompt fits within a 960 × 540 viewport | Resize the browser to 960 × 540; trigger a pickup prompt. | Prompt is fully on-screen, not clipped by edges. |
| 13 | Font size remains legible at small viewport | Same viewport; read item name and tier. | Text is no smaller than 12 CSS px (or equivalent readable size). |
| 14 | Multiple prompts do not stack off-screen | Drop 3+ items in a cluster at small viewport. | Prompts stack, paginate, or merge without leaving the visible area. |
| 15 | HUD elements do not collide with prompt | Open any persistent HUD (minimap, health bar) at small viewport while a prompt is visible. | No overlap between HUD and pickup prompt. |

---

## 4  Edge cases to explore

- **Rapid sequential pickups:** Spam the interact key/button on a pile of loot; verify no prompts get stuck on-screen.
- **Mid-pickup disconnect (co-op):** If a player disconnects while a pickup prompt is displayed, verify the item returns to an unclaimed state.
- **Language / locale length:** If localisation exists, test with the longest-string locale to check for prompt overflow.
- **Zero-tier or unknown-tier items:** If any item lacks tier data, verify the prompt still renders without errors.
- **Mining yield while backpack is full:** Mine a node when inventory is full; confirm the yield is either queued, dropped at feet, or clearly communicated as lost.

---

## 5  Transfer notes for the primary lane

1. **This document is a proposal.** Convert each row into a trackable task or test case before execution.
2. Attach screenshots or recordings for any failing check.
3. Backpack-full behaviour (checks 5–8) may depend on inventory and loot-ownership systems that should be confirmed with design before testing.
4. Controller glyph checks (9–11) require at least one gamepad; note the make/model used.
5. Small-viewport checks (12–15) should also be re-run after any UI layout changes.
6. If any check cannot be performed because the feature does not yet exist, record it as **BLOCKED** with a note, not as a pass or fail.

---

*Checklist version: proposal-draft — not yet executed.*
