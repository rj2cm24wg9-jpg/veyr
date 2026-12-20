import { ROLL } from "../../systems/combat/equip-load.ts";
import {
  echoWarning, inkWarning, keeperMaxHp, keeperPhase, keeperRecovery, pageWarning, PAGES, PRESS,
  rememberAction, warningHits, type ArchiveAction, type Point, type Warning,
} from "./floodedArchiveRules.ts";

export const BINDING: Point = { x: 0, z: -4 };
export const SHELVES: Point = { x: 0, z: 1.5 };
export const PLAYER_HP = 160;
const STRIKE_REACH = 2.1;
const STRIKE_DAMAGE = 120;

function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export class FloodedArchive {
  readonly max: number;
  hp: number;
  playerHp = PLAYER_HP;
  player = { x: 0, z: 3 };
  facing = { x: 0, z: -1 };
  aligned = [false, false];
  truePage: number;
  dismissed = new Set<number>();
  carried = false;
  pinned = false;
  walkway = false;
  exposed = 0;
  warning: Warning | null = null;
  warningLeft = 0;
  lastWarningElapsed = 0;
  inkBurst: Warning | null = null;
  inkBurstLeft = 0;
  history: ArchiveAction[] = [];
  copied: ArchiveAction[] = [];
  message = "Align the two rolls. Look for the page with a dry reflection.";
  private recovery = 0.8;
  private turn = 0;
  private replayIndex = 0;
  private guard = 0;
  private roll = 0;
  private swing = 0;
  private moving = false;

  constructor(party: number, truePage = Math.floor(Math.random() * PAGES.length)) {
    this.max = this.hp = keeperMaxHp(party);
    this.truePage = truePage;
  }

  get started() { return this.aligned.every(Boolean); }
  get finished() { return this.hp <= 0 || this.playerHp <= 0; }
  get phase() { return keeperPhase(this.hp, this.max); }
  get openBinding() { return this.phase === 3 ? this.exposed > 0 : this.pinned; }

  align(index: number) {
    if (this.started || (index !== 0 && index !== 1)) return;
    this.aligned[index] = true;
    if (this.started) this.message = "The dry page folds into a bird. Find its reflection.";
  }

  pickPage(index: number) {
    const page = PAGES[index];
    if (!this.started || this.finished || this.pinned || !page || this.dismissed.has(index) || distance(this.player, page) > 2) return;
    if (index !== this.truePage) {
      this.dismissed.add(index);
      this.message = "A false page dissolves into ink. Look for the dry reflection.";
      return;
    }
    this.carried = true;
    this.message = "You caught the true page. Take it to the press.";
  }

  pin() {
    if (this.finished || !this.carried || distance(this.player, PRESS) > 2) return;
    this.carried = false;
    this.pinned = true;
    this.message = "The press pins the page and bares the binding.";
  }

  rotate() {
    if (!this.started || this.finished || distance(this.player, SHELVES) > 2.3 || this.warning?.name === "Rising Ink") return;
    this.walkway = !this.walkway;
    this.message = this.walkway ? "The bookcases turn into a dry walkway." : "The bookcases swing away from the ink.";
  }

  move(x: number, z: number, dt: number) {
    if (this.finished || this.roll > 0) return;
    const length = Math.hypot(x, z);
    if (!length) {
      this.moving = false;
      return;
    }
    if (!this.moving) this.record("move");
    this.moving = true;
    this.facing = { x: x / length, z: z / length };
    this.step(5.5 * dt);
  }

  dodge() {
    if (!this.started || this.finished || this.roll > 0) return;
    this.record("dodge");
    this.roll = ROLL.light.dur;
    this.guard = 0;
  }

  guardOn() {
    if (!this.started || this.finished || this.roll > 0 || this.guard > 0) return;
    this.record("guard");
    this.guard = 0.0001;
  }

  guardOff() { this.guard = 0; }

  strike() {
    if (!this.started || this.finished || this.roll > 0 || this.guard > 0 || this.swing > 0) return;
    this.record("strike");
    this.swing = 0.4;
    if (distance(this.player, BINDING) > STRIKE_REACH || !this.openBinding) {
      this.message = "Feint or move to bait the copy. Strike when the binding is open and within reach.";
      return;
    }
    const previous = this.phase;
    const threshold = previous === 2 ? Math.floor(this.max * 0.35) : 0;
    this.hp = Math.max(threshold, this.hp - STRIKE_DAMAGE);
    if (this.phase === 3 && previous !== 3) {
      this.warning = null;
      this.warningLeft = 0;
      this.recovery = 0.5;
      this.message = "The Keeper now copies your last three actions. Feint, move, then strike.";
    }
    if (!this.hp) {
      this.warning = null;
      this.message = "The Keeper falls. Preview complete — no rewards or progress are granted.";
    }
  }

  update(dt: number) {
    if (this.finished || !this.started) return;
    if (this.roll > 0) {
      this.step(3 * Math.min(dt, this.roll) / ROLL.light.dur);
      this.roll = Math.max(0, this.roll - dt);
    }
    this.swing = Math.max(0, this.swing - dt);
    this.exposed = Math.max(0, this.exposed - dt);
    this.inkBurstLeft = Math.max(0, this.inkBurstLeft - dt);
    if (!this.inkBurstLeft) this.inkBurst = null;
    if (this.guard > 0) this.guard += dt;
    if (this.warning) {
      this.warningLeft -= dt;
      if (this.warningLeft <= 1e-9) this.resolve(this.warning, this.warning.tell - this.warningLeft);
      return;
    }
    this.recovery -= dt;
    if (this.recovery > 0) return;
    if (this.phase === 3 && this.exposed === 0 && this.history.length === 3) {
      if (this.replayIndex === 0) this.copied = [...this.history];
      this.begin(echoWarning(this.copied[this.replayIndex], BINDING, this.player));
      return;
    }
    if (this.phase < 3) {
      this.begin(this.phase === 2 && this.turn++ % 2 === 0 ? inkWarning(this.walkway) : pageWarning(BINDING, this.player));
    }
  }

  private record(action: ArchiveAction) {
    if (this.started) this.history = rememberAction(this.history, action);
  }

  private step(amount: number) {
    this.player.x = Math.min(6.8, Math.max(-6.8, this.player.x + this.facing.x * amount));
    this.player.z = Math.min(5.8, Math.max(-5.8, this.player.z + this.facing.z * amount));
  }

  private begin(warning: Warning) {
    this.warning = warning;
    this.warningLeft = warning.tell;
  }

  private resolve(warning: Warning, elapsed: number) {
    this.warning = null;
    this.warningLeft = 0;
    this.lastWarningElapsed = elapsed;
    if (warning.name === "Rising Ink") {
      this.inkBurst = warning;
      this.inkBurstLeft = 0.35;
    }
    this.recovery = keeperRecovery(this.hp, this.max);
    if (this.phase === 3 && ++this.replayIndex === this.copied.length) {
      this.replayIndex = 0;
      this.exposed = 4.2;
      this.message = "The copied sequence ends. Strike the exposed binding!";
    }
    if (!warningHits(warning, this.player) || this.roll > ROLL.light.dur - ROLL.light.iframe) return;
    const dx = BINDING.x - this.player.x;
    const dz = BINDING.z - this.player.z;
    const isFacing = this.facing.x * dx + this.facing.z * dz > Math.hypot(dx, dz) * Math.cos(1.75);
    const guarded = this.guard > 0 && isFacing && !warning.unblockable;
    if (guarded && warning.parryable && this.guard < 0.22) {
      this.recovery = Math.max(this.recovery, 1.3);
      this.message = "Parried!";
      return;
    }
    this.playerHp = Math.max(0, this.playerHp - (guarded ? Math.round(warning.damage * 0.3) : warning.damage));
    if (!this.playerHp) this.message = "The ink closes over the archive. Retry the preview.";
  }
}
