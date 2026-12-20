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
