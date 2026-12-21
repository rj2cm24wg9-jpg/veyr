# Herbalism Gathering Legibility — Verification Checklist

> **STATUS: PROPOSAL — nothing below is confirmed as implemented.**
> All items are things *to verify*, not statements of current behaviour.
> Intended for the Veyrmarch browser action RPG (terrain / mining / boss gameplay, co-op up to 4 players).

---

## 1 · Purpose

Herbalism nodes in the overworld need to be legible under a wide range of
conditions: varying terrain backdrops, different zoom levels, colour-vision
deficiency, and contested-node scenarios in co-op. This checklist covers four
legibility axes:

| Axis | Why it matters |
|---|---|
| **Gather prompt** | Player must know *when* interaction is possible |
| **Plant identity / maturity** | Player must distinguish species and growth stage |
| **Yield indication** | Richness of a node must read without relying on colour alone |
| **Co-op contested-node distinction** | In 2-4 player sessions, ownership / claim state must be clear |

---

## 2 · Verification Checks

### 2a — Gather Prompt

| # | Check | How to verify | Pass criterion |
|---|---|---|---|
| G-1 | Prompt appears on approach | Walk toward a mature node; observe HUD | A gather prompt (icon, label, or keybind hint) should appear before the player overlaps the node |
| G-2 | Prompt disappears on departure | Walk away from the node | Prompt should dismiss within a short, perceptible window after leaving range |
| G-3 | Prompt suppressed for immature nodes | Approach a node that has not reached harvestable maturity | No gather prompt should display; an alternative indicator (e.g. "not ready") may appear |
| G-4 | Prompt readable over busy terrain | Test on grass, rock, snow, and swamp tiles | Prompt text/icon should remain legible against every terrain backdrop |
| G-5 | Prompt visible at min and max zoom | Zoom to each extreme and approach a node | Prompt should scale or reposition so it is never clipped or illegibly small |
| G-6 | Keyboard and gamepad hint parity | Switch input method while near a node | Prompt should reflect the correct binding for the active input device |

### 2b — Plant Identity and Maturity Readout

| # | Check | How to verify | Pass criterion |
|---|---|---|---|
| P-1 | Species distinguishable by silhouette | Compare two different plant species side-by-side at default zoom | Shape alone (ignoring colour) should allow identification |
| P-2 | Maturity stages visually distinct | Observe a single species across all growth stages | Each stage should differ by at least one non-colour cue (size, leaf count, particle, icon badge) |
| P-3 | Tooltip or inspect readout available | Hover or inspect a node | Species name and current maturity stage should be stated in text |
| P-4 | Maturity text uses plain language | Read the maturity label | Label should be a clear word or phrase (e.g. "Seedling", "Mature"), not a raw numeric value |
| P-5 | Readout legible with high-contrast mode | If an accessibility high-contrast option exists, enable it | Text and badges should remain readable and not merge with backgrounds |

### 2c — Yield Indication Without Colour Alone

| # | Check | How to verify | Pass criterion |
|---|---|---|---|
| Y-1 | Yield tier uses a secondary channel | Inspect nodes of different richness | Yield level should be communicated by icon variation, label, pattern, or size — not solely by hue |
| Y-2 | Greyscale screenshot test | Capture a screenshot and desaturate to greyscale | All yield tiers should remain distinguishable |
| Y-3 | Yield info present in text form | Hover or inspect a node | A text or numeric yield hint (e.g. "Rich", "Sparse", or a quantity range) should appear |
| Y-4 | Depleted state obvious | Harvest a node to exhaustion | Depleted node should look clearly different from any yielding state via shape, opacity, or icon change |

### 2d — Co-op Contested-Node Distinction

| # | Check | How to verify | Pass criterion |
|---|---|---|---|
| C-1 | Unclaimed node looks neutral | In a co-op session, observe a node no one is gathering | Node should carry no player-specific marker |
| C-2 | Active gatherer indicated | One player begins gathering while another watches | An indicator (progress ring, player tag, or animation) should show who is gathering |
| C-3 | Claim visible to all session members | Verify from each connected client | Every player should see the same claim/active-gatherer state |
| C-4 | Contested state communicated | If the design allows contesting, have a second player attempt to gather the same node | A distinct visual or text cue should signal the contest; it should not look identical to an uncontested gather |
| C-5 | Post-gather ownership clear | Complete a gather in co-op | The gathering player's inventory should update; other players should see the node change to depleted or cooldown state |
| C-6 | Distinction readable without colour alone | Repeat C-2 through C-4 in greyscale | Player-specific markers should differ by shape, position, or icon — not only by colour |

---

## 3 · Edge Cases to Verify

| Edge case | Notes |
|---|---|
| Multiple nodes in close proximity | Prompts and markers should not overlap to the point of illegibility |
| Node spawns during screen transition | Prompt and identity should still initialise correctly if the node appears as the player enters a zone |
| Simultaneous maturity tick and gather attempt | If a node matures while a player is in range, the prompt should appear without requiring the player to leave and re-enter range |
| Maximum player count (4) around one node | All four player indicators should remain distinguishable on a single node |
| Low-bandwidth / high-latency co-op | Claim and contested-state indicators should degrade gracefully (e.g. show a pending state rather than flicker) |
| Browser tab backgrounded and restored | On returning to the tab, node states and prompts should resync without requiring player movement |

---

## 4 · Transfer Notes for Primary Lane

1. **This document is a verification proposal only.** No checks here imply that the underlying feature exists yet.
2. When implementation begins, each check row should be linked to a corresponding test case or QA task.
3. Checks Y-1, Y-2, and C-6 are accessibility-critical; consider prioritising them alongside initial art for nodes.
4. If the herbalism system introduces rarity tiers beyond yield, add a parallel set of checks ensuring rarity is also legible without colour alone.
5. Co-op contested-node rules (first-come, shared, competitive) will affect which of C-1 through C-5 apply — revisit once the design is locked.
6. Any gather-prompt keybind hints should pull from the player's current binding map, not a hardcoded default.

---

*Checklist drafted as a proposal for the Veyrmarch aws-lane documentation track.*
