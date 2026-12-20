import { inWeatherWorld, type AudioSeason, type WeatherAmbience } from "../../audio/weatherAmbience.ts";
import type { Audio } from "../engine/audio";
import type { Weather } from "./weather";

export function weatherAudioCaller(audio: Pick<Audio, "weather" | "season">) {
  let zone: string | null = null;
  let sky: WeatherAmbience | null = null;
  let season: AudioSeason | null = null;

  return (mode: string, nextZone: string, wx: Weather | null, snow: boolean, nextSeason: AudioSeason | null) => {
    if (!inWeatherWorld(mode)) {
      if (zone !== null) {
        audio.weather(null);
        audio.season(null);
        zone = sky = season = null;
      }
      return;
    }
    const intensity = wx?.precip;
    const wind = wx?.wind;
    const precipitation = wx ? wx.precip === 0 ? "none" : snow ? "snow" : "rain" : undefined;
    if (zone !== nextZone || sky?.precipitation !== precipitation || sky?.intensity !== intensity || sky?.wind !== wind) {
      sky = precipitation === undefined ? null : { precipitation, intensity, wind };
      audio.weather(sky);
    }
    if (zone === null || season !== nextSeason) {
      season = nextSeason;
      audio.season(season);
    }
    zone = nextZone;
  };
}
