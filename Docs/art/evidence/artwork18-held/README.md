# Artwork 18: held seax and steel buckler

In-game (Low tier, headless software GL, `?bench=1`, 1280x720), player wielding `wpn_steel_dagger` (seax, handslot.r)
and `arm_home_band_shield` (steel buckler, handslot.l), camera 1.9-2.4 m from the player.

- `before_tune_*`: seax at scale 0.9, grip offset y 0.18. The blade ran about 0.51 m, longer than the 0.43 m dagger it stands in for.
- `after_tune_*`: seax at scale 0.75, offset y 0.17: grip in the hand, blade dagger length.

Final values (`GLB_HELD` in `web/src/game/play/weapons.ts`):

| Item | rot | at | scale |
| --- | --- | --- | --- |
| `wpn_steel_dagger` (seax) | x -90 deg | 0, 0.17, 0 | 0.75 |
| `arm_home_band_shield` (buckler) | x +90 deg | 0, 0, -0.101 | 1.5 (unchanged) |
