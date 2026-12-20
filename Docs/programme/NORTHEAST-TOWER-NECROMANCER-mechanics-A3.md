# Northeast Tower Necromancer — A3

Base: `fd3d55642787dcfcf01a72c11d3dd0fedf89f864`. Only the existing 260 HP `wn3` at Wasteland-local (92, 96) changes. At 130 HP or less it trades Soulfire for **Pall Curtain**; Claw remains available.

Pall Curtain warns for 1.4 seconds, then hits a 6 m × 1.9 m band across the caster's facing, centered 6 m ahead. It stops tracking in the last 30% of the tell. Step short or long, move past an end, or use the normal dodge, block or parry. The hit does 36 raw damage. Warning and damage use the same rectangle, not the melee-facing Watch Line or the player-targeted Cinder Pyre.

Spawn, HP, model, rewards, quest and gate are unchanged: any two of the three tower kills satisfy *Silence the towers*, and only the Grave Confessor unlocks the Bone Gate. The existing reward is 60 Crowns and three Grave Dust, plus independent 30% rolls for one Greater Draught and one Ember Shard.

**Proposal only — Pallglass Sigil:** a trophy from `wn3`. No item registration, loot chance, grant, seed, or schema change is included.

## Merge notes

- A3 East-Tower `3519676` and A1 Tower Necromancer `7f038e2` both target `wn1`; reconcile those in the merge queue rather than merging both. This branch targets only `wn3`. If choosing a `wn1` implementation, preserve the original Claw/Soulfire slots, and compose the independent keyed selectors and geometry paths. A2's `cn1` proposal is separate as well.
- Bone Gate Watch, Citadel Nave Guard, Confessor, Warlord, Lanternvein, and the Keep Knight variants can overlap in `mobs.ts` imports, selection, warning dispatch, hit geometry, and snapshot encoding. Keep base behavior as the fallback, and use the same per-spawn attack list for selection and both snapshot directions. Do not merge a shared renderer change to implement this attack.

## Local reproduction

From `web/` after a production build and Vite preview, use `timeout -k 2s 478s node scripts/northeast-tower-necromancer-mechanics.mjs --url http://127.0.0.1:4173/ --out <evidence-dir>`. Add `--mobile` for 844×390 touch instead of 1280×720 desktop, and `--baseline` for the main build. The probe uses debug placement and damage and a disposable browser-local quest fixture, not hosted co-op or an unassisted campaign run.
