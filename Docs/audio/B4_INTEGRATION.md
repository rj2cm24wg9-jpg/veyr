# B4 audio integration

This is a code-only reconciliation of the B4 branches from main `0dc5edd`. The delivered audio is inherited unchanged. Existing credits, asset register rows and source/delivery locks remain the provenance records.

## Cue precedence

- A bow plays its release and bow impact, not a melee swing or a second crit impact. Known plate/mail contacts use the armour cue; other melee contacts use the weapon/surface cue, then the generic hit or crit. A guarded blow plays the block cue rather than a second body-impact sound.
- On a mob attack, use a mapped creature cue, otherwise the mob's mapped weapon swing, otherwise a generic swing.
- A portal arch uses spatial fixture travel audio instead of the generic realm departure. Other cross-zone doors retain departure; arrival and waystone recall are separate beats.
- A quest transition with a quest/chapter stinger does not also play UI quest feedback; UI feedback remains a fallback. Crafting uses the station-specific cue when known. Weather uses the typed precipitation and wind state.
- Dedicated elite motifs take precedence over the shared fallback. A boss-specific victory sound takes precedence over the soundtrack fanfare on that reward screen; the general fanfare remains available for other victories and endings. When elite and quest/realm ducks overlap, use the stronger music reduction rather than multiplying both.

Bram's spawn gap remains unchanged. Named Waylay and Tollbreaker hooks await their gameplay producers; bird takeoff, ambiguous fixtures, steed vocals, swimming, quest failure, fish catch, soil excavation, place thresholds and seasons still lack corresponding transitions. See the catalogue notes for outstanding Charlie listening checks.

## Final delivery

The final integration preserves the original ElevenLabs files and rights records in the repository but excludes 102 SFX, 12 ambience and eight music encodings from production. The SFX replacement policy applies to eager legacy cue pools; dedicated B4 pools remain lazy.

- Mapped storyline chapter transitions replace the generic quest stinger and UI feedback for the same event. They share the existing music stinger bus and ducking. Other quest and discovery transitions keep their existing cues.
- Homestead, cave and night music retain priority over the outdoor act themes, which replace only generic calm exploration. Combat, boss, defeat and victory precedence is unchanged.
- The ordinary wind and night beds reuse the verified gust and insect recordings. When a specific weather or season layer is audible, it takes precedence over the identical ordinary bed.

Browser verification does not replace headphone and phone-speaker listening checks.

### Astra local verification of combined head 1764504

The combined branch already included the delivery, routing and storyline integrations. No audio source changes were needed. Production build, bundle, asset and normals checks passed. The two delivery reports excluded all 102 SFX, 12 ambience and eight music files registered under ElevenLabs. The expanded report checked all 470 built audio encodings against the register and retired file hashes, including renamed byte-identical copies. The register lists 454 CC0-1.0, 14 CC-BY-4.0 and two CC-BY-3.0 encodings. This check cannot identify an undocumented re-encode.

860 audio and six gameplay tests passed. The first replacement smoke timed out at the loot decode after teleport. The realm checks cache distance against member position. After synchronizing local test positions and checking actual chest payout, the production preview passed both replacement-audio-gameplay and storyline-audio. Chromium decoded the six replacement beds and the Cookie chapter cue, played Act I, and requested no retired samples in the replacement route. Both screenshots inspected. This verifies those paths only.

Hold for Charlie's headphone and phone-speaker listening pass on cue balance, fatigue, weather overlap, combat and act transitions. Review the outstanding producer gaps above. Do not deploy independently.
