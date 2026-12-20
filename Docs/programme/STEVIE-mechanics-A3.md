# Stevie #15 — Burger Land encounter

Branch-only from `cb866a3fe6b39af73717a909012827a72ee5b993`. Charlie approved Stevie as the hardest and final boss; moving or gating his current encounter is a separate decision.

## Authority, access and reward

- `web/src/game/play/bosses/stevie.ts` configures the shared Finlay duel with Stevie's rig, flipper, dialogue and outgoing damage tuning. The Griddle remains at Burger Land's (0, 72); Tanic and Hearthfen are separate content. Neither the route nor quest state changes in this slice.
- `web/src/game/Game.ts` already closes the shared Burger Land portal when the realm has no Stevie boss row. Retain the shipped solo route and ability to return through the bun arch. Do not apply `web/server/migrations/STEVIE-01.sql`; it is generated seed data for existing realms, including the zone, doors, boss and item definitions.
- `BOSSES.stevie`, the regular seed and STEVIE-01 all set 900 HP. `vm_boss_hit` rejects an absent boss row, checks the member's position, prices and throttles hits, and mutates one realm HP pool. `vm_boss_reset` sizes that pool from the seeded boss and party lock. Preserve these values and paths rather than creating a client-only HP mismatch.
- No item or payout change: Finlay's shared duel doesn't own the reward; Stevie's existing boss row grants Stevie's Flipper and two Greater Draughts, 1,100 XP and 250 crowns. The server's grant ledger remains authoritative.

## Drive-first asset audit

The shipped `web/public/models/shared_boss_stevie_a.glb` is derived from [Stevie.zip](https://drive.google.com/file/d/1X7pJvI7sM3plQHGd7akJI6IoPlw_i_1y/view), in Meshy stuff / Character Skins. `Docs/art/RIGHTS_STEVIE_01.md` records the owner-supplied Meshy CC BY 4.0 attribution in `CREDITS.md` and the KayKit Adventurers CC0 skeleton and clips baked in Blender. The rights record does not provide the original Meshy source page or author. Reuse the shipped rig without binary changes or new Blender work.

## Final-boss mechanics

| Phase | What changes |
| --- | --- |
| The lunch rush | Keeps the opening flipper duel intact. Read the existing flipper warnings and use the normal dodge, facing block, or parry. |
| Apron off (<60%) | A single kitchen crew wave joins at the end of the phase transition: one at party sizes 1–2, two at 3–4. The griddle sweep fixes its origin and aim for a 0.95 s warning; its 9 m by 3.1 m marker is the area tested at impact. Step aside, dodge, face the source and block, or parry during the existing timed guard window. |
| Order up (<25%) | Keeps Stevie's original rite and recovery, then combines the sweep with a 2.8 m heat circle under the targeted fighter. The heat resolves after 2.15 s, is unblockable and can be avoided by leaving the circle. |
| Full Heat (≤18% in phase three) | A HUD label and callout mark enrage. Sweep damage goes from 32 to 42 and the cooldown from 4 to 2.6 seconds, before the next clear opening in the duel. |

The final pressure comes from overlapping decisions, not inflating entry-phase damage or making existing story content a harder gate. Kitchen crew, sweep timing and locked geometry travel on the existing boss snapshot, and the runner owns their damage. The adds are ordinary combat targets, not new realm loot sources. This is a mechanics target for #15, not a comparative playtest against all 15 bosses.

## Decisions for Charlie

1. **Proposal only:** once Stevie is gated as the finale, set solo/base HP to **3,200** (Grave King: 2,600), with the normal realm party multiplier. Decide how existing solo worlds and prior victories carry over before changing the seed or stored HP.
2. Approve where the finale belongs and what unlocks it; the current Burger Land transition stays unchanged.
3. Approve a separate rollout plan for STEVIE-01 and hosted parity before making Burger Land available to shared realms that lack it.

## Verification and tracker evidence

- TypeScript exited 0; `npm test` passed 1,922 tests, with none failed or skipped. The focused Stevie, quest and boss RPC run passed 181 tests, including existing Burger Land round-trip and Flipper contract tests and the shared 1–4 fighter pool tests. `npm run build` completed in 29.58 s. `npm run seed` left the tracked seed and migrations unchanged.
- `web/scripts/stevie-mechanics.mjs` passed against main and this branch at 1280×720 desktop and 844×390 mobile emulation. Both runs drove solo boss-hit RPCs through all three phases to the existing victory screen, with exactly one Flipper and two Greater Draughts. The branch also checked the kitchen crew, overlapping griddle sweep and heat, and the Full Heat boss-bar label. Screenshots: `~/veyr-a3-stevie-evidence/{before,after}/{desktop,mobile}-*.png`.
- Debug-assisted fights verify the encounter presentation and solo reward path, not real-player defence timing, physical mobile, hosted multiplayer or runner handoff, or relative difficulty. GPU frame time and draw-call delta were not established.
- [S03 · First boss pilot](https://app.notion.com/p/43c9e6f3587b81c09cebd4fe34f21c15) was Queued, Order 34, Needs S02 / E08 pilot. It calls for one-time recipe/material/deposit unlocks and co-op reconnect/reload; this branch does not clear that acceptance gate. Tracker accessed read-only.
