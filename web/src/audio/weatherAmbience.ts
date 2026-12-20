import { WORLD_MODES } from "./manifest.ts";

export const WEATHER_LOOPS = ["wx_rain", "wx_roof", "wx_gust", "wx_birds", "wx_insects", "wx_leaves"] as const;
export type WeatherLoop = (typeof WEATHER_LOOPS)[number];
export type AudioSeason = "spring" | "summer" | "autumn" | "winter";
export type WeatherAmbience = {
  precipitation: "none" | "rain" | "snow";
  intensity?: number;
  wind?: number;
};

export const inWeatherWorld = (mode?: string) => mode !== undefined && WORLD_MODES.includes(mode);
export const weatherLevel = (n: number) => Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;

export function worldWeatherAudio(kind: "rain" | "snow", precip: number, wind: number): WeatherAmbience {
  const intensity = weatherLevel(precip);
  return { precipitation: intensity > 0 ? kind : "none", intensity, wind: weatherLevel(wind) };
}

export function weatherBedGain(id: WeatherLoop, precipitation: WeatherAmbience["precipitation"],
  wet: number, wind: number, indoor: boolean, daylight: number, season: AudioSeason | null) {
  const exposed = indoor ? 0.2 : 1;
  const calm = 1 - (precipitation === "rain" ? wet * 0.65 : wet * 0.2);
  switch (id) {
    case "wx_rain": return !indoor && precipitation === "rain" ? wet * (0.19 + 0.35 * wet) : 0;
    case "wx_roof": return indoor && precipitation === "rain" ? wet * (0.12 + 0.16 * wet) : 0;
    case "wx_gust": {
      const gust = Math.max(0, (wind - 0.42) / 0.58);
      const snow = precipitation === "snow" ? wet : 0;
      return Math.max(0.36 * gust, 0.21 * snow, season === "winter" ? 0.105 : 0) * exposed;
    }
    case "wx_birds": return season === "spring" && !indoor ? 0.22 * daylight * calm : 0;
    case "wx_insects": return season === "summer" && !indoor ? 0.23 * (1 - 0.72 * daylight) * calm : 0;
    case "wx_leaves": return season === "autumn" && !indoor ? (0.10 + wind * 0.17) * calm : 0;
  }
}
