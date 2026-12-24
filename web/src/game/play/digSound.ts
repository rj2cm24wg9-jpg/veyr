/** How the ground sounds under the pick: every kind of earth and rock its own way, and finds heard before they are seen. */
import type { Vector3 } from "three";
import type { Audio } from "../engine/audio.ts";
import { MATTER, type Matter } from "../data/strata.ts";

export type Ears = Pick<Audio, "deny" | "gather" | "spent" | "step" | "tone" | "hiss">;
type At = { pos: Vector3 };
const about = (v: number, by = 0.12) => v * (1 - by / 2 + Math.random() * by);
/** What a metal's own note is, over the pick on the rock. Copper and iron ring already. */
const RING: Partial<Record<Matter, number>> = { tin: 1560, silver: 2100, gold: 1180, blackiron: 760, graveiron: 620, amethyst: 2350, sapphire: 2640, ruby: 2490 };

export class DigSound {
  private readonly a: Ears;
  constructor(audio: Ears) { this.a = audio; }

  /** Small stones settling: dry knocks that thin out. */
  private rattle(n: number, over: number, freq: number, vol: number, from = 0) {
    for (let k = 0; k < n; k++) this.a.hiss(0.022, about(freq, 0.8), vol * (1 - 0.6 * k / n), { q: 3.2, delay: from + over * (k / n) ** 1.4 + Math.random() * 0.02, pan: (Math.random() - 0.5) * 0.5 });
  }
  /** One blow, or the one that brings the block away. */
  blow(m: Matter, broke: boolean, at: At) {
    const a = this.a;
    switch (m) {
      case "soil":
        a.step("dirt", at);
        a.tone(about(92), broke ? 0.16 : 0.1, "sine", 0.26, { to: 46 });
        a.hiss(0.08, about(980), 0.55, { to: 420, q: 0.7 });
        if (broke) { a.hiss(0.32, 1700, 0.4, { to: 480, q: 0.7, delay: 0.05 }); a.tone(70, 0.12, "sine", 0.14, { to: 44, delay: 0.09 }); }
        return;
      case "clay":
        a.tone(about(176), 0.11, "sine", 0.26, { to: 66 });
        a.hiss(0.06, about(680), 0.9, { q: 1.1 });
        // the wet pull as it comes away
        if (broke) { a.tone(230, 0.12, "sine", 0.2, { to: 620, delay: 0.07 }); a.hiss(0.14, 820, 0.42, { to: 380, q: 0.9, delay: 0.1 }); }
        return;
      case "sand":
        a.hiss(broke ? 0.6 : 0.2, about(4600), broke ? 0.2 : 0.16, { to: 1700, q: 0.5 });
        a.tone(74, 0.08, "sine", 0.14, { to: 48 });
        return;
      case "gravel":
        a.step("dirt", at);
        a.tone(about(120), 0.07, "triangle", 0.12, { to: 70 });
        this.rattle(broke ? 12 : 5, broke ? 0.5 : 0.16, 3000, 0.7);
        return;
    }
    if (broke) { a.spent(MATTER[m].item, at); this.rattle(7, 0.34, 2300, 0.4, 0.07); } else a.gather(MATTER[m].item, at);
    const ring = RING[m];
    if (ring) for (const [k, v] of [[1, 0.09], [2.32, 0.05], [3.87, 0.03]]) a.tone(about(ring * k, 0.04), 0.5 / k ** 0.5, "sine", v, { attack: 0.002 });
    else if (m === "granite") a.tone(about(104), 0.16, "sine", 0.3, { to: 52 });
    else if (m === "slate") { a.hiss(0.035, 6200, 0.16, { type: "highpass" }); a.hiss(0.09, 3100, 0.1, { q: 4, delay: 0.02 }); }
    else if (m === "basalt") { a.tone(about(78), 0.22, "sine", 0.34, { to: 40 }); a.tone(about(1240), 0.16, "triangle", 0.035); }
    else if (m === "coal") a.hiss(0.1, 1900, 0.2, { q: 0.8, to: 700 });
  }
  /** A block put down, and turf beaten flat: two pats for earth, one knock for stone, a clink and a flame for a lamp. */
  laid(m: Matter | null) {
    const a = this.a;
    if (!m) {
      for (const [f, v] of [[1850, 0.09], [2790, 0.05]]) a.tone(f, 0.22, "sine", v);
      a.hiss(0.34, 700, 0.3, { to: 1900, delay: 0.06 });
    } else if (MATTER[m].rock > 0.5) {
      a.tone(about(410), 0.06, "triangle", 0.3, { to: 230 });
      a.hiss(0.04, 2700, 0.5, { q: 1.4 });
      a.tone(84, 0.1, "sine", 0.18, { to: 50 });
    } else for (const [delay, v] of [[0, 1], [0.12, 0.55]]) {
      a.tone(about(124), 0.09, "sine", 0.24 * v, { to: 64, delay });
      a.hiss(0.07, about(900), 0.75 * v, { to: 460, q: 0.8, delay });
    }
  }
  /** Ore ringing back through the rock from where it lies. */
  ring(m: Matter, at: At) { this.a.gather(MATTER[m].item, at); }
  /** Something worth having comes to light: the better it is, the further the notes climb. */
  find(m: Matter) {
    const { tier } = MATTER[m];
    [587.3, 880, 1174.7, 1480].slice(0, tier < 4 ? 2 : tier < 6 ? 3 : 4).forEach((f, k) => {
      const delay = 0.12 + k * 0.085;
      this.a.tone(f, 0.7, "sine", 0.1, { delay, attack: 0.004 });
      this.a.tone(f * 2.76, 0.3, "sine", 0.022, { delay });
    });
  }
  /** Old air let out of a hollow. */
  gust(big: boolean) {
    this.a.hiss(big ? 1.9 : 1.2, big ? 420 : 560, 0.62, { to: big ? 820 : 1300, q: 0.7 });
    this.a.hiss(big ? 1.6 : 0.9, 1500, 0.2, { to: 2600, q: 0.8, delay: 0.12 });
    this.a.tone(58, 1.2, "sine", big ? 0.14 : 0.08, { to: 42, attack: 0.2 });
  }
  deny() { this.a.deny(); }
}
