// Measures what each action really costs, from the receipts of real transactions on a local chain,
// and writes the table in the README.
//   npm run gas
// Everything runs twice and the second run counts, because a carrier's first order pays extra to create its records.
import { readFileSync, writeFileSync } from "node:fs";
import type { LocalAccount } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { poolOf } from "../shared/passkey.ts";
import {
  advanceAmount, advanceNonce, bondNonce, calls, CONTENTS, NOBODY, orderId, randomHash, rupees, signHandover,
  signOrder, signPayment, signTap, signTerms, text, walletFirst, type Call, type Handover, type Receipt, type Terms,
} from "../shared/protocol.ts";
import { finger } from "../test/finger.ts";
import { setup } from "../test/setup.ts";
import { back, leave, RENT, stake, takeOut } from "../web/src/backing.ts";

type People = { seller: LocalAccount; warehouse: LocalAccount; courier: LocalAccount; buyer: () => LocalAccount };

const env = await setup(8631);
const { net, chain, relay } = env;
const key = () => privateKeyToAccount(generatePrivateKey());
const PRICE = rupees(20_000);
const [funder, ...panel] = Array.from({ length: 4 }, key);
const table: Record<string, number> = {};

/** Sends one transaction, and writes down what it cost if it has a name. */
async function send(name: string | null, ...list: Call[]): Promise<number> {
  const { gas } = await chain.receipt(await relay(list));
  if (name) table[name] = Number(gas);
  return Number(gas);
}

/** Everyone who carries or sells puts up a bond first. */
async function crowd(make: () => LocalAccount, name: string | null): Promise<People> {
  const [seller, warehouse, courier] = Array.from({ length: 3 }, make);
  for (const who of [seller, warehouse, courier]) {
    const salt = randomHash();
    await send(null, ...walletFirst(net, who), calls.mint(net, who.address, rupees(500_000)));
    await send(name, calls.addBond(net, who.address, rupees(500_000), salt, await signPayment(net, who, rupees(500_000), bondNonce(salt))));
  }
  return { seller, warehouse, courier, buyer: make };
}

let last = 0;
async function order({ seller, warehouse, courier, buyer: someone }: People, name: string | null, cash = false) {
  const [buyer, seal, newSeal] = [someone(), key(), key()];
  const now = await chain.now();
  const t: Terms = {
    seller: seller.address, buyer: buyer.address, seal: seal.address, price: PRICE, cash, feeBps: 200, weight: 412,
    tolerance: 5, deliverBy: now + 100, returnWindow: 100, returnTransit: 100, response: 50, panelTime: 100,
    panelFee: rupees(500), item: randomHash(), route: [warehouse.address, courier.address],
    panel: [panel[0].address, panel[1].address, panel[2].address], salt: randomHash(),
  };
  const id = orderId(net, t);
  const sigs = await Promise.all([seller, warehouse, courier].map((k) => signTerms(net, k, t)));
  await send(null, ...walletFirst(net, buyer), calls.mint(net, buyer.address, PRICE));
  await send(name, calls.open(net, t, sigs[0], sigs.slice(1), await signOrder(net, buyer, t)));

  const hand = async (
    from: LocalAccount, to: LocalAccount, tap: LocalAccount, contents: number, { reseal = false, cash = 0n } = {},
  ): Promise<Receipt> => {
    const at = Math.max(await chain.now(), last + 1);
    await chain.until(at);
    last = at;
    const h: Handover = {
      order: id, from: from.address, to: to.address, at, weight: 412, contents,
      newSeal: reseal ? newSeal.address : NOBODY, cash, evidence: text("photos"),
    };
    return { h, sealSig: await signTap(net, tap, h), fromSig: await signHandover(net, from, h), toSig: await signHandover(net, to, h) };
  };
  return { t, id, seal, newSeal, buyer, hand, seller, warehouse, courier };
}

const OPEN = "Buyer pays into the contract", DELIVER = "Buyer's signature is recorded", PAYOUT = "Final payout after the return window";
const CASH = " (cash)", FINGERS = " (fingerprints)";

/** An honest order from the first signature to the last payout. */
async function honest(people: People, what = "", { cash = false, early = false } = {}) {
  const o = await order(people, OPEN + what, cash);
  await o.hand(o.seller, o.warehouse, o.seal, CONTENTS.notOpened);
  await o.hand(o.warehouse, o.courier, o.seal, CONTENTS.notOpened);
  await send(DELIVER + what, calls.confirmDelivery(net, o.t, await o.hand(o.courier, o.buyer, o.seal, CONTENTS.match, { cash: cash ? PRICE : 0n })));
  if (early) {
    const p = await signPayment(net, funder, advanceAmount(o.t), advanceNonce(o.id));
    await send("Seller is paid early", calls.advance(net, o.t, funder.address, p));
  }
  await chain.until((await chain.order(o.t)).until + 1);
  // A payout to somebody who is owed nothing yet costs the same, whoever they are.
  await send(PAYOUT + what, calls.finalize(net, o.t));
}

