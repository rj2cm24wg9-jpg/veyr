# Life, terrain, place and weather audio integration

This branch integrates existing recordings only. The four catalogue notes in this directory and their corresponding locks under `tools/audio02/` record exact Drive paths and file IDs, licence, credits, processing, file sizes and hashes. No new source material was acquired for this integration.

| Catalogue | Opus + AAC files | Bytes |
| --- | ---: | ---: |
| UI, gathering and crafting | 46 | 895,979 |
| Terrain and mining | 12 | 3,501,300 |
| Places | 10 | 3,064,456 |
| Weather and seasons | 12 | 3,145,495 |
| Total | 80 | 10,607,230 |

## Gameplay gaps

- **Fish catch:** there is no fishing action. Fish props and animal models are not catch events.
- **Soil:** the mining producers strike rock or ore; the companion dig emote does not excavate soil. No soil impact is dispatched.
- **Place thresholds:** village and settlement beds follow authored zone/region state. Taverns and shops use external counters; cottage collision blocks entry. Forge points are proximity or crafting stations, not an enter/leave transition. No artificial threshold was added.
- **Season:** the weather simulation has a day counter and zone climates but no seasonal calendar. Snow does not imply winter. Season beds stay available, not called by gameplay.
- **Craft stations without a fitting cue:** hand crafting, armourer, enchanter, sawmill, furnace and jeweller keep generic success/error feedback rather than a different station’s start sound.

## Release checks still owed

Charlie should listen for UI repetition and readability; herb, chop, fall and skin timing; the difference between station starts and the balance of success/failure; mining impacts, rubble and cave loop seams; and place/weather crossfades, indoor exposure and ducking on headphones and phone speakers. Browser playback checks are not listening approval. Existing uncleared ElevenLabs material remains on release hold. Do not deploy this wiring slice alone.
