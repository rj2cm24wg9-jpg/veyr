# Save Slot Screen Legibility — Verification Checklist

> **PROPOSAL — nothing described here is confirmed as implemented.**
> All items are things to verify once the save slot screen is built.
> Game: **Veyrmarch** (browser action RPG — terrain / mining / boss gameplay, co-op up to 4 players).

---

## 1 · Purpose

The save slot screen is the player's first decision point after the title screen.
It must clearly present up to **ten save slots**, each showing enough context for the
player to identify the correct save at a glance — realm, character, and recency —
while preventing accidental overwrites. This checklist covers **legibility, layout,
and confirmation-flow** concerns only; it does not cover underlying persistence or
network sync.

---

## 2 · Verification Checks

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 1 | **Ten slots visible or reachable** | Open the save slot screen with zero, partial, and ten saves present. | All ten slots are accessible without ambiguity (scrolling or paging is acceptable if a clear indicator is shown). |
| 2 | **Empty vs. occupied distinction** | View the screen with a mix of empty and occupied slots. | Empty slots are visually distinct (e.g., dimmed, labelled "Empty") and cannot be confused with occupied ones. |
| 3 | **Realm name displayed** | Create saves in different realms and return to the slot screen. | Each occupied slot shows the realm name; text is fully readable and not truncated at the expected maximum length. |
| 4 | **Character name displayed** | Create saves with different character names, including long names. | Character name is legible, truncated gracefully with an ellipsis if it exceeds the layout, and never overlaps adjacent fields. |
| 5 | **Character class or icon displayed** | Create saves with each available class. | A class identifier (text label, icon, or both) appears per slot so the player can distinguish characters of the same name. |
| 6 | **Last-played readout present** | Save, wait, then reopen the screen. | Each occupied slot shows a human-readable last-played timestamp or relative time (e.g., "2 hours ago"). |
| 7 | **Last-played readout accuracy** | Compare displayed time against the actual last-save time. | Displayed value is accurate within one minute of the true save time. |
| 8 | **Last-played timezone / locale** | Change the browser's locale or timezone and reload. | The readout adjusts to the local setting and remains legible (no clipped date formats). |
| 9 | **Slot selection highlight** | Navigate slots with keyboard, gamepad, and mouse/touch. | The currently focused slot has a clear, high-contrast highlight distinguishable from hover state. |
| 10 | **Overwrite confirmation trigger** | Select an occupied slot and choose "Save." | A confirmation dialog appears before any data is written. |
| 11 | **Confirmation dialog content** | Trigger the overwrite confirmation. | Dialog states which slot will be overwritten and shows the realm, character name, and last-played time of the existing save. |
| 12 | **Confirmation requires explicit accept** | Trigger the dialog and press random keys / tap outside it. | The overwrite does not proceed unless the player explicitly selects the confirm action; dismissing or pressing other inputs cancels. |
| 13 | **Cancel returns to slot list** | Trigger the dialog and cancel. | Player returns to the slot screen with no data changed and the same slot still highlighted. |
| 14 | **New-slot path skips confirmation** | Select an empty slot and choose "Save." | Save proceeds without an overwrite warning (or shows a lighter "Create new save?" prompt at most). |
| 15 | **Text contrast / WCAG** | Inspect slot text against its background. | All slot text meets a minimum 4.5 : 1 contrast ratio against the background. |
| 16 | **Font size at minimum viewport** | Resize the browser to the smallest supported width. | Slot text remains readable (no smaller than the project's agreed minimum body-text size) and no fields overlap. |
| 17 | **Co-op badge or indicator** | Create a save during a co-op session (up to 4 players). | If the save originated in co-op, the slot indicates this (e.g., player-count icon) so the player knows the session context. |
| 18 | **Rapid input resilience** | Double-click or rapidly press confirm on an occupied slot. | Only one confirmation dialog appears; no duplicate writes occur. |

---

## 3 · Edge Cases to Verify

- **All ten slots occupied:** Verify the player receives clear feedback that no
  empty slots remain and is guided toward overwriting or deleting an existing save.
- **Corrupted or unreadable slot data:** If a slot's metadata cannot be parsed,
  verify it is marked visually (e.g., "Damaged Save") rather than shown as empty
  or crashing the screen.
- **Identical character and realm names across slots:** Verify that the
  last-played readout and slot number provide enough differentiation.
- **Very first launch (zero saves):** Verify the screen does not appear broken
  when every slot is empty; consider whether the player should be directed
  straight to slot 1 or shown the full list.
- **Browser refresh during overwrite confirmation:** Verify no partial write
  occurs; the original save data should remain intact.

---

## 4 · Transfer Notes for the Primary Lane

1. This checklist is **lane-internal** and should be reviewed before any QA pass
   is scheduled on the save slot screen.
2. Checks 10–14 (overwrite confirmation flow) are the highest-risk items —
   prioritise those if time is limited.
3. Visual-design specifics (colours, fonts, icon assets) are intentionally
   omitted; defer to the project's UI style guide once one exists.
4. If persistence or cloud-sync verification is needed, create a separate
   checklist — this document covers **screen legibility and interaction safety
   only**.
5. Any check that cannot be performed because the feature is not yet built
   should be marked "Blocked" with a note, not "Fail."

---

*Document status: PROPOSAL — treat all items as to-be-verified, not as
descriptions of current behaviour.*
