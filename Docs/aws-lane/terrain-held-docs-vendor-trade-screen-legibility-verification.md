# Vendor Trade Screen Legibility — Verification Checklist

> **STATUS: PROPOSAL — nothing described here is confirmed as implemented.**
> This document lists things to verify, not things that exist today.
> Veyrmarch: browser action RPG (terrain / mining / boss gameplay, co-op up to 4 players).

---

## 1 · Purpose

When a player opens a vendor trade screen they must be able to:

1. Read the price and currency type of every listed item without ambiguity.
2. Distinguish at a glance whether they are **buying** or **selling**.
3. Recognise immediately when they lack sufficient funds for a selection.
4. Receive a clear confirmation step before any irreversible trade executes.

This checklist proposes the minimum verification points for those four goals.

---

## 2 · Verification Checks

### 2.1 Price and Currency Readout

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 1 | Price numeral is visible at default UI scale | Open vendor screen at 1920×1080 and at 1280×720; read each price without zooming | Numerals render fully inside their container with no clipping or overlap |
| 2 | Currency icon or label accompanies every price | Inspect every item row in the trade list | Each price is paired with an unambiguous currency indicator (icon, abbreviation, or both) |
| 3 | Multi-currency items show each cost distinctly | If an item costs more than one currency type, verify both amounts display | Each currency amount and type is on its own line or clearly delimited |
| 4 | Large numbers remain readable | Set player wallet to 1 000 000+ of a currency and list an item at that price | Digit grouping or abbreviation keeps the numeral inside its bounding box |
| 5 | Price text meets contrast ratio | Compare foreground text colour against trade-screen background | Contrast ratio should be at least 4.5 : 1 (WCAG AA) |

### 2.2 Buy versus Sell Distinction

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 6 | Screen header or tab states current mode | Open buy tab, then sell tab; read the header each time | A label such as "Buy" / "Sell" is visible and updates on tab switch |
| 7 | Colour or iconography differentiates modes | Compare visual treatment of buy mode versus sell mode | At least one non-text cue (colour, icon, or layout change) distinguishes the two modes |
| 8 | Colour cue is not the sole differentiator | Enable a simulated colour-vision-deficiency filter | Mode is still identifiable through label, icon shape, or position |
| 9 | Sell prices differ visually from buy prices | View an item that appears in both buy and sell lists | The price shown changes to reflect the correct directional value per mode |

### 2.3 Insufficient-Funds State

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 10 | Unaffordable items are visually flagged | Set wallet below the cheapest item's price; open buy list | Unaffordable rows show a distinct visual state (greyed out, red price, lock icon, or similar) |
| 11 | Attempting to buy an unaffordable item is blocked or warned | Click / tap the buy action on an unaffordable item | Either the action is disabled, or a non-dismissable warning appears before any transaction |
| 12 | Wallet balance is displayed on screen | Open vendor screen and look for current funds | Player's relevant currency balance is visible without opening a separate menu |
| 13 | Balance updates live after a purchase | Buy an affordable item and observe the balance | Displayed balance decreases by the correct amount within the same frame or next visible tick |

### 2.4 Confirmation Before Irreversible Trades

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 14 | A confirmation dialog appears for single-item trades | Initiate a buy or sell of one item | A modal or inline prompt shows item name, quantity, total cost, and asks to confirm or cancel |
| 15 | Bulk / stack trades show total cost in confirmation | Attempt to buy or sell a stack of items | Confirmation displays per-unit price, quantity, and computed total |
| 16 | Confirm button is not in the same position as the initiate button | Measure button positions | The confirm action requires a deliberate second input, not an accidental double-click |
| 17 | Cancel returns to previous state with no side effects | Click cancel on the confirmation dialog | No currency or inventory change occurs; trade list is unchanged |
| 18 | Keyboard / gamepad shortcut does not bypass confirmation | Press enter or gamepad-accept rapidly after selecting an item | Confirmation dialog still appears; trade does not auto-execute |

---

## 3 · Edge Cases to Verify

| Edge Case | Why It Matters |
|-----------|---------------|
| Player has exactly enough currency for an item | Verify the item is treated as affordable and balance reaches zero cleanly after purchase |
| Vendor inventory is empty | Screen should show an informative empty state, not a blank or broken layout |
| Player inventory is full when buying | Trade should be blocked or warned; item must not be lost |
| Co-op partner interacts with the same vendor simultaneously | Verify no race condition causes duplicate charges or phantom items |
| Currency amount changes externally during trade (e.g., co-op loot split) | Displayed balance should refresh; insufficient-funds state should re-evaluate |
| Screen is opened during a boss encounter or terrain event | Verify no input conflict; trade screen should either block or queue gracefully |
| Extremely long item names | Name should truncate or wrap without hiding the price column |

---

## 4 · Transfer Notes for Primary Lane

- **Scope**: This checklist covers legibility and safety of the vendor trade screen only. It does not cover vendor inventory balancing, economy tuning, or loot-table design.
- **Dependencies**: Checks 7–8 assume a colour-vision-deficiency simulation tool is available in the test environment.
- **Co-op relevance**: Checks involving simultaneous access (edge case 4–5) require a multi-client test setup with at least two connected players.
- **Not prescriptive**: The checklist describes *what* to verify, not *how* the UI must be built. Implementations may satisfy a criterion in ways not anticipated here.
- **Iteration**: If any check fails, file it back to the primary lane with the check number, observed behaviour, and screenshot or recording.

---

*End of proposal.*
