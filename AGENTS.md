# Veyrmarch — agent instructions (all lanes)

**Read `CLAUDE.md` in the repo root first — it is the single instruction file for every lane**
(Claude, Codex/Astra, AWS, Copilot). This file exists only so non-Claude agents find it;
do not duplicate rules here, they drift.

Essentials if you read nothing else: the game is made in Godot 4.8 in `native-godot/`, for Xbox first; `web/`
(Three.js) is backup and reference, no new work there; look a system up in `native-godot/MIGRATION.md` before
building it. Visible playable improvement first; max two open feature branches, one merge at a time, never
force-push, never weaken tests; classify failures against main; completion = merged, packaged for Xbox and seen
running, and nothing is said to work on a console that was not seen there. Painted Dusk art direction; £0 default
(graphics £16/£20 spent, audio £0); Drive-first licence-checked assets (Meshy CC-BY-4.0, Quaternius QAL
quarantined, ElevenLabs recordings held out of packages); saves and ids never lose or rename anything; no live DB
migration without Charlie's explicit approval. Lovable must not write game code. AWS lane: small
tasks/licence/data only, credits only, stop at £22 credit remaining, never card/Marketplace spend.
