# Places and settlement ambience

Base: `f74a89b7f826fc4d5ef77f038c3d61a78fc218ea`. B2's place/portal contract was checked against `107a9b4dd8a16f56f623653816a051e8cc66030a`. No gameplay or world files are changed.

## Places and hook

The original six weather/world loops, positional ambience, music and synths remain unchanged. The existing frame scene supplies zone and region:

| Zone | Region | Added layers |
| --- | --- | --- |
| `over` | `hearthfen` | Village wind and distant hearth |
| `kingdom` | `harrenvale`, `market` | Chatter-free village wind, stronger at the market |
| `kingdom` | `millcross` | Livestock and water |
| `kingdom` | `barley_arch`, `wayfarers_rest` | Gate wind at Barley Arch; hearth and wind at Wayfarer's Rest |
| `burger` | `bun_gate`, `griddle`, `stall` | Wind and fire at the entrance; warmer fire at the griddle and stall |

`barley_arch` and `wayfarers_rest` become reachable when B2 supplies those regions. B2's `kingdom_burger` portal leads from Barley Arch to the existing `burger/bun_gate` region. No Burger Land bed is applied to the whole zone.

After a world scene is available, call `Audio.place({ type: "enter", place: "tavern" | "shop" | "forge", intensity? })` on a local threshold (other tabled place IDs are also typed). Intensity defaults to 1 and is clamped to 0–1. Call `Audio.place({ type: "leave" })` on exit to restore the current region's default. Overrides expire on zone/region change or return to title. Local tavern, shop and forge producers are not wired; a `shop` UI mode by itself does not indicate an interior.

Only active layers are fetched, once per session per cue, on all quality tiers; the title and character setup do not fetch them. Layers shared between places do not restart; exiting layers fade and stop, with decoded buffers cached for return visits. The beds are non-positional (regional, not point sources) on the existing ambience bus, so they share the ambience slider and combat ducking. Existing spatial emitters remain in place.

## Sources and delivery

Both Drive catalogues (folders 12 and 13) were consulted; no music was needed. Each selected original was downloaded from Drive and compared byte-for-byte to the publisher MP3 or to its WAV member in SpritePilot's pack. BigSoundBank's three individual pages designate the recording CC0; SpritePilot's pack page designates its WAVs CC0 1.0. Nothing from ElevenLabs, Sonniss or Mixkit was added.

| Cue | Exact Drive path | Drive file ID | Publisher, licence | Opus / AAC bytes |
| --- | --- | --- | --- | ---: |
| `place_village` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Weather and Environment / village_wind_loop_sardin_0625.mp3` | [17jDfp49iAk16q09zyysjywH49YFItqmF](https://drive.google.com/open?id=17jDfp49iAk16q09zyysjywH49YFItqmF) | [Joseph Sardin](https://bigsoundbank.com/sound-0625-strong-wind-village.html), CC0 1.0 | 302,848 / 413,011 |
| `place_hearth` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Weather and Environment / amb_fire_loop_sardin_3322.mp3` | [1IF5eL4o6QycvsorhLrgpJB4qn3BedgVT](https://drive.google.com/open?id=1IF5eL4o6QycvsorhLrgpJB4qn3BedgVT) | [Joseph Sardin](https://bigsoundbank.com/sound-3322-fire-foley.html), CC0 1.0 | 312,402 / 392,933 |
| `place_livestock` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Wildlife / sheep_bells_loop_sardin_2972.mp3` | [1tICN7xPbHtDRm9ivc2P3apVAs-6p8ibG](https://drive.google.com/open?id=1tICN7xPbHtDRm9ivc2P3apVAs-6p8ibG) | [Joseph Sardin](https://bigsoundbank.com/sound-2972-herd-300-sheep-2.html), CC0 1.0 | 355,710 / 433,448 |
| `place_water` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Weather and Environment / river_spritepilot_river.wav` | [1sw5KX9ybIyf2qOxFWplkLsRvgrRyKo0Z](https://drive.google.com/open?id=1sw5KX9ybIyf2qOxFWplkLsRvgrRyKo0Z) | [SpritePilot](https://spritepilot.com/free-game-assets/sound-effects), CC0 1.0 | 186,945 / 245,067 |
| `place_gate_wind` | `Veyrmarch Master Asset Library / 13 — Sound Effects and Ambience / Weather and Environment / wind_spritepilot_wind.wav` | [1c3GD4l3qNWeqnD7WB8QXpEkLmIvRwbKX](https://drive.google.com/open?id=1c3GD4l3qNWeqnD7WB8QXpEkLmIvRwbKX) | [SpritePilot](https://spritepilot.com/free-game-assets/sound-effects), CC0 1.0 | 177,083 / 245,009 |

**Total: 3,064,456 bytes** for ten delivery files. No originals committed. Converted to 48 kHz mono, high-passed at 60 Hz, windowed, and loop-spliced with a 650 ms raised-cosine overlap plus 5 ms edge tapers. Gain reference is the median decoded RMS of the existing wind, forest and water beds (−25.31 dBFS); fire's transient peaks were soft-limited, leaving its decoded average about 2.4 dB below reference. Opus target 128 kbps and AAC-LC target 160 kbps. Both encodings were decoded for measured file sizes, levels and seams: the wrap sample step for each is below the nearby 95th-percentile step. These are numerical checks, not perceptual proof. Charlie's ear-check remains owed for fit, repetition, loop seams and mix balance.

Existing shipped audio files are preserved. The baseline still contains uncleared ElevenLabs music; do not deploy without the delivery gate or confirmed rights.
