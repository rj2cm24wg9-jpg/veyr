/**
 * What `ask` brings, asked again after each of `waits` (milliseconds) if it fails; the last failure is passed on when they run out.
 * For downloads nobody stands waiting for, so that one refused by the host does not cost a player its picture for a whole session.
 */
export async function again<T>(ask: () => Promise<T>, waits = [4000, 8000, 16000, 30000, 60000]): Promise<T> {
  for (let n = 0; ; n++) {
    try {
      return await ask();
    } catch (e) {
      if (n === waits.length) throw e;
      await new Promise((ready) => setTimeout(ready, waits[n]));
    }
  }
}
