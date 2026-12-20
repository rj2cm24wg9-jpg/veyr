# V09: Hearthfen seasons

Hearthfen cycles through spring, summer, autumn and winter in three in-game days each, starting at day 1. The last six hours of each season blend the sun, ground light and air toward the next palette. Rest at the Hearthfen bedroll after dusk to advance to morning. Normal weather fronts still pass through all four seasons; in winter, the same wet fronts bring snow rather than rain or thunder. There is no snow accumulation or new survival penalty.

## Audit and scope

- **Main / WEATHER-01 (#113):** seeded fronts already produce clear, overcast, rain, storm and dawn fog per land; `WeatherScaffold` already has a snow path. Reuse both, along with time-of-day lighting, the brief weather notices, the saved world clock, and the existing wildlife reaction to dark or foul skies. Other lands retain their authored weather, including the Keep's permanent rain and the Wasteland's ash.
- **Branch-only SURV-02 (`58a6049`):** night chill, soaked, Mire damp and ash affected hunger and stamina; fire and meal boons warded them off. Those rules are absent on main. V09 does not import or recreate them, nor change main's hunger or stamina balance.
- **Rendering:** seasonal lighting uses existing light and fog controls, including on Low. A wet front still draws at most one existing batch: 260/520/900 rain streaks or 208/416/720 flakes (Low/Medium/High), with no extra triangles or post-processing passes. No new content, textures or asset files.

## Saves and shared worlds

Season and weather are derived from the existing world ID, saved day/hour and land, not serialized separately. Solo uses the existing PGlite snapshot; there is no save-schema change. Realm enter, heartbeat and rest remain authoritative. Client clock interpolation can briefly differ around a front or midnight, but the next heartbeat reconciles it. Lightning flicker and the eased visuals remain local presentation. If weather becomes authoritative gameplay input later, derive it on the server from the same versioned rules and clock; do not trust a client visual label.
