# Rights evidence: the sixteen ElevenLabs biome and boss tracks (Free plan)

This is the `rights_evidence` file for the 32 delivery files `web/public/audio/music/el-*.opus` and `el-*.m4a` (rows in `Docs/art/ASSET_REGISTER.csv`). Their originals are kept byte-for-byte in `Docs/audio/source/elevenlabs-free/`.

Every row is registered with `web_delivery_ok` = `confirmed`, on the owner's statement below. Until 2026-12-12 they were `pending`.

## The owner's statement

On 2026-12-12, asked how to clear these rows, the owner answered in the Claude Code session that generated them: "My game is private not commercial". The rows were changed to `confirmed` on that statement. ElevenLabs is credited in `CREDITS.md` in case the Free plan requires attribution.

## What is known

- Generated on 2026-12-12 at the owner's request, through the ElevenLabs connector (Flows canvas, model `eleven_music_v2_5`, instrumental, 40 s each, one take each). The prompts are in `Docs/audio/AUDIO_MANIFEST.md`.
- The ElevenLabs account was on the **Free** plan when they were generated: the connector's usage call reported tier `free`, status `free`, 10,000 credits a month. The sixteen tracks used 9,600 of them.
- The originals are MP3, 192 kbps, 48 kHz, stereo, 40.0 s.

## What is not known

- What ElevenLabs' Music Terms allow for **Free-plan** output. The Music Terms could not be read from this session (`elevenlabs.io` is not reachable here). `Docs/audio/RIGHTS_ELEVENLABS.md` quotes only the Starter column; it says nothing about the Free plan.
- So whether Free-plan music may be delivered in this browser game, and with what attribution, is unconfirmed.
- Section 1.5 of the terms, as quoted in `RIGHTS_ELEVENLABS.md`, says output stays under "the plan in effect when that Output was created". Read that way, upgrading the plan later would not change these files' rights. Tracks generated again after an upgrade would be covered by the new plan.

## What would change this

The statement says the game is private. When it was recorded, GitHub reported the `veyr` repository as public, so these files can be downloaded from it by anyone. If "private" matters under the Free-plan terms, that needs checking.

If the game is ever sold, carries ads, or is otherwise commercialised, the statement no longer holds. Do one of these:

1. The owner reads the Free column of Exhibit A in https://elevenlabs.io/music-terms, records here what it permits (with the date it was read), and, if it covers this game, keeps the 32 rows `confirmed` and records the evidence here, adjusting the attribution in `CREDITS.md` if the terms ask for different wording.
2. The owner moves to a paid plan, the same prompts are generated again, and the new files replace these, with the evidence recorded as in `RIGHTS_ELEVENLABS.md`.
3. The tracks are removed: delete the 32 files and their rows, and remove the `el_*` entries and their cues from `web/src/audio/manifest.ts`. Scenes then fall back to the earlier music.

This file is not legal advice and is not a statement from ElevenLabs.
