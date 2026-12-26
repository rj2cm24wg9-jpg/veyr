# Rights evidence: the ElevenLabs sound effects and ambience beds

This is the `rights_evidence` file for every delivery file under `web/public/audio/sfx/` and `web/public/audio/amb/` (rows in `Docs/art/ASSET_REGISTER.csv`).

## How they were made

- Generated on 2026-12-06 with ElevenLabs Sound Effects v2 (`eleven_text_to_sound_v2`) through the project owner's own ElevenLabs connector, at the owner's request ("improve the sounds and music within the game ... use ElevenLabs"), in a Claude Code session working in this repository.
- All on one ElevenLabs Flow in the owner's workspace, "Veyrmarch SFX" (flow id `6IU3KDVSuahDHdwVUU6V`); each node there holds the exact prompt and settings. Prompts are listed in `Docs/audio/SFX_MANIFEST.md`.
- No third-party recordings, samples or voices were supplied as input: every file is text-to-sound output.

## Processing

One-shots: leading and trailing silence trimmed, peak-normalised to -1 dBFS, 30 ms fade at the end. Beds: loudness-normalised to -24 LUFS (linear), otherwise untouched so the generator's seamless loop point is kept. Each is encoded twice: Ogg Opus 64 kbps and AAC-LC 96 kbps in MP4 (fallback).

## Terms

ElevenLabs' Terms of Service let a user use the Output of the Services, including sound effects, commercially on paid plans; the owner's ElevenLabs subscription is recorded in `Docs/audio/RIGHTS_ELEVENLABS.md`. The plan in force on 2026-12-06 could not be read by the session (the connector refused the account-usage call), so the owner should confirm that the account was on a paid plan on that date. If it was on the free plan, ElevenLabs requires attribution and does not allow commercial use: the files would then need to be regenerated on a paid plan before any commercial release.

## Owner's statement and later evidence (2026-12-25)

- The owner, in a Claude Code session on 2026-12-25, asked "My eleven labs account is paid for with creator mode though?" and then said "I have paid for it". Neither names the plan in force on 2026-12-06.
- The connector's account check on 2026-12-25 read tier "creator", status active, next credit reset 24 January 2027.
- A screenshot from the owner shows an "Eleven Labs Inc." receipt, #2829-2876-1357, dated 24 December, total $13.20. It shows no plan or period.
- Still not evidenced: a paid plan on 2026-12-06. An invoice covering that date would settle it.
