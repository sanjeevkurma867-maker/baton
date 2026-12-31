// Other ways to sign and to pay: a fingerprint instead of a key, and banknotes instead of tokens.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import encodeQR from "qr";
import type { Signer } from "../shared/passkey.ts";
import { CONTENTS, NO_HASH, NOBODY, rupees, signHandover, signTap, type Handover } from "../shared/protocol.ts";
import { Player, todo } from "../web/src/phones/player.ts";
import { ROLES } from "../web/src/phones/room.ts";
import type { Place } from "../web/src/story/world.ts";
import { readCase } from "../web/src/verdict.ts";
import { tell } from "../web/src/words.ts";
import { finger } from "./finger.ts";
import { begin, byCode, comeBack, cutOff, env, table, thousands } from "./table.ts";

before(() => begin(8647));
after(() => env.stop());

// ───────────────────────────── Fingerprints ─────────────────────────────

test("all four people sign with a fingerprint, with and without internet", async () => {
  const people = Object.fromEntries(ROLES.map((r) => [r, finger(env.net)])) as Record<Place, ReturnType<typeof finger>>;
  const t = await table(people);
  const once = async (who: Place, what: () => Promise<unknown>) => {
    const before = people[who].touches;
    await what();
    assert.equal(people[who].touches - before, 1, `the ${who} is asked once`);
  };
  for (const r of ["seller", "warehouse", "courier"] as const) {
    assert.equal(todo(t.cast[r]).kind, "bond", "one touch for one thing, so the bond comes first");
    await once(r, () => t.cast[r].bond());
  }
  await t.sync();
  assert.equal(todo(t.seller).kind, "sell");
  await once("seller", () => t.seller.sell({ product: "Phone", serial: "1", grams: 412, seal: t.seal, minutes: 5 }));
  await t.sync();
  await once("warehouse", () => t.warehouse.takeJob());
  await once("courier", () => t.courier.takeJob());
  await t.sync();
  await once("buyer", () => t.buyer.pay());
  await t.sync();
  assert.equal(t.host.room.onchain?.state, "Open");
  await once("warehouse", () => t.hand("seller", "warehouse", t.seal));

  cutOff(t);
  await byCode(t, "warehouse", "courier", t.seal);
  const codes = await byCode(t, "courier", "buyer", t.seal, CONTENTS.match);
  assert.deepEqual(codes.map((c) => c.length), [1, 2], "a fingerprint needs more room than a key");
  for (const text of codes.flat()) {
    const squares = encodeQR(text, "raw", { ecc: "low", border: 1 }).length - 2;
    assert.ok(squares <= 69, `${squares} squares are too many for a cheap camera`);
  }
  await comeBack(t);
  assert.equal(t.host.room.onchain?.state, "Delivered");
  await t.buyer.askReturn();
  await t.sync();
  await t.hand("buyer", "courier", t.backSeal, CONTENTS.match);
  assert.equal(await env.chain.balance(t.buyer.me.address), rupees(20_500), "a fingerprint's wallet gets its money back");
  await t.hand("courier", "seller", t.backSeal, CONTENTS.match);
  const free = await t.courier.free();
  await once("courier", () => t.courier.takeOut(free));
  assert.equal(await env.chain.balance(t.courier.me.address), rupees(50_000));
});

test("a thief with the phone but not the finger cannot sign", async () => {
  const buyer = finger(env.net);
  const t = await table({ buyer });
  await t.start();
  await t.hand("seller", "warehouse", t.seal);
  await t.hand("warehouse", "courier", t.seal);
  const thief = finger(env.net);
  const stolen = new Player(t.buyer.room, "buyer", { ...thief, address: buyer.address } as Signer);
  await stolen.receive(await stolen.look(t.seal), 412, CONTENTS.match);
  await t.sync();
  assert.equal(t.courier.room.offer, undefined, "no other phone takes that signature");
});

// ───────────────────────────── Cash at the door ─────────────────────────────

