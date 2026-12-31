// Anyone can read a case from a public node, including one that only searches a little at a time.
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { after, before, test } from "node:test";
import { HttpRequestError } from "viem";
import { Chain, explain } from "../shared/chain.ts";
import { World } from "../web/src/story/world.ts";
import { readCase } from "../web/src/verdict.ts";
import { BOOKS } from "../web/src/words.ts";
import { setup } from "./setup.ts";

type Ask = { id: number; method: string; params: { fromBlock?: string; toBlock?: string }[] };
const asked: number[] = [];
let env: Awaited<ReturnType<typeof setup>>;
let strict: Server;

before(async () => {
  env = await setup(8651);
  // A node like sepolia.base.org, which refuses to search more than 200 blocks at once.
  strict = createServer(async (req, res) => {
    let body = "";
    for await (const part of req) body += part;
    const list = [JSON.parse(body)].flat() as Ask[];
    const answers = await Promise.all(list.map(async (r) => {
      if (r.method === "eth_getLogs") {
        const span = Number(r.params[0].toBlock) - Number(r.params[0].fromBlock) + 1;
        asked.push(span);
        if (span > 200) return { jsonrpc: "2.0", id: r.id, error: { code: -32614, message: "eth_getLogs is limited to a 200 range" } };
      }
      return (await fetch(env.net.rpcUrl, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(r) })).json();
    }));
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify(body.startsWith("[") ? answers : answers[0]));
  }).listen(8653);
});
after(() => {
  strict.close();
  env.stop();
});

/** The test chain slows down sharply when asked for many blocks at once. */
const mine = async (blocks: number) => {
  for (let n = 0; n < blocks; n += 250) {
    await env.chain.client.request({ method: "anvil_mine", params: ["0xfa", "0x1"] } as never);
  }
};

test("a case is read to its end, however long the order takes", async () => {
  const w = new World(env.net, env.chain, env.relay, { deliverIn: 60_000 });
  await w.open();
  await mine(2_250);
  await w.confirmDelivery(await w.hand("seller", "buyer"));
  await w.chain.until((await w.chain.order(w.terms)).until + 1);
  await w.finalize();
  await mine(250);

  const other = new World(env.net, env.chain, env.relay);
  await other.open(); // someone else's order must not appear in this one
  const wanted = ["Opened", "Delivered", "Finalized"];
  const names = async (c: Chain) => (await c.history(w.id, w.openBlock)).map((e) => e.eventName);
  assert.deepEqual(await names(env.chain), wanted);
  assert.deepEqual(await names(new Chain({ ...env.net, rpcUrl: "http://127.0.0.1:8653" })), wanted);
  assert.ok(asked.some((n) => n > 200) && asked.filter((n) => n <= 200).length > 10, "it had to take smaller steps");

  const { verdict, rows } = await readCase(env.chain, w.id, w.openBlock);
  assert.equal(verdict, "The order finished and the seller was paid");
  assert.equal(rows.length, 3);
});

test("a bad line is told in plain words, and nobody searches for long without one", async (t) => {
  const url = "https://node.test";
  const [gone, busy] = [new HttpRequestError({ url }), new HttpRequestError({ url, status: 429 })];
  const chain = new Chain(env.net);
  t.mock.method(chain.client, "getBlockNumber", async () => 5_000n);
  const ask = t.mock.method(chain.client, "request", async () => { throw gone; });
  await assert.rejects(chain.history(`0x${"1".repeat(64)}`, 1), gone);
  assert.equal(ask.mock.callCount(), 1, "a shorter search would not help");
  assert.equal(explain(gone), "No answer. Check your internet and try again.");
  assert.equal(explain(busy), "The blockchain does not answer yet.");
  for (const book of Object.values(BOOKS)) for (const e of [gone, busy]) assert.ok(explain(e) in book);
});
