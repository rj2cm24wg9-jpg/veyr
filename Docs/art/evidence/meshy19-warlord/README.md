# MESHY-19 follow-up: warlord wiring evidence

Change: the redcap spawn `g4` (overworld deep forest, -43, 96) wears the shipped Ironclad Orc Warlord
(`shared_boss_warlord_ironclad.glb`) on its own four clips. Visual only: redcap stats, AI, collision and loot are unchanged.

Method: production builds of `main` (3887ab3) and this branch, `vite preview`, headless Chromium (SwiftShader), Low tier,
1280x720, `?bench=1&freeze=1&seed=1&tier=low`, god mode, median of 10 frames after load. Counts are valid; frame time is not
(software GL).

| View | main: calls / tris | this branch: calls / tris |
| --- | --- | --- |
| Hearthfen square (bench view 1) | 157 / 451,678 | 157 / 451,678 |
| g4 camp, behind the hut (`*_warlord_g4.jpg`) | 148 / 518,607 | 148 / 545,905 (+27,298 tris, +0 calls) |
| g4 camp, close-up (`after2_warlord_closeup.jpg`) | n/a | 144 / 525,538 |

Hearthfen is unchanged (the warlord is one mob, only drawn near its camp). One instance, 30,234 tris, one draw call per
part, replacing the orc shield-bearer body. Low is unchanged in calls and +5% tris in that one view.

Screenshots: `before_*` = main, `after_*` = this branch.
