/** Xbox Safe Startup: the menus get no sound, so they cost none. The engine is not started (no AudioContext, no fetch,
 *  no decoding) until the player is in the world, or asks for sound by unmuting. Elsewhere nothing is held. */
const MENUS = new Set(["loading", "title", "select", "create"]);

export class MenuHold {
  private lifted = false;
  private held: () => boolean;
  constructor(held: () => boolean = () => typeof document !== "undefined" && document.documentElement.dataset.platform === "xbox") {
    this.held = held;
  }
  /** whether the engine must not be started yet */
  get holding(): boolean {
    return !this.lifted && this.held();
  }
  /** the player asked for sound */
  lift(): void {
    this.lifted = true;
  }
  /** each frame, with the screen that is up; true once, when a world screen lifts a hold */
  see(mode: string | undefined): boolean {
    if (this.lifted || mode === undefined || MENUS.has(mode)) return false;
    const was = this.holding;
    this.lifted = true;
    return was;
  }
}
