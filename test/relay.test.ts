// The relay must be useful to honest people and useless to everyone else.
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { encodeFunctionData } from "viem";
import { generatePrivateKey, mnemonicToAccount, privateKeyToAccount } from "viem/accounts";
import { batonAbi, poolsAbi, testRupeeAbi } from "../shared/abi.ts";
import {
  backNonce, bondNonce, calls, CONTENTS, pack, pools, randomHash, rupees, signPayment, signWithdraw, stakeNonce,
} from "../shared/protocol.ts";
import { createApp } from "../server/app.ts";
import { World } from "../web/src/story/world.ts";
import { setup } from "./setup.ts";

let env: Awaited<ReturnType<typeof setup>>;
before(async () => { env = await setup(8621); });
after(() => env.stop());

const post = async (path: string, body: string) => {
  const res = await fetch(env.url + path, { method: "POST", body });
  return { status: res.status, body: (await res.json()) as { error?: string; id?: string; n?: number; hash?: string } };
};
const relay = (list: unknown) => post("/api/relay", JSON.stringify({ calls: list }));

test("forwards only signed Baton actions and test money", async () => {
  const { net } = env;
  const admin = encodeFunctionData({ abi: batonAbi, functionName: "depositBond", args: [1n] });
  const transfer = encodeFunctionData({ abi: testRupeeAbi, functionName: "transfer", args: [net.baton, 1n] });
  const hidden = encodeFunctionData({ abi: batonAbi, functionName: "multicall", args: [[admin]] });
  for (const bad of [
    [{ to: net.baton, data: admin }], [{ to: net.token, data: transfer }], [{ to: net.baton, data: hidden }],
    [{ to: net.batch, data: hidden }], [{ to: "0x1", data: "0x" }], [null], [], "x", Array(13).fill(calls.mint(net, net.baton, 1n)),
  ]) {
    const r = await relay(bad);
    assert.equal(r.status, 400, JSON.stringify(bad).slice(0, 80));
  }
  assert.equal((await post("/api/relay", "{")).status, 400);
  assert.equal((await post("/api/relay", `{"calls":"${"x".repeat(70_000)}"}`)).status, 413);
});

test("a carrier can put up a bond and take it back without ever holding gas", async () => {
  const { net, chain } = env;
  const carrier = privateKeyToAccount(generatePrivateKey());
  const [salt, amount] = [randomHash(), rupees(500)];
  const send = async (...list: object[]) => {
    const r = await relay(list);
    assert.equal(r.status, 200, r.body.error);
    await chain.receipt(r.body.hash as `0x${string}`);
  };
  await send(
    calls.mint(net, carrier.address, amount),
    calls.addBond(net, carrier.address, amount, salt, await signPayment(net, carrier, amount, bondNonce(salt))),
  );
  assert.equal((await chain.account(carrier.address)).bond, amount);
  const asks = async () => signWithdraw(net, carrier, amount, await chain.asked(carrier.address));
  await send(calls.withdrawBond(net, carrier.address, amount, await asks()));
  assert.equal(await chain.balance(carrier.address), amount);
});

test("serves the pools our factory made, and no lookalikes", async () => {
  const { net, chain } = env;
  const [rider, backer] = [generatePrivateKey(), generatePrivateKey()].map((k) => privateKeyToAccount(k));
  const pool = await chain.client.readContract({ address: net.pools, abi: poolsAbi, functionName: "poolOf", args: [rider.address, 1_200n] });
  const salt = randomHash();
  const [own, theirs] = [rupees(100), rupees(1_000)];
  const list = [
    calls.mint(net, rider.address, own), calls.mint(net, backer.address, theirs),
    pools.stake(pool, rider.address, own, salt, await signPayment(net, rider, own, stakeNonce(salt), pool)),
    pools.back(pool, backer.address, theirs, salt, await signPayment(net, backer, theirs, backNonce(salt), pool)),
  ];
  for (const early of [list, [{ ...list[3], to: rider.address }], [pools.start(net, backer.address, 1_200), ...list]]) {
    const fake = await relay(early);
    assert.equal(fake.status, 400);
    assert.match(fake.body.error!, /only forwards/);
  }
  const good = await relay([pools.start(net, rider.address, 1_200), ...list]); // made and filled at once
  assert.equal(good.status, 200, good.body.error);
  await chain.receipt(good.body.hash as `0x${string}`);
  assert.equal((await chain.account(pool)).bond, own + theirs, "all of it covers parcels now");
});

