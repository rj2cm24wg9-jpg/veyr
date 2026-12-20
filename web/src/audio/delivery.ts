const retiredSfx = new Set(
  ["step_grass", "step_dirt", "step_stone", "step_wood", "chop", "mine"]
    .flatMap((id) => [`/audio/sfx/${id}_1`, `/audio/sfx/${id}_2`]),
);

export const replacementBeds: Readonly<Partial<Record<string, string>>> = {
  "/audio/amb/amb_wind": "/audio/amb/wx_gust",
  "/audio/amb/amb_night": "/audio/amb/wx_insects",
};

export function playableSfxFiles(stems: readonly string[]) {
  return stems.filter((stem) => !retiredSfx.has(stem));
}

export function playableLoopFile(stem: string) {
  return replacementBeds[stem] ?? stem;
}

export const withheldAudioFiles = [...retiredSfx, ...Object.keys(replacementBeds)]
  .flatMap((stem) => [`${stem}.opus`, `${stem}.m4a`]);
