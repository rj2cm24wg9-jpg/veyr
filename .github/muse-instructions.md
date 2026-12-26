# Veyrmarch — Copilot instructions

Full rules: `CLAUDE.md` in repo root (single instruction file; `AGENTS.md` points there).
Dark-medieval action RPG for Xbox, made in Godot 4.8 (GDScript): the game is `native-godot/`, the console app
`xbox-native/`. `web/` (three.js, live at veyrmarch.vercel.app) is backup and reference only. Improve existing
systems; never restart, never sacrifice functionality/multiplayer for visuals.

- Look a system up in `native-godot/MIGRATION.md` before building it; rules go into `Realm`, tables come from the exporter,
  ids never change. Static types everywhere; nothing is loaded, made or freed during a fight.
- Visible gameplay first, nearly-finished first; max two open feature branches, one merge at a
  time; never force-push; never weaken/delete tests to go green.
- Targeted test once while iterating, full suite (`native-godot/tests/run.sh`) once at end. The `godot` check is green before a
  merge. Classify failures against main from readable logs.
- Done = merged, packaged for Xbox, seen running. Never claim a console result or a frame rate nobody saw on a named console.
- Everything playable with a controller, readable on a television, inside the safe area. MP and save/reload intact.
- Painted Dusk: painterly, warm amber light, cool violet shadows, bone/soot/moss/copper/antique
  gold; never photoreal/Roblox-like. 60 fps is 16.6 ms, scripts and physics under 5 ms on a Series S.
- £0 default; graphics cap £20 lifetime (£16 spent, £4 left), audio £0. Assets Drive-first,
  licence-checked: Meshy CC-BY-4.0 + attribution, Quaternius QAL quarantined, permissive reuse only, no ElevenLabs recordings in a package.
- No live DB migration without Charlie's explicit approval. Preserve item/save IDs.
- Pilot measurement per task: credits, time, quality, test success, merge result, visible improvement,
  supervision needed. Escalate money/security/migrations/licence exceptions to Charlie.
