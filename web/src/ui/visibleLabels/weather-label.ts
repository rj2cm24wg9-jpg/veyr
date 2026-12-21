// visible HUD helper, wire-ready

const labels: Record<string, string> = {
  clear: "Clear",
  rain: "Rain",
  storm: "Storm",
  snow: "Snow",
  fog: "Fog",
};

export function weatherLabel(code: string): string {
  return labels[code] ?? "Unknown";
}
