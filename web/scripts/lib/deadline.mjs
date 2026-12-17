/**
 * S6: races a browser call against a deadline. A call that fails or never settles rejects with one readable line:
 * `what` plus whatever `describe()` reports about the page at that moment (describe must not throw; if it does,
 * its message is reported instead). Used by the zone soak for loadZone, whose hang used to surface only as
 * Playwright's "Resulting promise was garbage collected".
 */
export async function withDeadline(call, ms, what, describe = async () => "") {
  let timer;
  const deadline = new Promise((_, no) => { timer = setTimeout(() => no(new Error(`timed out after ${ms / 1000}s`)), ms); });
  try {
    return await Promise.race([call, deadline]);
  } catch (e) {
    const first = (x) => String(x?.message ?? x).split("\n")[0];
    const state = await Promise.resolve().then(describe).catch((x) => `state unreadable: ${first(x)}`);
    throw new Error(`${what} did not settle (${first(e)})${state ? "; " + state : ""}`);
  } finally {
    clearTimeout(timer);
  }
}
