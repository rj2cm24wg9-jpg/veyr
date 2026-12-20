const retiredSfxCounts = {
  step_grass: 2, step_dirt: 2, step_stone: 2, step_wood: 2, chop: 2, mine: 2,
  ui: 1, hit_l: 3, hit_h: 2, block: 1,
};
const retiredSfx = new Set(Object.entries(retiredSfxCounts).flatMap(([id, count]) =>
  Array.from({ length: count }, (_, i) => `/audio/sfx/${id}_${i + 1}`),
));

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
