// Visible HUD helper, wire-ready.

function band(rounded: number): string {
  if (rounded < 0) return "Freezing";
  if (rounded < 10) return "Cold";
  if (rounded < 22) return "Mild";
  return "Hot";
}

export function temperatureLabel(celsius: number): string {
  const rounded = Math.round(celsius);
  return `${rounded}°C — ${band(rounded)}`;
}
