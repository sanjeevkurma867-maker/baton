// How the server hands out the pages. It needs a finished build, which `npm run build` makes.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { Hono } from "hono";
import live from "../docs/live.json" with { type: "json" };
import { addPages, stayAwake, wifi } from "../server/site.ts";
import type { Net } from "../shared/protocol.ts";
import { CODE, VIDEO } from "../web/src/links.ts";
import { stories } from "../web/src/story/stories.ts";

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

test("the demo on this computer can pay its gas, whoever has a key for the test network in .env", { timeout: 60_000 }, async () => {
  const env = { ...process.env, CHAIN_PORT: "8701", PORT: "8702", NETWORK: "base-sepolia", RELAYER_KEY: `0x${"11".repeat(32)}` };
  const demo = spawn(process.execPath, ["scripts/local.ts"], { env, stdio: "ignore" });
  process.once("exit", () => demo.kill()); // even if this ends badly
  try {
    let relay: { balanceWei: string } | undefined;
    for (const end = Date.now() + 45_000; !relay && Date.now() < end; await new Promise((r) => setTimeout(r, 200))) {
      relay = await fetch("http://127.0.0.1:8702/api/health").then((r) => r.json(), () => undefined);
    }
    assert.ok(BigInt(relay!.balanceWei) > 10n ** 18n);
  } finally {
    demo.kill();
  }
});

test("the README and the site send people to the same video and the same code", () => {
  const readme = readFileSync("README.md", "utf8");
  assert.equal(/^\*\*Video:\*\* (https:\/\/\S+)/m.exec(readme)?.[1], VIDEO);
  for (const [, to] of readme.matchAll(/https:\/\/youtu\.be\/([\w-]+)/g)) assert.ok(VIDEO.endsWith(to), `an old video: ${to}`);
  assert.ok(readme.includes(`(${CODE}/actions/`), "the sign for the tests belongs to this repository");
  for (const what of ["Live site", "Video", "Project document", "Contract", "Run it yourself"]) assert.match(readme.slice(0, 2500), new RegExp(`^\\*\\*${what}:\\*\\* `, "m"), `${what} is missing at the top`);
  assert.match(readme, /^## Project abstract$/m, "the organisers ask for a project abstract");
  const { net } = JSON.parse(readFileSync("deployments/base-sepolia.json", "utf8")) as { net: Net };
  assert.equal(/^\*\*Contract:\*\* \[(0x\w{40})\]/m.exec(readme)?.[1], net.baton, "the contract at the top is the one that is online");
});

test("the cases that the site shows were decided by the contract that is online, one for every story", () => {
  const { net } = JSON.parse(readFileSync("deployments/base-sepolia.json", "utf8")) as { net: Net };
  assert.deepEqual([live.chainId, live.baton], [net.chainId, net.baton]);
  assert.deepEqual(live.stories.map((s) => s.id).sort(), stories.map((s) => s.id).sort());
});
