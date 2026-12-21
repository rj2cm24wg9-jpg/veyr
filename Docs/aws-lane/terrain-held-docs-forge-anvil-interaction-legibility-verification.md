# Forge & Anvil Interaction Legibility — Verification Checklist

> **PROPOSAL — nothing in this document describes implemented behaviour.**
> All items are things to verify once the relevant forge/anvil UI is built.
> Veyrmarch: browser action RPG, terrain/mining/boss gameplay, co-op up to 4 players.

---

## 1 · Purpose

Forge and anvil stations are core crafting touchpoints. Players must be able to:

- Confirm which station they are interacting with (forge vs anvil vs other).
- Read heat and fuel state without relying on colour alone (accessibility).
- Understand recipe requirements before committing materials.
- Distinguish their own queue from other players' queues in co-op.

This checklist defines the minimum legibility bar for each concern.

---

## 2 · Verification Checks

### 2.1 Station Identity Readout

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 1 | Station name is displayed in text when the interaction panel opens | Open each station type; read the panel header | Header text uniquely names the station (e.g. "Forge", "Anvil") |
| 2 | Screen reader announces station identity on focus | Tab-focus or trigger the panel with a screen reader active | Station name is spoken within the first announcement |
| 3 | Station icon has a visible label or tooltip distinct from other stations | Hover/long-press the icon | Tooltip text matches the header name |
| 4 | Identity remains visible while the panel is scrolled | Scroll the panel content down | Header or a sticky label stays on-screen |

### 2.2 Heat / Fuel Indication Without Colour Alone

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 5 | Heat level is conveyed by a numeric or textual indicator (not only a colour bar) | Open a forge station; observe the heat display | A number, percentage, or descriptive label (e.g. "Hot", "Cold") is present |
| 6 | Fuel remaining is conveyed by a numeric or textual indicator | Same station; observe fuel display | A count, percentage, or descriptive label is present |
| 7 | Heat/fuel indicators are legible in greyscale | Apply a CSS greyscale filter or use OS colour-blind simulation | Each state is still distinguishable |
| 8 | Critical-low fuel state uses an icon or pattern change in addition to colour | Drain fuel to critical; observe the indicator | An icon swap, animation, or pattern change accompanies the colour shift |
| 9 | ARIA attributes describe heat/fuel values | Inspect the DOM or use a screen reader | `aria-valuenow` / `aria-valuetext` (or equivalent live region) is present and accurate |

### 2.3 Recipe Requirement Readout

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 10 | All required materials are listed with name and quantity | Select a recipe; read the requirements section | Every material shows a text name and a numeric quantity |
| 11 | Owned vs needed quantities are distinguishable | Compare inventory to recipe display | Owned count is shown alongside or contrasted with required count |
| 12 | Insufficient materials are flagged by more than colour | Set inventory below a recipe's requirement; observe | A text label, icon, or strikethrough marks the shortage — not colour alone |
| 13 | Station-specific prerequisites (heat level, tool tier) are stated in text | Select a recipe that requires a minimum heat or tool | Prerequisite is listed in readable text near the material list |
| 14 | Recipe list is keyboard-navigable | Tab/arrow through recipes without a pointer | Focus moves through each recipe; selected recipe details update |

### 2.4 Co-op Queue Distinction

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 15 | Each player's queued item shows a player identifier | In a 2–4 player session, queue items at the same station | Each queue entry displays the owning player's name or icon |
| 16 | Local player's queue entries are visually distinct from others' | Same session; observe the queue list | Local entries have a border, badge, or label differentiating them |
| 17 | Distinction does not rely on colour alone | Apply greyscale filter | Local vs other entries remain distinguishable |
| 18 | Queue position / ETA is readable per entry | Observe queue while items are processing | A position number or time estimate is shown in text for each entry |
| 19 | Screen reader can enumerate queue and ownership | Navigate the queue with a screen reader | Each entry's owner and position are announced |
| 20 | Queue updates are announced to assistive tech | Another player adds an item mid-session | A live region or equivalent announces the change |

---

## 3 · Edge Cases to Verify

| Edge Case | What to Watch For |
|-----------|-------------------|
| Station opened while fuel is exactly zero | Heat/fuel indicators should not show misleading residual state |
| Recipe selected with zero of every required material | All materials should flag as insufficient; panel should not appear empty |
| Four players queue at the same station simultaneously | Queue should remain scrollable and each entry legible |
| Player disconnects while items are queued | Remaining players should see a clear status change on orphaned entries |
| Panel opened during a boss encounter or screen shake | Station identity and queue should remain readable; no text overlap |
| Very long recipe or material names | Text should truncate with accessible overflow (e.g. tooltip) rather than break layout |
| Rapid fuel depletion (fuel hits zero while panel is open) | Indicator should update in real time; critical state should trigger non-colour cue |

---

## 4 · Transfer Notes for Primary Lane

1. **No implementation is assumed.** Every check above should be scheduled as a verification task once the forge/anvil UI reaches testable state.
2. **Accessibility checks (greyscale, screen reader) should be run on at least two browser engines** to catch rendering differences.
3. **Co-op queue checks require a minimum of two concurrent clients.** Four-client tests are preferred for queue-overflow scenarios.
4. **If any check cannot be performed** because the relevant UI element does not yet exist, log it as blocked and link back to this checklist.
5. **Results should be recorded per-check** (pass / fail / blocked) with browser, resolution, and assistive tech noted.

---

*End of checklist.*
