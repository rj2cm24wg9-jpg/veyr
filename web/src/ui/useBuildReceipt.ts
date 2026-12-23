import { useEffect, useRef, useState } from "react";
import type { Hud } from "../game/Game";
import { BUILD } from "../game/systems/homestead";
import { heldWhileBusy, receiptLine, type Seen } from "./buildReceipt";

/** What the last piece cost or gave back, for a few seconds after it goes down or comes up; "" otherwise. */
export function useBuildReceipt({ building, count, busy, removing, kind, cost }: NonNullable<Hud["home"]>): string {
  const now: Seen = { building, count, busy, removing, piece: BUILD[kind].name, cost };
  const held = useRef(now);
  const [receipt, setReceipt] = useState("");
  useEffect(() => {
    const line = receiptLine(held.current, count);
    if (!line) return;
    setReceipt(line);
    const t = setTimeout(() => setReceipt(""), 3500);
    return () => clearTimeout(t);
  }, [count]);
  // after the effect above, so that it still sees the builder from before the change
  useEffect(() => { held.current = heldWhileBusy(held.current, now); });
  return receipt;
}
