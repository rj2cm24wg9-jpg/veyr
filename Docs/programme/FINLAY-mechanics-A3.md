# Finlay #11 — Black Keep encounter

Branch-only work from main `cb866a3fe6b39af73717a909012827a72ee5b993`. No PR, deployment, migration, gating change, or asset import. This is an upgrade to the shipped encounter rather than a new encounter framework or a change to the story order.

## What ships today and what changes

| Area | Main | Finlay branch |
| --- | --- | --- |
| Place and order | `data/bosses.ts`: the Black Keep's broken ring, local centre (0, 124), radius 16; 1,500 HP. `data/world.ts` already places Black Guards earlier in the Keep. | Unchanged; arena reinforcements do not replace the Keep's existing guards. |
| The captain | `play/bosses/finlay.ts`: guard, quick riposte and two- or three-part sword combos; the sword warning and hit cone could drift as Finlay moved. | Holds the telegraph origin, locks aim halfway through the warning and preserves the same sectors through contact. Longer tells and a 0.5 s riposte warning. Use a timed parry, hold block while facing him, or dodge/leave the sector. |
| Helm off (<60%) | More mobile with a lunge and leap; the lunge warning was narrower than the moving damage radius. | A one-time Black Guard summons when the helm transition finishes: one at 1–2 fighters, two at 3–4. The lunge sweeps the marked rectangular lane and clips the preview and sweep together at obstacles and the ring boundary. The leap gives a 0.55 s windup, locks the landing target early and preserves the 2.8 m marker until impact. Lunge and landing can be dodged or blocked, not parried. |
| The rite (<25%) | A staggered circle is sent to each player in the ring, with recovery after the rite. | Expands the circles from 2.2 to 2.6 m and shortens warning from 5 to 3.2 s. Leave the circle; it cannot be blocked or parried. |
| Last stand (≤15%) | Phase three kept its normal timing. | Explicit boss-bar label, floater, stronger warning colour, faster recovery cadence and 20 s (instead of 45 s) before another rite. No damage or HP increase. |

Finlay's 1,500 HP lies between Boe (720) and the Grave King (2,600). The guard counter, three chaining sword hits, phase-two reinforcement pressure and timed arena circles give #11 more overlapping decisions than Boe. Readable lock windows, a capped one-time wave and a recovery window after the rite limit that pressure. These are tuning choices, not measured ranking. Grave King and Stevie instantiate the same base class; Finlay-only changes are selected by boss ID and neither variant's tuning is touched.

## Authority and rewards

The zone runner continues to own AI and outgoing attacks; puppets receive boss snapshots and the optional Black Guard mob snapshots. A promoted runner carries the existing guards forward via `setPuppet`; a death/reset clears them. The guards are encounter adds, not new registered realm loot sources. Their count uses the existing locked realm party size, with the same fallback as the shared party API. The existing `Pressure`, player dodge/block/parry, hazard delivery and party damage paths are unchanged.

`web/server/schema.sql` (`vm_boss_reset`, `vm_boss_hit`, `vm_grants`) remains authoritative for the shared pool, damage **dealt to the boss**, and once-per-character rewards. The client runner still simulates outgoing boss attacks and uses the existing scaling values; this change does not move player damage onto the server. Finlay's existing unique longsword (`wpn_finlay_longsword`, Captain's Riposte) and five Black Knight armour pieces remain the payout. Keep access and Finlay's flag on the stair to the Waste are unchanged; his own rewards are not required for the fight.

## Drive-first asset check

- The [vault](https://drive.google.com/drive/folders/1qHk95WAQQpxIRU10U34tHECygbMZhzpe) includes the master catalogue; the connector truncated its bulk download. Drive name search and the [Meshy Character Skins folder](https://drive.google.com/drive/folders/1DKpjAv4iAYfpPJ_xHULasVF4OkXIF4fr) identify the [Finlay GLB](https://drive.google.com/file/d/1RYnglvZwJhz3sALN0m4f9xfX-W2uyRio/view). The [B2 rig handoff](https://drive.google.com/file/d/1hV7NTG4HTUauGyLagTks2HrRjdctzs5C/view) and B2's proposed register record Meshy CC BY 4.0. This is separate skin work, not a CC0 replacement for this slice; retained the shipped knight.
- Exact-file CC0 was not verified for [Mint's Black Armored Knight](https://drive.google.com/file/d/1ZFqBKX-E7S0vXcVdNqKBK_G9_OFgGude/view), [Vinish's Black Knight](https://drive.google.com/file/d/1YMZ9zRHRfRSRiAicrRapXsC57wbl_N2f/view), or the [Humanoids Black Knight FBX](https://drive.google.com/file/d/13-STs_k5f8fLnVbmIs2HiYn89dJsPX0g/view); no candidate imported, so no Blender work for A3.
- The B2 rig branch (`e302d4f`) touches `finlay.ts` to load the model; coordinate the eventual integration with B2. Cookie and Boe change different files. The older Bram/Grave King branch inspected (`6577828`) is already in main. No branch dependencies.

## Verification and handoff

The dedicated `web/scripts/finlay-mechanics.mjs` uses the shared harness on localhost. It drives two fresh solo installs per build (1280×720 desktop and 844×390 touch/mobile emulation) with debug-assisted positioning, levelling and strikes through the real local boss-hit RPC. That is not an input or difficulty playtest.

- TypeScript exited 0; `npm test`: 1,922 passed, 0 failed. The focused Finlay rules and RPC run passed 175 tests (including one shared health pool for each of 1–4 fighters and once-per-character payout). The production build completed in 44.30 s.
- The browser script passed on both devices against baseline and branch. It asserted the rite radius (2.2 on main, 2.6 on the branch), the branch's Last Stand HUD, and exactly one longsword and each Black Knight piece in the solo inventory. Both sets of screenshots were inspected. Evidence: `~/veyr-a3-finlay-evidence/{before,after}/{desktop,mobile}-{sword-warning,helm-off-guards,gap-closer-warning,rite-hazard,finale,victory}.png`.

[Spec 05](https://app.notion.com/p/43b9e6f3587b81069371ea5b2fa581fd) calls out the shared encounter framework and both-camera/co-op pilot. [S03](https://app.notion.com/p/43c9e6f3587b81c09cebd4fe34f21c15) was Queued, Order 34, Needs S02 / E08 pilot, with co-op reconnect and a one-time recipe unlock still required. Read-only; no Notion edits.

No new approval is needed for a local review of the mechanics. Do not conflate it with the asset integration, hosted co-op and runner-handoff verification, physical mobile, actual player timing for the three defences, recipe unlock/reconnect, gating changes, or completion of the 15-boss balance pass.
