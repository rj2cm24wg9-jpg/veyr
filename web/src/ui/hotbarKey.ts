/** Number key for a hotbar slot index: slots are 1–9, then 0 for the tenth. */
export const hotbarKey = (i: number) => (i + 1) % 10;
