# Rights evidence: Stevie's recorded voice lines (STEVIE-04)

This is the `rights_evidence` file for every delivery file under `web/public/audio/vo/` (rows in `Docs/art/ASSET_REGISTER.csv`).

## How they were made

- Generated on 2026-12-18 with ElevenLabs text to speech (model `eleven_v4`) through the project owner's own ElevenLabs connector, at the owner's request ("use evelven labs or a connector to make a fight cut scene before the fight"), in a Claude Code session working in this repository.
- All three on one ElevenLabs Flow in the owner's workspace, "Veyrmarch – Stevie cutscene" (flow id `OdOIvWffd9WJzFmm2Hnu`). One take each.
- Voice: "Callum - Husky Trickster" (voice id `N2lVS1w4EtoT3dr4eOWO`), one of ElevenLabs' own premade library voices. No real person's voice was cloned and no recording was supplied as input: every file is text-to-speech output.
- Scripts and generation ids are in `Docs/audio/VO_MANIFEST.md`.

## Processing

Leading and trailing silence trimmed, peak-normalised to -1 dBFS, 30 ms end fade. Each is encoded twice: Ogg Opus 64 kbps and AAC-LC 96 kbps in MP4 (fallback), as the sound effects are.

## Terms: free plan, attribution, non-commercial

The session read the account's usage with the connector's `account_get_usage` on 2026-12-18 before generating: the account was on the **free** plan, with 9,600 of 10,000 monthly characters used. The three lines used 288 credits. No money was spent and no plan was changed.

On the free plan ElevenLabs' terms require **attribution to ElevenLabs** and **do not allow commercial use** of the output. So:

- The game credits ElevenLabs for these lines in `CREDITS.md` and `AUDIO_ASSET_CREDITS.md`.
- Veyrmarch is free to play and earns nothing, which is what these files are delivered under.
- **Before any commercial release** (sales, ads, paid features), these three lines must be generated again on a paid ElevenLabs plan, or replaced. The owner decides; the scripts and voice are in the manifest, so a regeneration is one call per line.
