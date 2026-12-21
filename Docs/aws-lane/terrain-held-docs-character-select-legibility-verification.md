# Character Select Screen — Legibility Verification Checklist

> **STATUS: PROPOSAL — nothing described here is claimed to be implemented.**
> This document outlines checks to *verify* legibility on the character select
> screen for the Veyrmarch browser action RPG (terrain/mining/boss gameplay,
> co-op up to 4 players). Treat every item as something that still needs to be
> confirmed, not as existing behaviour.

---

## 1 · Purpose

The character select screen is the first decision point after login. Players
must be able to:

- Identify each character at a glance (name, class/silhouette, level).
- Associate a character with its realm or server context.
- Read the "last played" timestamp without ambiguity.
- Confirm destructive actions (delete) with clear, legible prompts.
- Accomplish all of the above on small or narrow browser viewports.

This checklist proposes the minimum legibility checks that should pass before
the screen is considered shippable.

---

## 2 · Verification Checks

| # | Check | How to Verify | Pass Criterion |
|---|-------|---------------|----------------|
| 1 | **Character name is readable** | Display names of 3, 12, and 24 characters. | Name renders fully or truncates with a visible ellipsis; no overlap with adjacent elements. |
| 2 | **Class or archetype indicator is distinguishable** | Create one character of each available class. | Each class can be told apart by icon, silhouette, or label without hovering. |
| 3 | **Level badge is legible** | Show characters at level 1, a mid-range level, and the expected cap. | Level number is readable at default zoom; digit count changes do not break layout. |
| 4 | **Realm / server label is visible** | Populate the list with characters from at least two different realms. | Realm name appears near or beneath each character entry and does not collide with the character name. |
| 5 | **Realm label handles long names** | Use a realm name of 30+ characters. | Label truncates gracefully or wraps without overlapping other UI. |
| 6 | **Last-played timestamp is present** | Log in with a character, log out, return to select screen. | A human-readable date/time (or relative label such as "2 hours ago") is shown for that character. |
| 7 | **Last-played format is unambiguous** | Compare display across locale-sensitive formats (DD/MM vs MM/DD). | The format either follows the browser locale or uses an unambiguous style (e.g., "21 Dec 2026"). |
| 8 | **Never-played state** | Create a character but never enter gameplay. | The slot shows a clear placeholder (e.g., "Never played") instead of a zero or blank. |
| 9 | **Delete button is not easily mis-clicked** | Attempt to delete a character. | The delete control is visually separated from play/select and requires at least one confirmation step. |
| 10 | **Delete confirmation text is legible** | Trigger the delete confirmation dialog. | The dialog states the character name, level, and realm; text meets minimum contrast ratio (propose ≥ 4.5:1). |
| 11 | **Delete confirmation requires explicit input** | Proceed through the delete flow. | The player must type the character name or check a confirmation box before the action is enabled. |
| 12 | **Cancel path in delete flow** | Open delete confirmation, then cancel. | A clearly labelled cancel/back option exists and returns to the select screen with no data loss. |
| 13 | **Small viewport — 360 × 640** | Resize or emulate a 360 × 640 viewport. | All text remains readable (no sub-10 px rendered font size); controls are tappable (propose ≥ 44 × 44 CSS px hit area). |
| 14 | **Small viewport — 768 × 1024** | Resize or emulate a 768 × 1024 viewport. | Layout reflows without horizontal scrolling; no elements are clipped off-screen. |
| 15 | **Browser zoom 150 %** | Set browser zoom to 150 % at a 1280 × 720 base. | No overlapping text; scroll is acceptable but all info remains accessible. |
| 16 | **Empty state (no characters)** | Log in with an account that has zero characters. | A clear call-to-action to create a character is displayed; no broken or empty list. |
| 17 | **Full roster** | Fill every available character slot. | All slots are scrollable or paginated; the last slot is fully visible and interactive. |
| 18 | **Contrast check on character card** | Inspect foreground/background colour pairs for name, level, realm, and timestamp. | Each pair meets WCAG AA contrast (≥ 4.5:1 for normal text, ≥ 3:1 for large text). |

---

## 3 · Edge Cases to Verify

- **Special characters in names** — if the game permits Unicode or accented
  characters, verify they render without fallback boxes.
- **Rapid slot switching** — clicking between characters quickly should not
  leave stale data (wrong name, wrong realm) displayed.
- **Network delay on roster fetch** — simulate high latency; confirm a loading
  indicator appears rather than an empty or partially filled list.
- **Co-op context** — if realm or party info is shown on this screen, verify
  it does not obscure single-player character details.

---

## 4 · Transfer Notes for the Primary Lane

1. This checklist should be reviewed alongside any forthcoming style guide or
   UI-component inventory for Veyrmarch.
2. Checks 13–15 (viewport / zoom) may overlap with a broader responsive-UI
   pass; coordinate to avoid duplicate work.
3. Delete-flow checks (9–12) have gameplay-data-safety implications — flag for
   backend review as well.
4. Once checks are executed, record results in the lane's test-evidence log
   with screenshots at each target viewport size.

---

*End of proposal.*
