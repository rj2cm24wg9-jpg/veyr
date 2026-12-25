/** The sound settings as they are kept between visits (the keys the game has always used). */
export const VOLUME_KINDS = ["master", "music", "ambience", "sfx"] as const;
export type SavedKind = (typeof VOLUME_KINDS)[number];
export type SavedSound = { muted: boolean; musicMuted: boolean; vol: [SavedKind, number][] };

type Reader = Pick<Storage, "getItem">;
type Writer = Pick<Storage, "setItem">;

/** storage that is switched off can throw on the very name, so it is only ever reached for inside a try */
const read = (key: string, store?: Reader): string | null => {
  try {
    return (store ?? localStorage).getItem(key);
  } catch {
    return null;
  }
};

/** A level left unset, empty or unreadable is not one: Number("") is 0, which would silence that slider for good. */
export function readSound(store?: Reader): SavedSound {
  const vol: [SavedKind, number][] = [];
  for (const kind of VOLUME_KINDS) {
    const raw = read("veyrmarch.vol." + kind, store)?.trim();
    if (raw && Number.isFinite(Number(raw))) vol.push([kind, Number(raw)]); // the engine clamps to 0..1
  }
  return { muted: read("veyrmarch.muted", store) === "1", musicMuted: read("veyrmarch.muted.music", store) === "1", vol };
}

/** A refused write (storage off or full) leaves the choice standing for this visit. */
export function keepSound(key: "muted" | "muted.music" | `vol.${SavedKind}`, value: string, store?: Writer): void {
  try {
    (store ?? localStorage).setItem("veyrmarch." + key, value);
  } catch {
    /* nothing to do: the level is already set */
  }
}
