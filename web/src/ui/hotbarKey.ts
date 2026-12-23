/** Number key for a hotbar slot index: 1 for the first slot (the bar has 7); a tenth slot would be 0. */
export const hotbarKey = (i: number) => (i + 1) % 10;
