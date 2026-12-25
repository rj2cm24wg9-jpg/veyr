let coming = 0;

/** Is something the game can do without on its way? */
export const isOptional = () => coming > 0;

/**
 * Fetch code the game can do without. When code cannot be fetched main.tsx loads the page again, for a newer build; for
 * this it does not, because that would throw a player out of the world for something they may never miss. What to do
 * about it is up to whoever asked.
 */
export async function optional<T>(load: () => Promise<T>): Promise<T> {
  coming++;
  try {
    return await load();
  } finally {
    coming--;
  }
}