const people = await crowd(key, "Post a bond");
await send(null, calls.mint(net, funder.address, rupees(500_000)));
for (let run = 0; run < 2; ++run) {
  await honest(people, "", { early: true });
  await honest(people, CASH, { cash: true });

  // A return.
  const b = await order(people, null);
  await send(null, calls.confirmDelivery(net, b.t, await b.hand(b.courier, b.buyer, b.seal, CONTENTS.match)));
  await send("Return is collected and refunded", calls.collectReturn(net, b.t, await b.hand(b.buyer, b.courier, b.newSeal, CONTENTS.match, { reseal: true })));
  await send("Seller signs for the return", calls.confirmReturn(net, b.t, await b.hand(b.courier, b.seller, b.newSeal, CONTENTS.notOpened)));

  // A dispute: the parcel stops at the courier.
  const c = await order(people, null);
  const xs = [await c.hand(c.seller, c.warehouse, c.seal, 0), await c.hand(c.warehouse, c.courier, c.seal, 0)];
  await chain.until(c.t.deliverBy + 1);
  await send("A case is opened", calls.openCase(net, c.t));
  await send("Two receipts are shown", calls.pass(net, c.t, xs));
  await chain.until((await chain.order(c.t)).respondBy + 1);
  await send("The case is settled", calls.expire(net, c.t));
}

// The same honest order when all four people sign with a fingerprint: four of them at the start and two at the door.
const touching = await crowd(() => finger(net), null);
for (let run = 0; run < 2; ++run) await honest(touching, FINGERS);
const [someone, plain] = [finger(net), key()];
await send("A wallet for a fingerprint", ...walletFirst(net, someone));
// Without anything paid out early, which is what the two orders above have in common.
for (let run = 0; run < 2; ++run) await honest(people, " (keys)");

// Two people behind a new courier. The second one costs less, because the first one creates the records.
const pool = poolOf(net.pools, plain.address, RENT);
const paid = (list: Call[]) => list.filter((c) => c.to !== net.token); // the play money is not part of the price
await send(null, calls.mint(net, plain.address, rupees(2_500)));
await send("A carrier opens a pool", ...paid(await stake(net, plain, RENT, rupees(2_500))));
const backers = [key(), key()];
for (const who of backers) {
  await send(null, calls.mint(net, who.address, rupees(10_000)));
  await send("Somebody backs the carrier", ...paid(await back(net, who, pool, rupees(10_000))));
}
await send("They ask for it back", ...await leave(net, backers[1], pool, 0n));
await chain.until((await chain.now()) + 61);
await send("They take it out", ...takeOut(backers[1].address, pool));

const sum = (...names: string[]) => names.reduce((all, n) => all + table[n], 0);
const all = (what: string) => sum(OPEN + what, DELIVER + what, PAYOUT + what);
table["Each fingerprint in place of a key"] = Math.round((all(FINGERS) - all(" (keys)")) / 6);
for (const n of [OPEN, DELIVER, PAYOUT]) for (const what of [FINGERS, " (keys)"]) delete table[n + what];

console.table(table);
writeFileSync("docs/gas.json", `${JSON.stringify(table, null, 2)}\n`);

const show = (n: number) => n.toLocaleString("en-US");
const rows = [
  "| Step | Gas |", "|---|---:|",
  `| The buyer pays | ${show(sum(OPEN))} |`,
  `| The delivery is recorded | ${show(sum(DELIVER))} |`,
  `| The contract pays out | ${show(sum(PAYOUT))} |`,
  `| **An honest order, three transactions** | **${show(all(""))}** |`,
  `| The same order, paid in cash at the door | ${show(all(CASH))} |`,
  `| Paying the seller early | + ${show(sum("Seller is paid early"))} |`,
  `| A return: refunded at the door, then signed for by the seller | + ${show(sum("Return is collected and refunded", "Seller signs for the return"))} |`,
  `| A whole dispute: opened, two receipts shown, settled | + ${show(sum("A case is opened", "Two receipts are shown", "The case is settled"))} |`,
  `| Each signature made with a fingerprint | + ${show(sum("Each fingerprint in place of a key"))} |`,
  `| A wallet for a fingerprint, once for each person | ${show(sum("A wallet for a fingerprint"))} |`,
  `| Putting money behind a carrier | ${show(sum("Somebody backs the carrier"))} |`,
];
writeFileSync("README.md", readFileSync("README.md", "utf8")
  .replace(/(<!-- gas:start -->)[\s\S]*?(<!-- gas:end -->)/, (_, a, b) => `${a}\n${rows.join("\n")}\n${b}`));
console.log(`An honest order: ${show(all(""))} gas in 3 transactions. Every handover on the way costs nothing.`);
env.stop();
process.exit(0);
