# Rights evidence: the four ElevenLabs music tracks

This is the `rights_evidence` file for the eight delivery files under `web/public/audio/music/` (rows in `Docs/art/ASSET_REGISTER.csv`), made from `Docs/audio/source/Veyrmarch Chronicle.mp3`, `Docs/audio/source/The Forgotten Kingdom.mp3`, `Docs/audio/source/War of the Veyrmarch.mp3` and `Docs/audio/source/The Grave King's Awakening.mp3`.

## What the owner supplied

- A screenshot of a Stripe receipt email from "Eleven Labs Inc.", receipt #2740-3155-4327, paid 18 October 2026: "Starter (per subscription)", period "Oct 18–Nov 18, 2026", $6.00 less a first-month promotion, total $1.20 including UK VAT.
- The owner's statement in the lead Devin session on 2026-11-29, answering "When were the two tracks generated on ElevenLabs?": "Between 18 Oct and 18 Nov, while Starter was active".
- For the two later tracks (War of the Veyrmarch, The Grave King's Awakening), attached by the owner on 2026-11-29 and described as "two new original ElevenLabs music tracks": the owner's statement in Devin session https://app.devin.ai/sessions/41d8e339fd3544c7acf0de2cd7046e78 on 2026-11-29, answering "When were [they] generated, and on which ElevenLabs plan?": "The music was made between they dates also". The question had named the dates 18 October to 18 November 2026 and the Starter plan. The answer gives the dates; it does not name the plan in words, and is read here as the same Starter subscription the receipt covers.

The screenshot is not in this repository, which is public. It is held in the lead Devin session: https://app.devin.ai/sessions/aa4141ffcb204b39bb58b41603df16cb

## What ElevenLabs' terms say

ElevenLabs Music Terms, https://elevenlabs.io/music-terms, "Last updated: 09 October 2026", read 2026-11-29.

Section 4.1:

> Media Rights. You may use Output in accordance with the Media Rights for your plan, as set out in Exhibit A (the "Music Commercial Rights Table").

Exhibit A, Music Commercial Rights, column Starter:

| Category | Starter |
| --- | --- |
| Eligibility Restrictions | For Individual Use Only |
| Music Streaming Distribution | Prohibited |
| Media Rights | All online and offline commercial use permitted, except film, TV, radio, and Studio Games |
| Music Library Creation and Distribution | Prohibited |
| Attribution | No Attribution Required |
| Monthly Download Limit | 30 minutes |
| High-Quality Downloads (lossless WAV or 192 kbps mp3) | No |

Section 4.8:

> (c) "Indie Game" means a game that, together with all of its versions, editions, and downloadable content, has generated revenue of less than $500,000 since its first commercial release, and that is developed or published by an entity whose revenue from all games was less than $1,000,000 in its most recently completed financial year [...]
>
> (j) "Studio Game" means a video game or other interactive or playable experience made available to the public, whether by download, streaming, or within a third-party platform, and commercialized by sale, advertising, or any other form of monetization, but does not include an Indie Game

Section 4.7:

> Indie Games. You are responsible for determining whether a game you develop or publish qualifies as an Indie Game and for monitoring its continued qualification. If a game ceases to qualify as an Indie Game, you have 60 days from that date to obtain a plan that permits use of Output in a Studio Game, after which you must stop using Output in that game [...]

Section 1.5:

> If you are a self-serve user not on an Enterprise plan and downgrade or terminate, Output remains subject to the plan in effect when that Output was created, and new Output is subject to your then-current plan.

## What this does and does not establish

- The receipt shows a paid Starter subscription for 18 October to 18 November 2026.
- The terms permit commercial use of music made on Starter in a browser game while Veyrmarch is an Indie Game as defined above (or is not commercialised). The right continues after the subscription ends (section 1.5).
- That the four tracks were generated in that period is the owner's statement only. The files carry no generation timestamp: their only metadata tag is `encoder=Lavf63.1.102` (all four).
- Not checked against the terms, and for the owner to confirm: that the account is for individual use; that the tracks came from ElevenLabs' Music Service and from this account; that the prompts kept to section 2.1 of the terms.
- One thing does not fit and is unexplained: the supplied MP3s are 192 kbps, and Exhibit A lists "192 kbps mp3" downloads as not available on Starter. The files may have been re-encoded after download (the encoder tag is ffmpeg's), so this proves nothing either way.
- Conditions that follow from the terms: the tracks must not be put on a music streaming service or offered as a music library, and if the game stops being an Indie Game the owner has 60 days to move to a plan that covers Studio Games.
- This file quotes terms published by ElevenLabs. It is not a letter from ElevenLabs about these tracks, and it is not legal advice.
