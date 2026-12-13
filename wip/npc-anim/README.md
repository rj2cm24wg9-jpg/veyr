# NPC animation WIP (not for merge as-is)
Built on PR #54 head 97bbc95. Covers the 5 walking Meshy NPCs (Brannoc, Harl, Old Mabry, Aldo, Hob):
- engine/retarget.ts: cross-rig retarget (hero Idle_11/Idle_6 + Blender talk clip -> NPC rigs), grounded.
- engine/gait.ts: stance-foot speed measurement; walk/run playback rate = speed / clip speed; run above 2 m/s.
- play/npc-movement.ts + npcs.ts: runSpeed 3.2 m/s on trips > 14 m (10 m going home); greet once then Talk loop.
- npcdress.ts: Meshopt decoder in bodies2 (also PR #75 on main); idle/talk/run clip selection.
- public/models/shared_npc_anim_talk.glb: Blender 5.3 talk loop (web/scripts/talk.py), CC0 own work. Mixamo skipped (no Google sign-in in env).
- lumber/outrider GLBs: emissiveFactor 0, specularColorFactor 1 (white-glow fix) + build script + asset test.
Open: in-game visual check (VM had no GPU; checked in wip/npc-anim/viewer only); Harl talk is subtle;
remove MESHY_NPC02_TEST_MODELS_DIR override hook in meshy-npc02.assets.test.ts; rebase onto main once #54 merges.
Tests at time of commit: full web suite 916/916, asset gate 0 failures, tsc + vite build pass.
