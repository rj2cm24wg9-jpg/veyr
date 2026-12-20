export const FARM_PLOT = "farm_plot";
export const FARM_CROP = "mat_wheat";
export const HARVEST_WHEAT = 3;
export const SPROUT_SECONDS = 30;
export const RIPE_SECONDS = 90;

export function cropStage(plantedAt: number | undefined, playSeconds: number) {
  if (plantedAt === undefined) return "empty";
  const age = playSeconds - plantedAt;
  return age >= RIPE_SECONDS ? "ripe" : age >= SPROUT_SECONDS ? "sprout" : "sown";
}

export function farmIssue(action: "plant" | "harvest", plantedAt: number | undefined, playSeconds: number, wheat: number) {
  const stage = cropStage(plantedAt, playSeconds);
  if (action === "plant") {
    if (stage !== "empty") return "This plot is already planted.";
    if (wheat < 1) return "Bring one Wheat to sow.";
  } else if (stage !== "ripe") return "The wheat is not ready to harvest.";
  return null;
}
