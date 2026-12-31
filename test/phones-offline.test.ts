// Phones with no internet at all. They show each other codes, and tell the contract later.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { CONTENTS, pack, rupees, unpack } from "../shared/protocol.ts";
import { Player, todo } from "../web/src/phones/player.ts";
import { Room, type Saved } from "../web/src/phones/room.ts";
import { codesOf, Reel } from "../web/src/phones/slip.ts";
import { begin, byCode, comeBack, cutOff, env, Line, scan, table } from "./table.ts";

before(() => begin(8644));
after(() => env.stop());

for (const [name, cash] of [["paid for in advance", false], ["paid for in cash", true]] as const) {
  test(`a box ${name} travels out and back with no internet at all`, async () => {
    const t = await table({}, { cash });
    // Both seals are made of seeds, so whoever checks one needs its mark.
    const [mark, back] = [`0x${"5e".repeat(657)}`, `0x${"a1".repeat(657)}`] as const;
    Object.assign(t.seal, { mark });
    Object.assign(t.backSeal, { mark: back });
    await t.start();
    cutOff(t);
    await byCode(t, "seller", "warehouse", t.seal);
    await byCode(t, "warehouse", "courier", t.seal);
    await byCode(t, "courier", "buyer", t.seal, CONTENTS.match);
    for (const p of [t.courier, t.buyer]) assert.equal(p.room.order?.state, "Delivered", "both phones know what the contract does not know yet");
    assert.equal(todo(t.buyer).kind, "keep");
    assert.equal(t.warehouse.room.holder, "courier", "the warehouse was not there");

    await t.buyer.askReturn();
    assert.equal(todo(t.courier).kind, "wait");
    assert.equal(await scan(t.courier, t.buyer.room.codeFor("buyer")!), "receipt", "the buyer's code also says that it goes back");
    assert.equal(todo(t.courier).kind, "collect");
    await byCode(t, "buyer", "courier", t.backSeal, CONTENTS.match, 430, cash);
    await byCode(t, "courier", "warehouse", t.backSeal, CONTENTS.notOpened, 430);
    await byCode(t, "warehouse", "seller", t.backSeal, CONTENTS.match, 431);
    assert.deepEqual(t.seller.room.want.map((s) => s.mark), [back], "the seller could check the seeds of the new seal");
    assert.equal(t.seller.room.order?.state, "Closed");
    assert.equal((await env.chain.order(t.host.room.terms!)).state, "Open", "and the contract has heard nothing so far");

    await comeBack(t);
    assert.equal((await env.chain.order(t.host.room.terms!)).state, "Closed");
    assert.ok(t.rooms.every((r) => r.receipts.length === 6 && !r.due), "everyone has every receipt now");
    assert.equal(t.seller.room.trouble, undefined);
    const { money, cover } = await t.purse();
    assert.deepEqual(money, t.host.room.before);
    assert.deepEqual(cover, { warehouse: 0n, courier: 0n });
    assert.deepEqual(t.host.room.notesHeld, { buyer: 0n, courier: 0n });
  });
}

test("a receipt reaches the contract even if the phone that made it never comes back", async () => {
  const t = await table();
  await t.start();
  await t.hand("seller", "warehouse", t.seal);
  await t.hand("warehouse", "courier", t.seal);
  cutOff(t);
  await byCode(t, "courier", "buyer", t.seal, CONTENTS.match);
  await comeBack(t, ["buyer"]); // the courier's phone falls into a river
  assert.equal(t.host.room.onchain?.state, "Delivered");
  assert.equal(await env.chain.balance(t.seller.me.address), rupees(19_600), "the seller is paid all the same");
});