test("passes on the contract's reason when it refuses", async () => {
  const w = new World(env.net, env.chain, env.relay);
  await w.open();
  const r = await relay([calls.finalize(env.net, w.terms)]);
  assert.equal(r.status, 400);
  assert.equal(r.body.error, "The order is not at that stage.");
});

test("a relay that cannot reach the chain says so, and does not blame the call or the caller", async () => {
  const net = { ...env.net, rpcUrl: "http://127.0.0.1:1" }; // nobody listens there
  const { app } = createApp({ net, publicNet: net, relayer: privateKeyToAccount(generatePrivateKey()), log: () => {} });
  const w = new World(env.net, env.chain, env.relay);
  await w.open();
  const r = await app.request("/api/relay", { method: "POST", body: JSON.stringify({ calls: [calls.finalize(env.net, w.terms)] }) });
  assert.equal(r.status, 500);
  assert.deepEqual(await r.json(), { error: "The relay could not do that just now. Please try again." });
});

test("many people at once each get their own transaction", async () => {
  const worlds = Array.from({ length: 6 }, () => new World(env.net, env.chain, env.relay));
  await Promise.all(worlds.map((w) => w.open()));
  assert.equal(new Set(worlds.map((w) => w.txs[0].hash)).size, 6);
});

/** More relays for the same chain, each with money for gas. The accounts are the published ones of every test chain. */
const another = (account: number, net = env.net) => {
  const relayer = mnemonicToAccount("test test test test test test test test test test test junk", { addressIndex: account });
  const { app } = createApp({ net, publicNet: net, relayer, log: () => {} });
  return async () => {
    const body = JSON.stringify({ calls: [calls.mint(net, relayer.address, 1n)] });
    const r = await (await app.request("/api/relay", { method: "POST", body })).json() as { hash: `0x${string}`; error?: string };
    assert.ok(r.hash, r.error);
    return r.hash;
  };
};

test("nobody stands in line while the calls of the others are tried", { timeout: 20_000 }, async () => {
  let [asked, go] = [0, () => {}];
  const six = new Promise<void>((ok) => { go = ok; });
  // A way to the chain that answers nobody before six people have asked.
  const way = createServer(async (req, res) => {
    let body = "";
    for await (const part of req) body += part;
    const tries = body.split("eth_estimateGas").length - 1;
    if ((asked += tries) >= 6) go();
    if (tries) await six;
    const answer = await fetch(env.net.rpcUrl, { method: "POST", headers: { "content-type": "application/json" }, body });
    res.setHeader("content-type", "application/json").end(await answer.text());
  }).listen(0, "127.0.0.1");
  await once(way, "listening");
  const send = another(5, { ...env.net, rpcUrl: `http://127.0.0.1:${(way.address() as AddressInfo).port}` });
  const hashes = await Promise.all(Array.from({ length: 6 }, send));
  assert.equal(new Set(hashes).size, 6);
  for (const h of hashes) await env.chain.receipt(h);
  way.close();
});

test("two relays can share one account", async () => {
  const [one, two] = [another(6), another(6)];
  for (const send of [one, two, two, one, one, two, one]) await env.chain.receipt(await send());
});

test("a transaction that gets lost does not hold up the ones after it for long", async (t) => {
  const node = (method: string, ...params: unknown[]) => env.chain.client.request({ method, params } as never);
  const send = another(7);
  await env.chain.receipt(await send());
  await node("evm_setAutomine", false);
  const lost = await send();
  await node("anvil_dropTransaction", lost);
  await node("evm_setAutomine", true);
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const stuck = await send(); // it has the number after the one that is missing
  t.mock.timers.tick(21_000);
  const good = [await send(), await send()];
  t.mock.timers.reset();
  for (const h of [...good, stuck]) await env.chain.receipt(h);
  await assert.rejects(env.chain.client.getTransaction({ hash: lost }));
});

