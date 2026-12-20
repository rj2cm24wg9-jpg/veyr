# Grave Confessor — A3

Base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. This is an elite-only update to the shipped Bone Gate encounter (`wgc`). The 1,100 HP, spawn, model, gate and loot remain unchanged.

This does not implement or approve A1's slot #13 promotion proposal (`a3e37b44`). A future approved promotion should decide whether to reuse or retire the elite's attack and preserve the Bone Gate contract.

**Exclusive drop proposal only:** the **Confessor's Censer Seal**, a non-power trophy. No item, loot row, payout or progression requirement is added.

The four existing drops are guaranteed: 220 Crowns, three Grave Iron, five Grave Dust and two Last Rites Draughts. Each row has chance `1` in `web/server/seed.sql:557–560`; the loot RPC checks each row with `random() < v_r.chance` (`web/server/schema.sql:1713`). A missing drop is not expected random variation.

## Fight

Above 550 HP the Confessor keeps censer and Absolution. At half HP or below, the next attack selection replaces Absolution with **Verdict**; censer stays available. Verdict gives a 1.45 s tell, using a pink line 13 m long and 2.8 m wide. The line locks as the cast nears release; its rectangle is also the hit area, with no padding. Step to either side, dodge, face the Confessor and block, or time a parry with the existing combat rules. An attack already in progress is not changed by crossing the threshold.

## Branch integration

The Confessor appends Verdict without shifting the two prior snapshot indices. Older clients do not recognize the new index. Merge the Confessor-only eligibility check with Mire Witch's and pass the Warlord's phase-specific attack list into that filter. Preserve Redcap's kind-specific picker and shared indicator refactor. Keep Warlord's circle boundary and the Confessor's line boundary scoped to their own attacks.

## Reproduce

Serve production previews of main and branch from loopback. From the branch's `web/`, run `node scripts/grave-confessor-mechanics.mjs --url http://127.0.0.1:PORT/ --out EVIDENCE_DIR` against each preview. Pass `--baseline` for main, repeat each with `--mobile`, and use `--dpr 0.55` for slow software rendering if needed. The probe uses debug loading, placement and damage to reach the real `wgc` and isolate the fight; it uses the real defence inputs, solo loot RPC and Citadel portal. It does not prove an unassisted campaign run, physical mobile or hosted play.

## Results

- TypeScript exited 0; 1,927 full-suite tests and two focused tests passed. The production build completed in 17.96 s. Seed regeneration left no tracked server diff.
- Main and branch passed at 1280×720 desktop and 844×390 emulated touch. All four runs found the gate shut while `wgc` was alive, earned all four seeded rewards and travelled through the gate into the Citadel after the kill.
- The desktop and mobile branch runs both took zero damage from a sidestep, 28 damage from an early block, and zero from timed parry and dodge. The unit test checks the exact rectangle boundary; the browser probe checks clearing the locked line rather than assuming it points straight along a world axis.
- Inspected captures include the baseline circle, branch pink line, mobile parry, desktop dodge, existing rewards and Citadel entry. Local captures: `~/veyr-a3-confessor-evidence/`.
