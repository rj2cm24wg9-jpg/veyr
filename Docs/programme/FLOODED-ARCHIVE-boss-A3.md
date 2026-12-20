# WIP — Flooded Archive boss: The Keeper of the Dry Page

**Status:** A3 owns campaign slot #8; branch-only. Base: `fd3d55642787dcfcf01a72c11d3dd0fedf89f864`. This checkpoint records the design and implementation plan only; the fight is not implemented or verified.

## Chapter evidence

[Second Bell, chapter 8](https://app.notion.com/p/43c9e6f3587b81179908c0a32a537aa0) places the Keeper in the Flooded Archive beneath Drear (campaign tier 8, Layer 3), after **The Reed Marshal** and before **The Widow of the Kiln**.

- **Trail and trigger:** Use the muster seal to enter, drain the reading room, then align the two rolls with the fixed mirrors or a frame built from a Glass Pane and orichalcum hinge. The dry page rises and folds into a bird.
- **Fight:** Find the true page by its dry reflection, pin it beneath the press, dodge rising ink, and turn bookcases into walkways. In the final phase, the Keeper copies the player's last three actions; feint, move, and strike its exposed binding.
- **Victory and onward route:** The Palimpsest Bow marks the real target among illusions. Recover a furnace warrant and a diagram for reading echometal veins. A copyist posts the evacuation roll in Drear. A lamp reveals the warrant's maker's stamp, which points down the dry service tunnel; the archive directory supplies a second route. The Missing Leaf, Bookworm Queen, and the Eraser stay optional.
- **Tuning:** The chapter does not specify HP. Propose a value between the neighbouring bosses after checking their latest supported targets; call out any unapproved numbers.

## Next steps

1. Build a standalone client fight preview: chapter-aligned phases, illusions, arena hazards and interactions, bounded final-phase action replay, and proposed party scaling and enrage. Use existing combat defenses and CC0 models already in the repo. Keep the telegraph and strike geometry in a shared rules module and cover footprint, direction, and phase behavior with unit tests.
2. Exercise the real client at desktop 1280×720 and mobile 844×390, with an eight-minute cap per run. Measure warnings from onset and inspect pulled-back screenshots. Run TypeScript, the full and focused tests, production build, and diff checks; verify the tracked seed is unchanged.
3. Publish the implementation, test results, and any remaining blockers on this branch. Do not weaken existing tests.

## Approval and merge boundaries

- Charlie chose the Flooded Archive chapter's Keeper for A3. B1's [Istren / Tide Scribe slot #8 proposal](https://github.com/rj2cm24wg9-jpg/veyr/blob/8d1811f8461b8445445abfb42cb69fbe256845e6/Docs/design/boss-slot8-proposal.md) is superseded. **Do not merge both as slot #8.**
- No DB, seed, migration, campaign gating, or shipped registration changes. Boss registration and game wiring, reward item IDs and payout, the muster-seal gate, and the onward furnace/echometal unlock need separate approval. The preview must not grant persistent items, flags, or quest progress.
- Coordinate predecessor and successor flags with the Reed Marshal and Widow of the Kiln owners before integration. Preserve legacy progress and the chapter's repeat-entry and one-payout contract. Keep shared renderer, harness, and post-processing unchanged.
