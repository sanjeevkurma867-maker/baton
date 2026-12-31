// People who stand behind a carrier with little money. The phones, the relay and the contract have to agree
// about who a pool is and who may sign for it.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { hashTypedData, size, type Address, type Hex, type TypedDataDefinition } from "viem";
import { poolAbi, poolsAbi } from "../shared/abi.ts";
import { fat, forPool, poolOf, thin, type Signer } from "../shared/passkey.ts";
import { CONTENTS, pools, rupees, signedBy, walletFirst, type Call } from "../shared/protocol.ts";
import { back, ifLost, leave, OWN_PART, perDay, RENT, room, spare, stake, takeOut, unstake } from "../web/src/backing.ts";
import { Player, todo } from "../web/src/phones/player.ts";
import { readCase } from "../web/src/verdict.ts";
import { tell } from "../web/src/words.ts";
import { finger } from "./finger.ts";
import { begin, byCode, comeBack, cutOff, env, person, table } from "./table.ts";

before(() => begin(8655));
after(() => env.stop());

const send = async (list: Promise<Call[]> | Call[]) => env.chain.receipt(await env.relay(await list));
const message = (a: bigint) => ({ domain: { name: "Test" }, types: { T: [{ name: "a", type: "uint256" }] }, primaryType: "T", message: { a } }) as const satisfies TypedDataDefinition;

test("a phone and the contract agree on where a pool is and who signs for it", async () => {
  const { net, chain } = env;
  const digest = hashTypedData(message(1n));
  const accepts = async (at: Address, d: Hex, sig: Hex) => {
    const phone = await signedBy(net, at, d, sig);
    const contract = await chain.client.readContract({ address: at, abi: poolAbi, functionName: "isValidSignature", args: [d, sig] });
    assert.equal(contract === "0x1626ba7e", phone, "the phone and the contract say the same");
    return phone;
  };
  for (const who of [person(), finger(net)] as Signer[]) {
    for (const rent of [0, 1_200, 10_000]) {
      const at = poolOf(net.pools, who.address, rent);
      const said = await chain.client.readContract({ address: net.pools, abi: poolsAbi, functionName: "poolOf", args: [who.address, BigInt(rent)] });
      assert.equal(at, said);
    }
    const mine = forPool(net.pools, who, 1_200);
    await send([...walletFirst(net, who), pools.start(net, who.address, 1_200)]);
    assert.equal(await accepts(mine.address, digest, await mine.signTypedData(message(1n))), true);
    const stranger = who.point ? finger(net) : person();
    for (const [what, sig] of Object.entries({
      "another message": await mine.signTypedData(message(2n)),
      "another person": await forPool(net.pools, stranger, 1_200).signTypedData(message(1n)),
      "another rent": await forPool(net.pools, who, 1_199).signTypedData(message(1n)),
      "the carrier for themselves": await who.signTypedData(message(1n)),
    })) assert.equal(await accepts(mine.address, digest, sig), false, what);
    assert.equal(await signedBy(net, who.address, digest, await mine.signTypedData(message(1n))), false, "and the pool is not the carrier");
  }
});

test("a signature loses nothing on its way through a code", async () => {
  const digest = hashTypedData(message(7n));
  const { pools: factory } = env.net;
  for (const who of [person(), finger(env.net), forPool(factory, person(), 1_200), forPool(factory, finger(env.net), 65), forPool(factory, finger(env.net, "a-much-longer-name.example"), 0)] as Signer[]) {
    const sig = await who.signTypedData(message(7n));
    const short = thin(sig, digest);
    assert.equal(fat(short, digest), sig);
    if (who.point) assert.ok(size(short) < size(sig) * 0.6, `${size(short)} of ${size(sig)} bytes`);
  }
});

test("a courier with little money carries a parcel, and a loss takes their own part first", async () => {
  const self = person();
  const t = await table({ courier: { self, rent: RENT } });
  const pool = t.courier.me.address;
  assert.equal(todo(t.courier).kind, "pool");
  await assert.rejects(t.courier.takeJob(), /There is no job yet/);
  await t.courier.stake(OWN_PART);
  await t.sync();
  assert.equal(todo(t.courier).kind, "pool", "their own part is not enough");

  const [aunt, friend] = [person(), finger(env.net)];
  await send(back(env.net, aunt, pool, rupees(10_000)));
  await send(back(env.net, friend, pool, rupees(10_000)));
  await t.sync();
  assert.equal(todo(t.courier).kind, "wait", "now it is");
  const full = (await env.chain.pool(pool))!;
  assert.equal(full.carrier, self.address);
  assert.deepEqual(ifLost(full, rupees(20_000)).own, full.own);
  assert.ok(room(full) <= rupees(5_000) && room(full) > rupees(4_999), `at most ten times their own: ${room(full)}`);

  await t.start();
  await t.hand("seller", "warehouse", t.seal);
  await t.hand("warehouse", "courier", t.seal);
  assert.equal((await env.chain.account(pool)).locked, rupees(20_000));
  await env.chain.until(t.host.room.terms!.deliverBy + 1);
  await t.buyer.openCase();
  await t.sync();
  await t.warehouse.show(); // the courier signed for it, and has nothing to show
  await t.sync();
  await t.wait();
  assert.equal(t.host.room.onchain?.state, "Closed");

  const { bond, faults } = await env.chain.account(pool);
  assert.deepEqual([bond, faults], [rupees(2_500), 1]);
  const after = (await env.chain.pool(pool))!;
  assert.equal(after.own, 0n, "the courier's own part is gone");
  assert.equal(after.theirs, rupees(2_500), "and the backers share what is left");
  assert.equal(after.staked, false);
  for (const who of [aunt, friend]) {
    const left = (await env.chain.part(pool, who.address)).value;
    assert.ok(left > rupees(1_249) && left < rupees(1_251), `${left}`);
  }
  await assert.rejects(send(back(env.net, person(), pool, rupees(1_000))), /This carrier owes the backers more than there is/);

  const [fault, ...more] = await env.chain.faults(pool, faults);
  assert.deepEqual([fault, more], [{ id: t.host.room.id, block: t.host.room.openBlock }, []], "the record leads to the case");
  const told = await readCase(env.chain, fault.id, fault.block);
  assert.equal(tell("en", told.verdict), "The courier was responsible");
});

