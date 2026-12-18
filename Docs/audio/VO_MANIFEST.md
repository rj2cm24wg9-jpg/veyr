# Voice lines (VO)

Recorded boss lines under `web/public/audio/vo/<name>.opus` and `.m4a`. Played by `Audio.voice` (`web/src/game/engine/audio.ts`); the subtitles and cutscene timing are in `web/src/game/data/cutscenes.ts`. If a file cannot play, the subtitle shows and the device's own speech voice reads the line.

Terms and how they were made: `Docs/audio/RIGHTS_ELEVENLABS_VO.md` (free plan: attribution, non-commercial).

All three: ElevenLabs text to speech, model `eleven_v4`, voice "Callum - Husky Trickster" (`N2lVS1w4EtoT3dr4eOWO`, premade), flow "Veyrmarch – Stevie cutscene" (`OdOIvWffd9WJzFmm2Hnu`), 2026-12-18, one take each.

| File | Script (as sent, with its delivery tags) | Generation id | Length | Where it plays |
| --- | --- | --- | --- | --- |
| `stevie_intro` | [chuckles darkly] Gus. Sal. Pete. My whole kitchen crew, flattened. [shouting] Nobody shuts down MY grill! You want the Golden Patty? Come and get it... well done! | `IcwEd6F9KxqFgi6hMdPY` | 13.2 s | Stevie's entrance cutscene, the first time a player meets him |
| `stevie_rage` | [roaring] Apron's OFF! The lunch rush starts NOW! ORDER UP! | `LRCDNa1OPyw1Urd52N8t` | 5.3 s | Phase 3: his rage, before the order-up rite |
| `stevie_fall` | [groaning, out of breath] Ugh... I was only... flipping burgers... | `rx1Irez3yGFNNmkiKBCM` | 3.5 s | His fall |
