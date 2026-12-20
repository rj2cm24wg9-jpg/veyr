# West Tower Necromancer — A3

Base: `fd3d55642787dcfcf01a72c11d3dd0fedf89f864`. Only `wn2`, the 260 HP caster at Wasteland-local `(-96, 70)`, changes. At 130 HP or less, **Twin Seals** replaces Soulfire. Claw remains available.

Two amber sigils warn for 1.4 seconds, then strike together. Their centers are 5.5 m and 10.5 m ahead of the caster; each visible disk has a 1.65 m radius, leaving a 1.7 m safe gap. The cast stops tracking in the final 30% of the tell. The disks share one hit check: a player in either takes 36 raw damage, subject to the normal dodge, block and parry rules. This is neither Cinder Pyre's aimed circle nor Pall Curtain's transverse band.

HP, spawn, model, loot, quest progress and gates are unchanged. Any two tower kills satisfy *Silence the towers*; the Grave Confessor still controls the Bone Gate. The existing payout is 60 Crowns and three Grave Dust with independent 30% rolls for one Greater Draught and one Ember Shard.

**Proposal only — Forked Wax Seal:** a trophy from `wn2`. No item registration, award, seed or schema change.

## Merge notes

- A3 East Tower (`3519676`) and A1 Tower Necromancer (`7f038e2`) both target `wn1`; choose one before integrating. A3 Northeast Tower (`e090285`) targets `wn3`; this branch targets only `wn2`. Preserve the shared Claw and Soulfire slots and compose per-spawn attack selection, snapshot encoding/decoding, warning and hit dispatch. Keep the west tower's second decal in the release path for death, stagger, reset and network transitions.
- Other elite branches and A2's `cn1` proposal may overlap in `mobs.ts`. Retain unkeyed warnings and attack lists as the fallback; no shared renderer change is needed.

From `web/` with a production preview running: `timeout -k 2s 478s node scripts/west-tower-necromancer-mechanics.mjs --out <evidence-dir>`. Add `--url` for a different local preview, `--mobile` for 844×390 touch, or `--baseline` to test main. The probe uses debug placement and damage with a disposable solo quest fixture, not hosted co-op or an unassisted scenario.
