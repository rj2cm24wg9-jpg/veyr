# WIP — Flooded Archive boss: The Keeper of the Dry Page

**Status:** A3 owns campaign slot #8; branch-only standalone preview. Base: `fd3d55642787dcfcf01a72c11d3dd0fedf89f864`. Start Vite from `web/` and open `/dev/flooded-archive.html`. This is a dev-only entry point, not part of the shipped build or campaign.

## Chapter evidence

[Second Bell, chapter 8](https://app.notion.com/p/43c9e6f3587b81179908c0a32a537aa0) places the Keeper in the Flooded Archive beneath Drear (campaign tier 8, Layer 3), after **The Reed Marshal** and before **The Widow of the Kiln**.

- **Trail and trigger:** Use the muster seal to enter, drain the reading room, then align the two rolls with the fixed mirrors or a frame built from a Glass Pane and orichalcum hinge. The dry page rises and folds into a bird.
- **Fight:** Find the true page by its dry reflection, pin it beneath the press, dodge rising ink, and turn bookcases into walkways. In the final phase, the Keeper copies the player's last three actions; feint, move, and strike its exposed binding.
- **Victory and onward route:** The Palimpsest Bow marks the real target among illusions. Recover a furnace warrant and a diagram for reading echometal veins. A copyist posts the evacuation roll in Drear. A lamp reveals the warrant's maker's stamp, which points down the dry service tunnel; the archive directory supplies a second route. The Missing Leaf, Bookworm Queen, and the Eraser stay optional.
- **Tuning (proposal only):** 1,340 solo HP and +61.5% of solo HP per additional player (up to four). That stays between the current Reed Marshal draft (1,300, +60%) and Widow draft (1,380, +63%) at each party size. Add `?party=4` to preview the scaled pool; this does not simulate networked allies. Ink starts at 65% HP, the three-action copy at 35%, and recovery speeds up at 15% without shortening any tell.

## Preview scope

- The fixed-mirror trigger, page illusions, press, rising ink, rotating bookcases and three-action replay are playable. The dry reflection singles out the true page; false pages are decoys, not extra combatants. Rotate the shelves from the south approach to keep the middle route dry. A copy freezes its three actions at the start of the sequence and exposes the binding after the last tell resolves.
- The standalone controls use the existing light-roll timing and mirror the shield block and parry timings without changing the game's combat systems. All warning disks and hit checks consume the same world-space footprints. The reader and Keeper borrow the repo's CC0 KayKit Adventurers knight and mage; there are no new assets.
- The **Palimpsest Bow**, **furnace warrant**, **echometal reading diagram**, copyist and **evacuation-roll** consequence are doc-only proposals. The preview clears no flags and pays nothing.
- The probe launches the actual dev preview with a deterministic clock, not a mock fight. From `web/`, run `timeout 8m node scripts/flooded-archive-preview.mjs --viewport desktop --out <evidence-dir>` and repeat with `--viewport mobile`. Add `--url` with the preview URL ending in `?probe` if using a port other than 5188.

## Approval and merge boundaries

- Charlie chose the Flooded Archive chapter's Keeper for A3. B1's [Istren / Tide Scribe slot #8 proposal](https://github.com/rj2cm24wg9-jpg/veyr/blob/8d1811f8461b8445445abfb42cb69fbe256845e6/Docs/design/boss-slot8-proposal.md) is superseded. **Do not merge both as slot #8.**
- No DB, seed, migration, campaign gating, or shipped registration changes. Boss registration and game wiring, reward item IDs and payout, the muster-seal gate, and the onward furnace/echometal unlock need separate approval. The preview must not grant persistent items, flags, or quest progress.
- Coordinate predecessor and successor flags with the Reed Marshal and Widow of the Kiln owners before integration. Preserve legacy progress and the chapter's repeat-entry and one-payout contract. Keep shared renderer, harness, and post-processing unchanged.
- Follow-up campaign integration needs an earlier-boss check even on the tunnel route, no second cost after cancelling or failing, reconnect-safe victory, one payout per eligible character, and a playable path with both detours skipped. None of those persistent behaviors is implemented by the preview.

### Standalone handoff at b7424c7

Six encounter and rule tests passed, as did TypeScript. Ran scripts/flooded-archive-preview.mjs in desktop and mobile modes against local Vite with Playwright 1.62.1 / Chromium 156. Both 1280×720 and 844×390 passed through victory without rewards or progress. Inspected four images per viewport. Rising Ink shows three warning outlines over the shelf lane, with the centre removed on the dry walkway. Copied strike, guard and movement each reported a 0.9-second simulated warning.

The preview uses one fixed camera and scripted input including keyboard movement in mobile mode. Native touch-only completion, game cameras, multiplayer and campaign persistence remain unverified. The master chapter calls this slot 8. Reconcile the names used for adjacent chapters here with the earlier Reedbound Herald and Vaskra assignments before using any predecessor flags. Keep Drear, identity, art, registration and reward decisions with Charlie.