test("a phone that restarts with no internet still knows everything", async () => {
  const t = await table();
  await t.start();
  cutOff(t);
  await byCode(t, "seller", "warehouse", t.seal);
  const saved = unpack<Saved>(pack(t.warehouse.room.saved()));
  const line = new Line();
  line.on = false;
  const room = new Room(line.chain(env.chain), line.mail(t.mail), line.relay, t.lock);
  await room.restore(saved);
  room.reach(false);
  const again = new Player(room, "warehouse", t.warehouse.me);
  assert.equal(todo(again).kind, "carry");
  assert.equal(room.packed, 412);
  await scan(t.courier, room.codeFor("warehouse")!);
  const look = await t.courier.look(t.seal);
  await t.courier.receive(look, 412, CONTENTS.notOpened);
  await scan(again, t.courier.room.codeFor("courier")!);
  await again.give();
  line.on = true;
  room.reach(true);
  await room.tend();
  await t.sync();
  assert.equal(t.host.room.holder, "courier", "what it kept went out as soon as it could");
});

test("a code that is old, foreign or forged is refused in plain words", async () => {
  const [t, other] = [await table(), await table()];
  await t.start();
  await other.start();
  const read = async (code: string[]) => scan(t.seller, code);
  await assert.rejects(read(["https://example.com"]), /not a code from a Baton phone/);
  await assert.rejects(read(["BATON:!!"]), /not a code from a Baton phone/);
  await other.hand("seller", "warehouse", other.seal);
  await assert.rejects(read(other.seller.room.codeFor("seller")!), /belongs to another parcel/);

  const look = await t.warehouse.look(t.seal);
  await t.warehouse.receive(look, 412, CONTENTS.notOpened);
  const offer = t.warehouse.room.codeFor("warehouse")!;
  await assert.rejects(read([offer[0].slice(0, 60) + (offer[0][60] === "A" ? "B" : "A") + offer[0].slice(61)]), /not a code/, "read wrongly");
  const { net } = env;
  const { id, terms, offer: signed } = t.warehouse.room;
  const forged = codesOf({ net, id: id!, terms: terms! }, {
    list: [{ ...signed!, h: { ...signed!.h, weight: 410 } }], seals: [], turned: false, asked: false,
  });
  await assert.rejects(read(forged), /does not fit this parcel/, "changed on purpose");
  assert.equal(t.seller.room.offer, undefined);
  assert.equal(await read(offer), "offer");
  await t.seller.give();
  await assert.rejects(read(offer), /That code is an old one/);
});

test("the seller alone can tell the contract about a whole trip", async () => {
  const t = await table();
  await t.start();
  cutOff(t);
  await byCode(t, "seller", "warehouse", t.seal);
  await byCode(t, "warehouse", "courier", t.seal);
  await byCode(t, "courier", "buyer", t.seal, CONTENTS.match);
  await t.buyer.askReturn();
  await scan(t.courier, t.buyer.room.codeFor("buyer")!);
  await byCode(t, "buyer", "courier", t.backSeal, CONTENTS.match);
  await byCode(t, "courier", "seller", t.backSeal, CONTENTS.match);
  await comeBack(t, ["seller"]);
  assert.equal(t.host.room.onchain?.state, "Closed", "delivery, refund and return, all from one phone");
  assert.equal(await env.chain.balance(t.buyer.me.address), rupees(20_500));
});

test("a moving code can be read in any order, and two codes never mix", () => {
  const known = { net: env.net, id: `0x${"12".repeat(32)}`, terms: { seller: `0x${"1".repeat(40)}`, buyer: `0x${"2".repeat(40)}`, route: [] } } as unknown as Parameters<typeof codesOf>[0];
  const code = (b: string) => codesOf(known, { list: [], seals: [{ address: `0x${b.repeat(20)}`, mark: `0x${b.repeat(657)}` }], turned: true, asked: false });
  const [a, b] = [code("aa"), code("bb")];
  assert.equal(a.length, 2);
  const reel = new Reel();
  assert.equal(reel.add(a[1]), null);
  assert.equal(reel.add(a[1]), null, "the same picture twice");
  assert.equal(reel.add(b[0]), null, "the other phone shows something new");
  assert.equal(reel.add(a[0]), null);
  assert.ok(reel.add(a[1]));
});
