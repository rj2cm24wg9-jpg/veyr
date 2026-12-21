// visible HUD helper, wire-ready

const labels: Record<string, string> = {
  forest: "Forest",
  swamp: "Swamp",
  mountain: "Mountain",
  coast: "Coast",
  cave: "Cave",
};

export function biomeLabel(id: string): string {
  return labels[id] ?? "Unknown wilds";
}
