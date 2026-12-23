/** PHYS-03: what a landing looks and sounds like, from how fast the feet met the ground. It never hurts. */
import { GRAVITY } from "./controller.ts";

const FELT = Math.sqrt(2 * GRAVITY * 0.6); // a drop of 0.6 m
const FULL = Math.sqrt(2 * GRAVITY * 4); // a shaft 4 m deep

export type Landing = { strength: number; dust: number; volume: number };
export function landing(speed: number): Landing {
  const strength = Math.min(1, Math.max(0, (speed - FELT) / (FULL - FELT)));
  return { strength, dust: strength > 0 ? Math.round(4 + strength * 10) : 0, volume: strength > 0 ? 0.25 + strength * 0.5 : 0 };
}

const DIP = 0.36;
/** How far (m) the camera sinks `t` seconds after a landing. Nothing moves when the player asks for reduced motion. */
export function dipAt(t: number, strength: number, reduced: boolean): number {
  if (reduced || strength <= 0 || t <= 0 || t >= DIP) return 0;
  const k = t / DIP;
  return -0.14 * strength * Math.sin(Math.PI * Math.sqrt(k)) * (1 - k * 0.3);
}
