# Rights evidence: the recorded voices

This is the `rights_evidence` file for every delivery file under `web/public/audio/voice/` (rows in `Docs/audio/VOICE_REGISTER.csv`, which `tools/voice/build.mjs` writes and the asset gate reads).

**State on 2026-12-24: nothing has been recorded and nobody has been cast.** The register is empty. This file says what every recording will rest on, and what the owner still has to confirm before the first one can pass the gate.

## How they are made

- With ElevenLabs Text to Speech, model `eleven_v4`, in the project owner's own account, through the owner's connector in a Claude session, each time at the owner's request. The game never calls the service, and no key for it is in this repository (`tools/voice/README.md`).
- From words written for this game. No recording, sample or voice of any person is supplied as input. Real people's voices and imitations of them are ruled out.
- `tools/voice/manifest.json` holds, for each recording: the words, the directed prompt, the voice (id, name and where it comes from), the model and its settings, the flow it was made on, the date, and a SHA-256 of the file as it came.

## Processing

Silence at the ends trimmed to 30 ms and 160 ms, nothing kept under 65 Hz, one gain for the whole line to -17 LUFS with a limiter at -1.5 dBTP, a 4 ms and a 50 ms fade. Each is encoded twice: Ogg Opus at about 40 kbps, and AAC-LC in MP4 at about 64 kbps for browsers without Opus. The files as they came are kept by whoever recorded them and are not in the repository.

## Terms

Read on 2026-12-24, when this work was set up: the Terms of Service (https://elevenlabs.io/terms-of-use), the creative terms (https://elevenlabs.io/creative-terms) and the terms for voices from the voice library (https://elevenlabs.io/vla). What the recordings rely on, in our own words and not a quotation:

- Output made on a paid plan may be used commercially. The account was on the Creator plan on that day, which includes commercial use.
- A voice from the voice library may be withdrawn by its owner later. Recordings made before that stay usable; new ones in that voice can then no longer be made.

The pages can change. What counts for a recording is what applied on the day it was made (`made` in the manifest).

## What the owner has to confirm

`"licence"` in a voice's entry in `tools/voice/cast.json` is copied into the register, whenever `tools/voice/build.mjs` is run, as the right to deliver in a browser. It is to read `confirmed` only once the owner has confirmed these for that voice, and until then the asset gate refuses its recordings:

1. The account was on a paid plan that includes commercial use on the day of recording. A receipt or a screenshot of the subscription page is evidence; keep it outside this repository and note its date here.
2. For a library voice: that its own page sets no condition that a browser game would break, and whether it has a notice period.
3. For a designed voice: that it was designed from a description and is not modelled on anybody.
4. Whether the terms ask for credit. If they do, it goes in `CREDITS.md` and in the game.

Not established here: whether any limit on the size of a game or a studio, such as the music terms have (`Docs/audio/RIGHTS_ELEVENLABS.md`), also applies to speech.

## Voices

| Speaker | Voice | Where from | Confirmed by the owner on |
| --- | --- | --- | --- |
| none yet | | | |
