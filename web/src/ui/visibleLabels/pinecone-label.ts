/**
 * Visible HUD helper for pinecone counts, wire-ready.
 * Returns a human-readable label for the number of visible pinecones.
 */

/**
 * Format a pinecone count into a display label.
 * The count is floored before evaluation.
 */
export function pineconeLabel(count: number): string {
  const n = Math.floor(count);

  if (n <= 0) {
    return "No pinecones";
  }

  if (n === 1) {
    return "1 pinecone";
  }

  return `${n} pinecones`;
}
