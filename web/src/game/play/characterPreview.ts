import type { StackJson } from "../../net/realm.ts";
import type { Stack } from "../rules.ts";

const starterItems: readonly Stack[] = [
  { uid: "preview-starter-cloth", def: "arm_cloth", count: 1, equipped: true },
];

export function characterPreviewItems(items: readonly StackJson[] = starterItems): Stack[] {
  return items.map(({ uid, def, count, equipped, mod }) => ({ uid, def, count, equipped, mod: mod ?? null }));
}
