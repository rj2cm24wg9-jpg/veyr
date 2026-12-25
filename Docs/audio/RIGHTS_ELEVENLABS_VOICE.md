# Rights evidence: the recorded speech

This is the rights evidence for every file under `web/public/audio/voice/`. Those files have no rows in `Docs/art/ASSET_REGISTER.csv`: `Docs/audio/npc-voice-receipts.json` lists, for each paid generation, the clips it gave, and `npm run check:assets` fails on any voice file that is not on it.

## How they were made

- Generated on 2026-12-25 with ElevenLabs text to speech, model `eleven_multilingual_v2`, through the project owner's ElevenLabs connector and at the owner's request to voice all NPC dialogue.
- The account read "creator", "active", overage 0, on the same day. That is a paid plan.
- Twenty of ElevenLabs' stock (premade) voices, named with their ids in `web/src/net/voice/npc/cast.ts`. No cloned, designed or community voice, and no recording of anyone, was used.
- The text is Veyrmarch's own dialogue.
- The children (Wren and the other village child) are read by young adult stock voices.

## Processing

Each generation reads several lines. They were cut apart in the pauses, high-passed at 65 Hz, levelled per generation to -17 LUFS with a limiter, and encoded twice: Ogg Opus 24 kbps and AAC-LC 32 kbps in MP4 (`tools/npc-voice/ingest.py`).

## What ElevenLabs' terms say

ElevenLabs Terms of Service (non-EEA), https://elevenlabs.io/terms-of-use, "Last Updated: 09 October 2026", read 2026-12-25:

> if you access or use our Services through a paid subscription plan (such a user, a "Paid User"), you may use the Services for commercial purposes, but in either case, your access and use of the Services and any Output must still comply with the Prohibited Use Policy.

> Except as expressly set forth herein, as between you and ElevenLabs, you retain all rights in and to your Output.

This quotes published terms. It is not a letter from ElevenLabs and not legal advice. For the owner to confirm: that the account is theirs to use for this project.
