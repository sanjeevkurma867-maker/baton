// How the server hands out the pages. It needs a finished build, which `npm run build` makes.
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { Hono } from "hono";
import { addPages, stayAwake, wifi } from "../server/site.ts";
import type { Net } from "../shared/protocol.ts";

const skip = existsSync("web/dist/index.html") ? false : "the site is not built";
const app = new Hono();
addPages(app, { rpcUrl: "https://node.test/rpc" } as Net);
const kept = (r: Response) => r.headers.get("Cache-Control");

test("a file that an update took away is missing, and not the front page", { skip }, async () => {
  for (const path of ["/assets/index-old.js", "/art/old.webp"]) {
    const r = await app.request(`http://baton.test${path}`);
    assert.equal(r.status, 404);
    assert.equal(kept(r), null, "nobody may remember that it was missing");
  }
  assert.equal((await app.request("http://baton.test/anything")).status, 200, "any other address opens the site");
});

test("browsers keep what never changes, and ask again for what does", { skip }, async () => {
  const script = readdirSync("web/dist/assets").find((f) => f.endsWith(".js"))!;
  assert.match(kept(await app.request(`http://baton.test/assets/${script}`))!, /immutable/);
  assert.match(kept(await app.request("http://baton.test/art/van.webp"))!, /max-age=86400/);
  for (const path of ["/", "/sw.js"]) assert.equal(kept(await app.request(`http://baton.test${path}`)), "no-cache");
});

test("scripts travel packed, for phones on a slow line", { skip }, async () => {
  const script = readdirSync("web/dist/assets").find((f) => /^index-.*\.js$/.test(f))!;
  const size = async (way: string) => {
    const r = await app.request(`http://baton.test/assets/${script}`, { headers: { "Accept-Encoding": way } });
    assert.equal(r.status, 200);
    assert.match(r.headers.get("Content-Type")!, /javascript/);
    assert.equal(r.headers.get("Content-Encoding"), way === "identity" ? null : way);
    assert.match(kept(r)!, /immutable/);
    return (await r.arrayBuffer()).byteLength;
  };
  const plain = await size("identity");
  assert.ok((await size("br")) < plain * 0.3);
  assert.ok((await size("gzip")) < plain * 0.35);
});

test("a shared link shows a picture with its whole address", { skip }, async () => {
  const picture = async (headers = {}) => /og:image" content="([^"]+)"/.exec(await (await app.request("http://baton.test/", { headers })).text())?.[1];
  assert.equal(await picture(), "http://baton.test/preview.jpg");
  assert.equal(await picture({ "X-Forwarded-Proto": "https" }), "https://baton.test/preview.jpg", "behind a host that adds https");
  const r = await app.request("http://baton.test/preview.jpg");
  assert.equal(r.headers.get("Content-Type"), "image/jpeg");
  assert.ok((await r.arrayBuffer()).byteLength < 300_000, "chat apps leave out big pictures");
});

test("a free server calls itself before its 15 minutes are over, and a call that fails does no harm", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const call = t.mock.method(globalThis, "fetch", async () => { throw new Error("no line"); });
  stayAwake("https://baton.test");
  for (const times of [1, 2, 3]) {
    t.mock.timers.tick(14 * 60_000);
    await new Promise(setImmediate); // an error that nobody catches would stop the server here
    assert.ok(call.mock.callCount() >= times);
  }
  assert.deepEqual(call.mock.calls[0].arguments, ["https://baton.test/api/config"]);
});

test("phones find a laptop in the network where it is now", () => {
  const at = (address: string) => [{ address, family: "IPv4", internal: address.startsWith("127.") }] as never;
  const lo0 = at("127.0.0.1");
  assert.equal(wifi({ lo0, utun3: at("10.8.0.2"), en0: at("192.168.0.130") }), "192.168.0.130", "and not in its VPN");
  assert.equal(wifi({ lo0, bridge100: at("192.168.2.1") }), "192.168.2.1", "it may be the hotspot itself");
  assert.equal(wifi({ lo0, en0: at("169.254.7.7") }), undefined, "nobody is in that network");
});

test("no page lets in a script, or a frame, from anywhere else", { skip }, async () => {
  for (const path of ["/", "/anything", "/sw.js"]) {
    const rules = (await app.request(`http://baton.test${path}`)).headers.get("Content-Security-Policy")!;
    assert.match(rules, /default-src 'none'/);
    assert.match(rules, /script-src 'self'(;|$)/);
    assert.match(rules, /frame-ancestors 'none'/);
    assert.match(rules, /connect-src 'self' https:\/\/node\.test(;|$)/, "it may only talk to us and to the chain");
  }
});