test("cash at the door pays the seller at once, and a return can be refunded either way", async () => {
  for (const notes of [true, false]) {
    const t = await table({}, { cash: true });
    await t.start();
    const start = t.host.room.before!;
    assert.equal(await env.chain.balance(t.buyer.me.address), rupees(500), "the buyer has only the panel's fee");
    await t.hand("seller", "warehouse", t.seal);
    await t.hand("warehouse", "courier", t.seal);
    assert.ok(t.buyer.owesCash);
    await t.hand("courier", "buyer", t.seal, CONTENTS.match);
    assert.equal(t.host.room.onchain?.state, "Delivered");
    assert.equal(await env.chain.balance(t.seller.me.address), rupees(19_600), "the seller does not wait for the courier's office");
    let { money } = await t.purse();
    assert.deepEqual(thousands([money.courier - start.courier, money.contract - start.contract]), [-20_000, 20_000]);
    assert.deepEqual(t.host.room.notesHeld, { buyer: -rupees(20_000), courier: rupees(20_000) }, "the courier has the notes instead");

    await t.buyer.askReturn();
    await t.sync();
    await t.hand("buyer", "courier", t.backSeal, CONTENTS.match, 412, { notes });
    ({ money } = await t.purse());
    assert.deepEqual(thousands([money.courier - start.courier, money.buyer - start.buyer]), notes ? [0, 0] : [-20_000, 20_000]);
    assert.deepEqual(t.host.room.notesHeld.courier, notes ? 0n : rupees(20_000));
    await t.hand("courier", "warehouse", t.backSeal);
    await t.hand("warehouse", "seller", t.backSeal, CONTENTS.match);
    assert.equal(t.host.room.onchain?.state, "Closed");
  }
});

test("a cash buyer who finds a brick keeps the notes, and nobody else pays", async () => {
  const t = await table({}, { cash: true });
  await t.start();
  await t.hand("seller", "warehouse", t.seal);
  await t.hand("warehouse", "courier", t.seal);
  await t.hand("courier", "buyer", t.seal, CONTENTS.wrong);
  assert.equal(t.host.room.receipts.at(-1)!.h.cash, 0n);
  assert.equal(todo(t.seller).kind, "prove");
  await t.wait();
  assert.equal(t.host.room.onchain?.state, "Closed");
  assert.deepEqual((await t.purse()).money, t.host.room.before);
  const end = await readCase(env.chain, t.host.room.id!, t.host.room.openBlock);
  assert.equal(tell("en", end.verdict), "The seller was responsible");
  assert.deepEqual(end.money, ["No money had to move."]);
});

// ───────────────────────────── What a phone will not show ─────────────────────────────

test("a phone never asks its owner to sign what the contract would refuse", async () => {
  const t = await table({}, { cash: true });
  await t.start();
  await t.hand("seller", "warehouse", t.seal);
  await t.hand("warehouse", "courier", t.seal);
  const { net } = env;
  const { id, terms } = t.host.room;
  const at = t.courier.room.lastAt + 1;
  const right: Handover = {
    order: id!, from: t.courier.me.address, to: t.buyer.me.address, at, weight: 412, contents: CONTENTS.match, newSeal: NOBODY,
    cash: terms!.price, evidence: NO_HASH,
  };
  const offer = async (change: Partial<Handover>) => {
    const h = { ...right, ...change };
    await t.buyer.room.say("offer", { h, sealSig: await signTap(net, t.seal.key, h), toSig: await signHandover(net, t.buyer.me, h) });
    await t.sync();
    const seen = t.courier.room.offer?.h;
    return !!seen && seen.at === h.at && seen.weight === h.weight && seen.cash === h.cash && seen.contents === h.contents;
  };
  for (const [what, change] of Object.entries({
    "no cash": { cash: 0n }, "less cash": { cash: 1n }, "too light": { weight: 300 }, "an unknown answer": { contents: 3 },
    "a wrong item and cash": { contents: CONTENTS.wrong }, "far in the future": { at: at + 5_000 }, "older than the last one": { at: 1 },
    "another giver": { from: t.warehouse.me.address }, "a new seal": { newSeal: t.backSeal.key.address },
  } satisfies Record<string, Partial<Handover>>)) assert.equal(await offer(change), false, what);
  assert.equal(await offer({}), true, "and the right one is shown");
});