test("a waiting phone hears about a message as soon as it arrives", async () => {
  const { body } = await post("/api/rooms", "");
  const waiting = fetch(`${env.url}/api/rooms/${body.id}?after=0&wait=1`).then((r) => r.json());
  await new Promise((r) => setTimeout(r, 50));
  const began = Date.now();
  await post(`/api/rooms/${body.id}`, JSON.stringify({ kind: "hello", body: "hi" }));
  assert.deepEqual(await waiting, { messages: [{ n: 1, kind: "hello", body: "hi" }] });
  assert.ok(Date.now() - began < 1_000);
  assert.equal((await fetch(`${env.url}/api/rooms/nope`)).status, 404);
  assert.equal((await post(`/api/rooms/${body.id}`, JSON.stringify({ kind: 1, body: {} }))).status, 400);
});

/** Puts one order's terms and receipts in a room, the way phones do. */
async function room(w: World) {
  const { body } = await post("/api/rooms", "");
  const say = (kind: string, value: string) => post(`/api/rooms/${body.id}`, JSON.stringify({ kind, body: value }));
  await say("terms", pack({ terms: w.terms }));
  return say;
}

test("the watchtower answers for a courier whose phone is off", async () => {
  const w = new World(env.net, env.chain, env.relay);
  await w.open();
  const receipts = [
    await w.hand("seller", "warehouse"), await w.hand("warehouse", "courier"),
    await w.hand("courier", "buyer", { contents: CONTENTS.match }),
  ];
  const say = await room(w);
  for (const x of receipts.toReversed()) await say("receipt", pack(x));
  await w.chain.until(w.terms.deliverBy + 1);
  await w.openCase();
  assert.equal((await w.chain.order(w.terms)).stage, "Baton");
  await env.watch();
  assert.equal((await w.chain.order(w.terms)).state, "Delivered");
  assert.match(env.lines.join("\n"), /watchtower answered/);
});

test("the watchtower moves the baton to whoever really has the parcel", async () => {
  const w = new World(env.net, env.chain, env.relay);
  await w.open();
  const say = await room(w);
  for (const x of [await w.hand("seller", "warehouse"), await w.hand("warehouse", "courier")]) await say("receipt", pack(x));
  await w.chain.until(w.terms.deliverBy + 1);
  await w.openCase();
  await env.watch();
  assert.equal((await w.chain.order(w.terms)).holder, w.people.courier.address);
  await env.watch(); // nothing new to show, so it must not reset the courier's deadline
  const before = (await w.chain.order(w.terms)).respondBy;
  await env.watch();
  assert.equal((await w.chain.order(w.terms)).respondBy, before);
});

test("the watchtower closes a return the seller signed for", async () => {
  const w = new World(env.net, env.chain, env.relay);
  await w.open();
  const say = await room(w);
  for (const [a, b] of [["seller", "warehouse"], ["warehouse", "courier"]] as const) await say("receipt", pack(await w.hand(a, b)));
  const home = await w.hand("courier", "buyer", { contents: CONTENTS.match });
  await say("receipt", pack(home));
  await w.confirmDelivery(home);
  const back = await w.hand("buyer", "courier", { contents: CONTENTS.match, reseal: true });
  await say("receipt", pack(back));
  await w.collectReturn(back);
  await say("receipt", pack(await w.hand("courier", "warehouse", { returning: true })));
  await say("receipt", pack(await w.hand("warehouse", "seller", { returning: true })));
  await w.chain.until((await w.chain.order(w.terms)).until + 1);
  await w.openCase();
  await env.watch();
  assert.equal((await w.chain.order(w.terms)).state, "Closed");
  assert.equal((await w.chain.account(w.people.warehouse.address)).locked, 0n);
});

test("junk in a room cannot hide a good receipt or move the baton", async () => {
  const w = new World(env.net, env.chain, env.relay);
  await w.open();
  const x = await w.hand("seller", "warehouse");
  const say = await room(w);
  await say("receipt", pack({ ...x, toSig: x.fromSig }));
  await say("receipt", "not even json");
  await say("receipt", pack({ h: { at: 9e9 } }));
  await w.chain.until(w.terms.deliverBy + 1);
  await w.openCase();
  await env.watch();
  assert.equal((await w.chain.order(w.terms)).holder, w.people.seller.address, "junk alone changes nothing");
  await say("receipt", pack(x));
  await env.watch();
  assert.equal((await w.chain.order(w.terms)).holder, w.people.warehouse.address, "the good one still counts");
});
