/** Subtitle size and background for the television. Kept under the key and shape the recorded-voice captions use
 *  (size s/m/l, plate), so a choice made now is still the choice when those arrive; anything else stored there stays. */
export type SubSize = "s" | "m" | "l";
export type SubLook = { size: SubSize; plate: boolean };
export const SUB_KEY = "veyrmarch.captions";

type Store = Pick<Storage, "getItem" | "setItem">;
const storage = (): Store | undefined => {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined; // some browsers throw on the name itself when storage is off
  }
};

function kept(store?: Store): Record<string, unknown> {
  try {
    const o: unknown = JSON.parse(store?.getItem(SUB_KEY) ?? "null");
    return o && typeof o === "object" ? (o as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function subLook(store = storage()): SubLook {
  const o = kept(store);
  return { size: o.size === "s" || o.size === "l" ? o.size : "m", plate: o.plate !== false };
}

/** the choice on <html>, where subtitles.css reads it (and only in Xbox mode) */
export function showSubLook(look: SubLook, data: DOMStringMap): void {
  data.subSize = look.size;
  data.subPlate = look.plate ? "on" : "off";
}

export function saveSubLook(change: Partial<SubLook>, store = storage()): SubLook {
  const next = { ...subLook(store), ...change };
  try {
    store?.setItem(SUB_KEY, JSON.stringify({ ...kept(store), ...next }));
  } catch {
    /* storage is off: the choice lasts for the visit */
  }
  return next;
}

/** Sound captions on or off, under their own key: the recorded-voice captions rewrite SUB_KEY with their own fields. */
export const CUES_KEY = "veyrmarch.cues";

export function cuesOn(store = storage()): boolean {
  try {
    return store?.getItem(CUES_KEY) !== "off";
  } catch {
    return true;
  }
}

export function saveCuesOn(on: boolean, store = storage()): void {
  try {
    store?.setItem(CUES_KEY, on ? "on" : "off");
  } catch {
    /* storage is off: the choice lasts for the visit */
  }
}
