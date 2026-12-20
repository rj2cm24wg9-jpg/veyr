# V10 farming — stopped by terrain-first redirect

- Based on `cb866a3fe6b39af73717a909012827a72ee5b993`. Incomplete and untested; do not merge.
- Audited homestead placement, the Single Player PGlite homestead JSON, existing Wheat sources, Campfire Flatbread and hunger. The WIP adds a homestead plot and optional `plantedAt` to its saved piece, uses Wheat as seed, and drafts transactional sowing/harvest and interaction prompts. No migration or shared-world change was intended.
- Still needed: finish and verify the clock integration, remove unused imports, integrate real plot/growth artwork, test yield and persistence, measure Low, and verify the full game flow and screenshots.
- Drive candidates (not shipped): [Kenney Nature Kit](https://drive.google.com/file/d/1-6PCqbA4wtdnX5pmYo6lBGXW7GavqynO/view), `kenney_nature-kit/crops_dirtDoubleRow.glb`, `crops_wheatStageA.glb`, and `crops_wheatStageB.glb` (CC0; bundled License.txt); [Free Assets / 10_VEGETATION / kenney_wheat_01.glb](https://drive.google.com/file/d/1ShKZC8H2zh8T9Vffb1soRFVTyeNxzwzs/view) (CC0, catalogue overlap). Raw candidates are staged under `/home/ubuntu/evidence/farming/`.
