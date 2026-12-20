# Bone Gate Watch — A3

Base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. This slice targets only the existing Wasteland sentries `wk1` and `wk2`. The Unrelieved Watch still counts two undead knights; only the Grave Confessor (`wgc`) opens the Bone Gate.

**Exclusive drop proposal only:** the **Unrelieved Watch Pin**, a commemorative trophy. No item, drop row or progression requirement is added.

## Fight and progression

At full strength the two knights use their original Cleave and Sweep. When either falls to half HP (190 of 380 in solo), both start selecting **Watch Line** instead of Cleave. A surviving sentry stays on alert while its partner is dead. Sweep is unchanged. The pair uses the existing one-at-a-time melee turn limit: each can threaten from a different angle, but it waits if the other is winding up or striking nearby.

Watch Line is a stationary, pale-blue line 4.4 m long and 2 m wide, with a 1.45 s wind-up and the original 42 raw damage. The last part of the wind-up locks the direction; the damage uses the drawn rectangle. Dodge or step sideways to avoid the line, face the attacker to block, or use the normal parry window.

The Watch quest and loot still count the underlying undead knight kind. Both sentries have their original HP, positions, model and rewards. Per kill, 50 Crowns are guaranteed, one Grave Iron has a 50% chance, and one Black Iron has a 40% chance (`web/server/seed.sql:550–552`). The unchanged loot RPC rolls the optional rows independently. Neither sentry grants `citadel_gate`; the four Citadel knights retain their original attacks.

## Merge notes

- **Deserter, Standard Bearer, Armoury Captain, Redcap, Rocking Horse, Warlord, Mire Witch, Grave Confessor, both Tower Necromancer branches, Flintfang:** a read-only merge preview found conflicts in `mobs.ts`. Keep each encounter's own key/kind predicate, variant hit geometry, and attack selection. Keep existing snapshot indices by appending variants to their own configurations. The two Necromancer variants are alternatives for the same `wn1`; do not integrate both.
- **Dirge, Siltbound Lurker and Waylay:** also touch `mobs.ts`, but merged textually in the preview. Keep those previews' opt-ins and the Watch partner lookup separate; recheck combat behavior once combined.
- **Kennel Echo, Ashglass Revenant, Brackenhorn, Burrlock, Kilnbreaker, Lampsnuffer, Latchjaw, Tollbreaker and elite stingers:** no `mobs.ts` edits in the audited refs. Preserve their separate preview, proposal or audio wiring. The older Warlord visual-evidence branch does conflict in `mobs.ts`; it is not the `wl1` mechanics branch.

## Reproduce

Serve production builds of main and branch on loopback. From branch `web/`, run `node scripts/bone-gate-watch-mechanics.mjs --url http://127.0.0.1:PORT/ --out EVIDENCE_DIR`, with `--baseline` on main and `--mobile` for 844×390 emulated touch (desktop is 1280×720). The probe moves a fresh browser-local solo character to the active quest step without seeding kills, loot or flags, then exercises the shipped spawns, normal claim path and gate check. Unassisted quest acceptance, physical mobile and hosted co-op are not covered.

## Verification

Main and branch passed on desktop and emulated touch. In each run the two claims moved the objective from 0/2 to 1/2 and then to the Citadel entry objective, but the gate stayed shut with the Grave Confessor alive. On branch, the full-health partner used Watch Line while the wounded sentry was still alive. Against the surviving sentry, a block took 25 damage; a sidestep, parry and dodge each took zero. The inspected `*-paired-line.png` captures show the blue rectangle in both viewports; the `*-loot-and-credit.png` captures show the quest advancing.

Each claim paid 50 Crowns. Across four main kills, Grave Iron and Black Iron each dropped twice. Across four branch kills, Grave Iron dropped once and Black Iron twice. These results vary within the unchanged 50% and 40% per-kill chances.
