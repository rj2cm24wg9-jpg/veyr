# Steed Mount Prompt Legibility — Verification Checklist

> **STATUS: PROPOSAL — nothing described here is confirmed as implemented.**
> All items are phrased as things to verify once the relevant UI is available.

---

## 1 · Purpose

When a player approaches a steed in Veyrmarch, the mount/dismount prompt and
its supporting HUD elements must be legible under every expected play condition.
This checklist covers four areas:

| Area | Why it matters |
|---|---|
| Mount / dismount prompt | Player must be able to confirm the action before committing. |
| Steed identity readout | In a stable of multiple steeds the player needs to know *which* steed they are about to mount. |
| Stamina indication | Stamina must be perceivable without relying on colour alone (accessibility). |
| Co-op ownership distinction | In 2-4 player co-op, each player must be able to tell their own steed from another player's steed at a glance. |

---

## 2 · Verification Checks

| # | Check | How to verify | Pass criterion |
|---|---|---|---|
| 2.1 | **Prompt appears on approach** | Walk the player character into interaction range of an unmounted steed. | A mount prompt should appear within the expected interaction radius and not before. |
| 2.2 | **Prompt disappears on exit** | Walk the player character back out of interaction range. | The prompt should dismiss within one frame of leaving the range threshold. |
| 2.3 | **Prompt text is readable at minimum supported resolution** | Set the browser viewport to the smallest supported resolution and approach a steed. | All prompt text should remain fully visible, un-clipped, and at a readable size. |
| 2.4 | **Prompt text is readable at maximum supported resolution** | Repeat at the largest supported resolution. | Same as 2.3. |
| 2.5 | **Dismount prompt replaces mount prompt while mounted** | Mount the steed, then verify the prompt area. | The prompt should switch to a dismount action label; no mount label should remain. |
| 2.6 | **Prompt contrast meets WCAG AA (4.5:1 for normal text)** | Measure foreground/background contrast of the prompt text against every terrain type (grass, rock, sand, snow, mine interior). | Contrast ratio should be ≥ 4.5:1 in every case. |
| 2.7 | **Steed identity readout shown** | Approach two different steeds in sequence. | The readout should display a name or identifier that changes to match the targeted steed. |
| 2.8 | **Identity readout distinguishes unnamed steeds** | If steeds can exist without player-assigned names, approach two such steeds. | Some fallback identifier (e.g., breed, index) should still differentiate them. |
| 2.9 | **Stamina bar uses a non-colour cue** | Mount a steed and observe the stamina indicator. | At least one redundant cue beyond hue should be present (e.g., numeric percentage, pattern fill, icon change, or bar segmentation). |
| 2.10 | **Stamina depletion is perceivable in greyscale** | Apply a CSS greyscale filter to the viewport and deplete stamina from full to empty. | The stamina state should remain distinguishable at full, mid, low, and empty levels. |
| 2.11 | **Stamina critical state has a non-colour alert** | Deplete stamina to the critical threshold. | An additional cue (animation, icon, sound, or text label) should signal the critical state beyond colour change alone. |
| 2.12 | **Co-op: own steed prompt differs from others' steeds** | In a 2-player co-op session, have Player A approach Player B's steed. | The prompt should indicate the steed belongs to another player, or the mount action should be contextually different (e.g., disabled, relabelled). |
| 2.13 | **Co-op: ownership marker visible at 4 players** | In a 4-player session, place all four steeds near each other. | Each steed should display an ownership marker that is visually distinct per player without relying on colour alone. |
| 2.14 | **Co-op: ownership marker legible during movement** | Have all four players ride steeds across varied terrain. | Ownership markers should remain legible while steeds are in motion and overlapping. |
| 2.15 | **Boss encounter: prompt legible over VFX** | Trigger a boss encounter while near a steed. | The mount/dismount prompt should remain readable over particle effects, screen shake, and lighting changes. |
| 2.16 | **Mining context: prompt legible underground** | Enter a mine area and approach a steed (if steeds are allowed underground). | Prompt contrast and readability should hold against darker ambient lighting. |
| 2.17 | **Gamepad / keyboard hint matches input device** | Switch between keyboard and gamepad input, then approach a steed. | The prompt should display the correct binding glyph for the active input device. |
| 2.18 | **Screen reader / assistive text** | If ARIA or similar markup is planned, inspect the prompt element. | The prompt should carry an accessible label that conveys action, steed identity, and ownership. |

---

## 3 · Edge Cases to Verify

- **Simultaneous prompt overlap:** Two players approach the same steed at the
  same time in co-op. Verify that only the eligible player (if any) sees a
  mount prompt, or that both see an appropriate message.
- **Steed at zero stamina:** Approach a fully exhausted steed. The prompt
  should either prevent mounting or clearly warn that the steed cannot sprint.
- **Rapid mount/dismount cycling:** Tap the mount key repeatedly. The prompt
  text should never display a stale or intermediate state.
- **Steed despawn during prompt:** If a steed can despawn or be defeated, the
  prompt should dismiss cleanly with no orphaned UI.
- **Resolution or zoom change while prompt is visible:** Resize the browser
  window or change zoom level while the prompt is on screen. Layout should
  adapt without clipping or overlap.

---

## 4 · Transfer Notes for Primary Lane

1. This checklist should be reviewed alongside any colour-palette or
   accessibility style guide once one exists.
2. Checks 2.9–2.11 (stamina non-colour cues) may require design input before
   they can be verified — flag to the UX lane if no redundant cue is yet
   specified.
3. Co-op ownership markers (2.12–2.14) depend on the player-identity system;
   confirm with the networking lane which player metadata is available to the
   HUD at mount time.
4. If steeds are restricted from certain terrain zones (e.g., deep mines),
   checks 2.16 and the despawn edge case may be marked N/A with a note.
5. All pass criteria assume default UI scale. If a UI-scale setting is added
   later, each check should be re-run at minimum and maximum scale.

---

*End of checklist.*
