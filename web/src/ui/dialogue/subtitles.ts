/** How long a spoken line stays up: long enough to read from a sofa, never shorter than it always has. */
export const subtitleMs = (text: string) => Math.min(10_000, Math.max(4200, 1500 + text.length * 70));
