/**
 * One line under the zone loading meter on a television.
 * Boot sets the title when loading reaches 1. A zone trip clears the
 * screen when that land finishes building. Neither waits for a button,
 * so the line names none. A phone or a computer gets no line.
 */
export const LOADING_PAD_BOOT = "No button skips this. The title opens when it is ready.";
export const LOADING_PAD_TRAVEL = "No button skips this. This place opens when it is ready.";

export function loadingPadGuide(platform: string | null | undefined, travel: boolean): string {
  if (platform !== "xbox") return "";
  return travel ? LOADING_PAD_TRAVEL : LOADING_PAD_BOOT;
}