test("a pool behind a fingerprint works with no internet too", async () => {
  const t = await table({ courier: { self: finger(env.net), rent: RENT } });
  await t.courier.stake(OWN_PART);
  await send(back(env.net, person(), t.courier.me.address, rupees(20_000)));
  await t.sync();
  await t.start();
  cutOff(t);
  await byCode(t, "seller", "warehouse", t.seal);
  await byCode(t, "warehouse", "courier", t.seal);
  await byCode(t, "courier", "buyer", t.seal, CONTENTS.match);
  await comeBack(t);
  assert.equal(t.host.room.onchain?.state, "Delivered");
  const { carried, faults, locked } = await env.chain.account(t.courier.me.address);
  assert.deepEqual([carried, faults, locked], [1, 0, 0n]);
});

test("a carrier can change over to a pool and back, and nobody can take their place", async () => {
  const self = person();
  const t = await table({ courier: self });
  const { room: phone } = t.courier;
  const pool = poolOf(env.net.pools, self.address, RENT);
  const lent = new Player(phone, "courier", forPool(env.net.pools, self, RENT), true, { self, rent: RENT });
  const thief = person();
  await new Player(phone, "courier", forPool(env.net.pools, thief, RENT), true, { self: thief, rent: RENT }).join();
  await new Player(phone, "courier", thief).room.post("join", { role: "courier", address: thief.address, was: RENT });
  await t.sync();
  assert.equal(t.host.room.people.courier, self.address);
  await lent.change();
  assert.ok(lent.mine, "their own phone knows at once");
  await t.sync();
  assert.equal(t.host.room.people.courier, pool);
  assert.ok(t.host.room.backed.courier);
  assert.equal(todo(lent).kind, "pool");
  await t.courier.change(RENT);
  await t.sync();
  assert.equal(t.host.room.people.courier, self.address);
  assert.ok(!t.host.room.backed.courier);
  await t.start();
  await assert.rejects(lent.change(), /The seller has made the offer already/);
  await t.sync();
  assert.equal(t.host.room.people.courier, self.address, "the route is signed, so it stays");
});

test("the list of carriers comes from the contract, newest first and nobody twice", async () => {
  const [a, b] = [person(), person()];
  await send(stake(env.net, a, RENT, OWN_PART));
  await send(stake(env.net, b, RENT, OWN_PART));
  const { list, total } = await env.chain.parties();
  assert.deepEqual(list.slice(0, 2).map((p) => p.who), [b, a].map((p) => poolOf(env.net.pools, p.address, RENT)));
  assert.equal(new Set(list.map((p) => p.who)).size, list.length);
  assert.ok(total >= list.length);
  assert.equal((await env.chain.parties(3)).list.length, 3, "a page can ask for the last few only");
  assert.equal(await env.chain.pool(a.address), null, "a person is not a pool");
});

// This one comes last, because it moves the clock by a day and signed payments only last as long.
test("backers earn while they wait, leave with notice, and the carrier takes out only what is spare", async () => {
  const { net, chain } = env;
  const [self, aunt] = [person(), person()];
  const at = poolOf(net.pools, self.address, RENT);
  await send(stake(net, self, RENT, rupees(5_000)));
  await send(back(net, aunt, at, rupees(10_000)));
  await chain.until((await chain.now()) + 86_400);
  const { value, asked } = await chain.part(at, aunt.address);
  const rent = perDay(rupees(10_000), RENT);
  const off = value - rupees(10_000) - rent;
  assert.ok(off > -1_000n && off < 1_000n, `a day's rent, about 3 rupees 28, and not ${off} more`);

  await assert.rejects(send(takeOut(aunt.address, at)), /It is too early for that/);
  await send(leave(net, aunt, at, asked));
  await assert.rejects(send(takeOut(aunt.address, at)), /It is too early for that/);
  const pool = (await chain.pool(at))!;
  assert.ok(spare(pool) > rupees(3_990) && spare(pool) < rupees(4_000), "a tenth of the backers' money has to stay");
  const mine = (await chain.part(at, self.address)).asked;
  await assert.rejects(send(unstake(net, self, at, rupees(4_100), mine)), /The carrier has to put in more of their own first/);
  await send(unstake(net, self, at, spare(pool), mine));
  assert.equal(await chain.balance(self.address), spare(pool));

  await chain.until((await chain.part(at, aunt.address)).leavingAt);
  await send(takeOut(aunt.address, at));
  assert.ok((await chain.balance(aunt.address)) > rupees(10_003));
  assert.equal((await chain.part(at, aunt.address)).value, 0n);
  const last = (await chain.pool(at))!;
  assert.equal(spare(last), last.own, "nobody else is in it, so all of it can go");
});
