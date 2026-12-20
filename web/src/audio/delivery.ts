const retiredSfxCounts = {
  step_grass: 2, step_dirt: 2, step_stone: 2, step_wood: 2, chop: 2, mine: 2,
  hit_l: 2, hit_h: 1,
};
const retiredSfx = new Set(Object.entries(retiredSfxCounts).flatMap(([id, count]) =>
  Array.from({ length: count }, (_, i) => `/audio/sfx/${id}_${i + 1}`),
));

export const replacementTakes: Readonly<Partial<Record<string, string>>> = {
  ...Object.fromEntries([
    "hurt", "parry", "crit", "dodge", "death", "growl", "thud",
    "pickup", "reward", "quest", "gate", "craft", "fibre", "ember",
  ].flatMap((id) => [1, 2].map((take) => [`/audio/sfx/${id}_${take}`, `/audio/sfx/cc0_${id}_${take}`]))),
  "/audio/sfx/ui_1": "/audio/sfx/cc0_ui_click",
  "/audio/sfx/hit_l_3": "/audio/sfx/cc0_hit_light",
  "/audio/sfx/hit_h_2": "/audio/sfx/cc0_hit_heavy",
  "/audio/sfx/block_1": "/audio/sfx/cc0_block",
  "/audio/sfx/swing_l_1": "/audio/sfx/wc_sw_blade_1",
  "/audio/sfx/swing_l_2": "/audio/sfx/wc_sw_blade_2",
  "/audio/sfx/swing_h_1": "/audio/sfx/wc_sw_weight_1",
  "/audio/sfx/swing_h_2": "/audio/sfx/wc_sw_weight_2",
};

export const replacementBeds: Readonly<Partial<Record<string, string>>> = {
  "/audio/amb/amb_wind": "/audio/amb/wx_gust",
  "/audio/amb/amb_night": "/audio/amb/wx_insects",
  "/audio/amb/amb_rain": "/audio/amb/cc0_rain",
  "/audio/amb/amb_forest": "/audio/amb/cc0_forest",
  "/audio/amb/amb_crypt": "/audio/amb/cc0_crypt",
  "/audio/amb/amb_water": "/audio/amb/cc0_stream",
};

export function playableSfxFiles(stems: readonly string[]) {
  return stems.filter((stem) => !retiredSfx.has(stem)).map((stem) => replacementTakes[stem] ?? stem);
}

export function playableLoopFile(stem: string) {
  return replacementBeds[stem] ?? stem;
}

export const withheldAudioFiles = [...retiredSfx, ...Object.keys(replacementTakes), ...Object.keys(replacementBeds)]
  .flatMap((stem) => [`${stem}.opus`, `${stem}.m4a`]);
