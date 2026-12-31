// contracts/test/Every.t.sol shows that an honest person is safe if they do what their phone says.
// These tests check that the phones really say it.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { CONTENTS, rupees } from "../shared/protocol.ts";
import { todo, type Player } from "../web/src/phones/player.ts";
import { readCase } from "../web/src/verdict.ts";
import { tell } from "../web/src/words.ts";
import { begin, env, PHOTO, table, thousands, type Table } from "./table.ts";

before(() => begin(8695));
after(() => env.stop());

const says = (p: Player) => {
  const now = todo(p);
  return now.kind === "wait" ? `${tell("en", now.title)}. ${tell("en", now.body)}` : now.kind;
};
/** The buyer has the phone and wants to send it back. */
async function wantsReturn({ cash = false, spend }: { cash?: boolean; spend?: (t: Table) => Promise<void> } = {}) {
  const t = await table({}, { cash });
  await t.start();
  await t.hand("seller", "warehouse", t.seal);
  await t.hand("warehouse", "courier", t.seal);
  await t.hand("courier", "buyer", t.seal, CONTENTS.match);
  await spend?.(t);
  await t.buyer.askReturn();
  await t.sync();
  return t;
}

test("a courier and a buyer who lie together about the item do not get away with it", async () => {
  const t = await table({}, { cash: true });
  await t.start();
  await t.hand("seller", "warehouse", t.seal);
  await t.hand("warehouse", "courier", t.seal);
  await t.hand("courier", "buyer", t.seal, CONTENTS.wrong); // they keep the phone
  assert.equal(says(t.seller), "prove");
  assert.match(says(t.courier), /You pay only if the panel finds that it is not true/);
  assert.match(says(t.warehouse), /You are not responsible for it/);
  await t.seller.escalate(PHOTO);
  await t.sync();
  assert.deepEqual(t.host.room.nameable, ["seller", "courier"], "the warehouse said nothing, and the buyer has nothing here");
  await t.host.vote(t.courier.me.address);
  await t.sync();
  const { money } = await t.purse();
  assert.deepEqual(thousands([money.seller, money.courier, money.warehouse, money.buyer]), [70_000, 29_500, 50_000, 500]);
  const end = await readCase(env.chain, t.host.room.id!, t.host.room.openBlock);
  assert.equal(tell("en", end.verdict), "The courier was responsible");
  assert.ok(end.rows.some((r) => r.text.some((l) => tell("en", l) === "The buyer and the courier signed that the seal was whole and the item was wrong.")));
});

test("the reviewers can name everybody who could be behind it, and nobody else", async () => {
  const t = await table();
  await t.start();
  await t.hand("seller", "warehouse", t.seal);
  await t.hand("warehouse", "courier", t.seal);
  assert.deepEqual(t.host.room.nameable, [], "nobody asked them");
  await t.hand("courier", "buyer", t.seal, CONTENTS.wrong);
  await t.seller.escalate();
  await t.sync();
  assert.deepEqual(t.host.room.nameable, ["seller", "courier", "buyer"]);
  for (const who of t.host.room.nameable) {
    const o = await env.chain.order(t.host.room.terms!);
    assert.equal(o.stage, "Panel", `nobody was named before the ${who}`);
  }
  await assert.rejects(t.host.vote(t.warehouse.me.address), /does not allow/);
});

test("a return passes by a warehouse that took its money out", async () => {
  const t = await wantsReturn({ spend: (t) => t.warehouse.takeOut(rupees(30_001)) });
  await t.hand("buyer", "courier", t.backSeal, CONTENTS.match);
  assert.equal(says(t.courier), "You have the box. Hand it to the seller. You are responsible until the seller signs.");
  assert.equal(says(t.warehouse), "The courier has the box. It goes to the seller next.");
  // The warehouse asks for it all the same. The contract would not make it pay, so the courier's phone shows nothing.
  await t.warehouse.receive(await t.warehouse.look(t.backSeal), 412, CONTENTS.notOpened);
  await t.sync();
  assert.equal(t.courier.room.offer, undefined);
  await t.hand("courier", "seller", t.backSeal, CONTENTS.match);
  assert.equal(t.host.room.onchain?.state, "Closed");
});

test("a courier without the money for it cannot sign for a return", async () => {
  const poor = await wantsReturn({ spend: (t) => t.courier.takeOut(rupees(30_000)) });
  const look = await poor.courier.look(poor.backSeal);
  await assert.rejects(poor.courier.receive(look, 412, CONTENTS.match), /not enough money left/);
  assert.equal(poor.buyer.room.offer, undefined);
  // The courier has the notes from the door. Giving them back puts the same amount into the bond, so that works.
  const paid = await wantsReturn({ cash: true, spend: (t) => t.courier.takeOut(rupees(29_500)) });
  await assert.rejects(paid.courier.receive(await paid.courier.look(paid.backSeal), 412, CONTENTS.match), /not enough money left/);
  await paid.hand("buyer", "courier", paid.backSeal, CONTENTS.match, 412, { notes: true });
  assert.equal(paid.host.room.onchain?.state, "Returning");
});

test("nobody lets go of a return before the contract knows about it", async () => {
  for (const notes of [false, true]) {
    const t = await wantsReturn({ cash: notes });
    await t.courier.receive(await t.courier.look(t.backSeal), 412, CONTENTS.match, { notes });
    await t.sync();
    // Both of them sign, but the transaction takes its time.
    const { room } = t.buyer;
    const { record } = room;
    room.record = async () => {};
    await t.buyer.give();
    await t.sync();
    assert.match(says(t.buyer), /^Keep the box for now/);
    assert.match(says(t.courier), /^Do not take the box yet/);
    room.record = record;
    await room.record(room.due!);
    await t.sync();
    assert.equal(says(t.buyer), notes ? "You have been refunded. You have ₹20,000 in cash. Give the box to the courier."
      : "You have been refunded. The contract paid you ₹20,000. Give the box to the courier.");
    assert.match(says(t.courier), /^You have the box/);
    assert.equal(await env.chain.balance(t.buyer.me.address), rupees(notes ? 500 : 20_500));
  }
});

test("cash at the door goes to a carrier, never straight to the seller", async () => {
  for (const cash of [true, false]) {
    const t = await table({}, { cash });
    await t.start();
    await t.buyer.receive(await t.buyer.look(t.seal), 412, CONTENTS.match);
    await t.sync();
    assert.equal(!!t.seller.room.offer, !cash, "the contract takes the notes out of a carrier's bond");
  }
});
