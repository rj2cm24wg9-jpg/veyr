import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { timedFetch } from "./timed-fetch.ts";

/** A realm that answers /whole, says nothing to /silent, and stops after the headers of /half. */
async function realm() {
  const server = createServer((req, res) => {
    if (req.url === "/silent") return;
    if (req.url === "/none") return void res.writeHead(204).end();
    res.writeHead(req.url === "/no" ? 401 : 200, { "content-type": "application/json", "x-realm": "yes" });
    if (req.url === "/half") return void res.write('{"a":');
    res.end('{"a":1}');
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { at, stop: () => (server.closeAllConnections(), server.close()) };
}

test("a whole answer arrives as it was, refusals included", async () => {
  const r = await realm();
  try {
    const ok = await timedFetch(5000)(r.at + "/whole");
    assert.equal(ok.headers.get("x-realm"), "yes");
    assert.deepEqual(await ok.json(), { a: 1 });
    const no = await timedFetch(5000)(r.at + "/no");
    assert.equal(no.status, 401);
    assert.equal(no.ok, false);
    assert.equal((await timedFetch(5000)(r.at + "/none")).status, 204);
  } finally {
    r.stop();
  }
});

for (const path of ["/silent", "/half"]) {
  test(`an answer that stalls (${path}) is given up on`, { timeout: 5000 }, async () => {
    const r = await realm();
    try {
      await assert.rejects(timedFetch(200)(r.at + path), /abort/i);
    } finally {
      r.stop();
    }
  });
}

test("the caller can still cancel", { timeout: 5000 }, async () => {
  const r = await realm();
  try {
    const ctl = new AbortController();
    const call = timedFetch(60_000)(r.at + "/silent", { signal: ctl.signal });
    setTimeout(() => ctl.abort(), 50);
    await assert.rejects(call, /abort/i);
  } finally {
    r.stop();
  }
});

test("the realm's own client reads answers and errors through it", { timeout: 10_000 }, async () => {
  const server = createServer((req, res) => {
    const bad = req.url?.endsWith("/vm_no");
    res.writeHead(bad ? 400 : 200, { "content-type": "application/json" });
    res.end(bad ? '{"message":"Not yours","code":"P0001"}' : '{"level":3}');
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  try {
    const sb = createClient(`http://127.0.0.1:${(server.address() as AddressInfo).port}`, "anon", { auth: { persistSession: false }, global: { fetch: timedFetch(5000) } });
    assert.deepEqual((await sb.rpc("vm_yes", {})).data, { level: 3 });
    assert.equal((await sb.rpc("vm_no", {})).error?.message, "Not yours");
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
