/** The young wood round Hearthfen is pine; its oaks, and the other zones' trees, keep their broad leaves. */
export const isPine = (d: { id: string; tier: number }) => d.tier === 0 && /^wood_\d/.test(d.id);
