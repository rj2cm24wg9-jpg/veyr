/** How long a realm call may take before the player is told the realm is not answering. */
export const CALL_MS = 20_000;

/** statuses that may not carry a body */
const BODILESS = [101, 103, 204, 205, 304];

/**
 * fetch with a deadline on the whole answer: a phone or console on a stalled network otherwise waits on a spinner
 * for ever. The body is read before the answer is handed on, so an answer that stops after its headers is cut off too.
 */
export function timedFetch(limit = CALL_MS): typeof fetch {
  return async (input, init) => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), limit);
    init?.signal?.addEventListener("abort", () => ctl.abort());
    try {
      const res = await fetch(input, { ...init, signal: ctl.signal });
      const body = BODILESS.includes(res.status) ? null : await res.arrayBuffer();
      return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
    } finally {
      clearTimeout(timer);
    }
  };
}
