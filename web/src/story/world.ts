// The cast, their keys and what they can do. Each run makes new people with new keys, then plays
// the story on the real contract. Nothing here is mocked except the physical box itself.
import type { Address, Hex, LocalAccount } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import type { BatonEvent, Chain } from "../../../shared/chain.ts";
import { forPool, type Signer } from "../../../shared/passkey.ts";
import {
  advanceAmount, advanceNonce, bondNonce, calls, claimNonce, CONTENTS, itemHash, NOBODY, orderId, randomHash,
  rupees, signEscalate, signHandover, signOrder, signPayment, signTap, signTerms, signVote, signWithdraw, text,
  type Call, type Handover, type Net, type Receipt, type Terms,
} from "../../../shared/protocol.ts";
import type { Trick } from "../../../shared/seal/draw.ts";
import { back, OWN_PART, RENT, stake, unstake } from "../backing.ts";

export type Place = "seller" | "warehouse" | "courier" | "buyer";
export type Tx = { hash: Hex; label: string; gas: bigint; block: number; events: BatonEvent[] };
export type Relay = (list: Call[]) => Promise<Hex>;
export type Money = Record<"buyer" | "contract" | "seller" | "warehouse" | "courier" | "funder", bigint> & { backers?: bigint };
/** How much of each carrier's bond is covering this parcel. */
export type Cover = Record<"warehouse" | "courier", bigint>;
export type Slip = { from: Place; to: Place; at: number; opened: boolean; receipt: Receipt };
export type Escape = { label: string; why: string; call: Call; from?: Address };

export const PRICE = rupees(20_000);
export const BOND = rupees(50_000);
export const PANEL_FEE = rupees(500);
export const PHONE_GRAMS = 412;
/** What each of the two people who stand behind a newcomer puts in. */
export const HELP = rupees(10_000);

/** What is different in some stories: the buyer pays in banknotes, or the courier has hardly any money. */
export type How = { cash?: boolean; backed?: boolean };
/**
 * The phones' cameras. The page draws a seal and shows what a phone sees, and the key comes from those
 * pictures. Without a page there is nothing to look at, so a seal is just a key, and only a whole one gives it back.
 */
export type Eyes = {
  learn(who: Place): Promise<Hex>;
  read(who: Place, seal: Hex, what: Trick): Promise<Hex | null>;
};
const blind: Eyes = { learn: async () => generatePrivateKey(), read: async (_, seal, what) => (what === "whole" ? seal : null) };

const person = () => privateKeyToAccount(generatePrivateKey());

export type Pace = { deliverIn: number; returnWindow: number; returnTransit: number; response: number };
export const DEMO_PACE: Pace = { deliverIn: 25, returnWindow: 900, returnTransit: 12, response: 30 };
/** Ethereum Sepolia makes a block every 12 seconds, so everything needs more room there. */
export const SLOW_PACE: Pace = { deliverIn: 90, returnWindow: 1800, returnTransit: 36, response: 72 };

export class World {
  readonly net: Net;
  readonly chain: Chain;
  private readonly relay: Relay;
  readonly pace: Pace;

  readonly people: Record<Place, Signer> = {
    seller: person(), warehouse: person(), courier: person(), buyer: person(),
  };
  readonly funder = person();
  readonly panel = [person(), person(), person()] as const;
  readonly how: How;
  /** The courier in person. With people behind them, the courier on the route is the pool they share. */
  private readonly self = this.people.courier;
  readonly backers = [person(), person()] as const;
  /** The key in the seeds that close the box, and the one in the seal a carrier closes it with again. */
  private seal!: Hex;
  private newSeal!: Hex;
  eyes: Eyes = blind;

  terms!: Terms;
  id!: Hex;
  openBlock = 0;
  readonly txs: Tx[] = [];
  readonly slips: Slip[] = [];
  private lastAt = 0;
  /** Tells the screen what is happening right now. */
  status: (text: string) => void = () => {};

  constructor(net: Net, chain: Chain, relay: Relay, pace: Partial<Pace> = {}, how: How = {}) {
    this.net = net;
    this.chain = chain;
    this.relay = relay;
    this.pace = { ...DEMO_PACE, ...pace };
    this.how = how;
    if (how.backed) this.people.courier = forPool(net.pools, this.self, RENT);
  }

  /** What everyone has just before the order. */
  get before(): Money {
    const { cash, backed } = this.how;
    return {
      buyer: cash ? PANEL_FEE : PRICE + PANEL_FEE, contract: 0n, seller: BOND, warehouse: BOND,
      courier: backed ? OWN_PART : BOND, funder: PRICE, ...(backed ? { backers: 2n * HELP } : {}),
    };
  }

  place(a: Address): Place | null {
    const hit = (Object.keys(this.people) as Place[]).find((p) => this.people[p].address === a);
    return hit ?? null;
  }

  async send(label: string, ...list: Call[]): Promise<Tx> {
    this.status("Sending the transaction");
    const hash = await this.relay(list);
    this.status("Waiting for the block");
    const tx: Tx = { label, ...(await this.chain.receipt(hash)) };
    this.txs.push(tx);
    return tx;
  }

  /** Waits for a moment in chain time and counts down on the way. */
  wait(time: number, what: string): Promise<void> {
    return this.chain.until(time + 1, (left) => this.status(left > 0 ? `${what}: ${left} s` : "One moment"));
  }

  /** The courier puts in a small part of their own, and two people who trust them add the rest. */
  async vouch(): Promise<Tx> {
    const { net, people: { courier } } = this;
    const all = await Promise.all([
      stake(net, this.self, RENT, OWN_PART), ...this.backers.map((b) => back(net, b, courier.address, HELP)),
    ]);
    return this.send("Three people put money behind the courier", ...all.flat());
  }

  /** The carriers post bonds, the seller and the carriers sign the terms, and the buyer pays. */
  async open(): Promise<Tx> {
    const { net, people, panel, pace, how } = this;
    this.seal = await this.eyes.learn("seller");
    const now = await this.chain.now();
    this.terms = {
      seller: people.seller.address, buyer: people.buyer.address, seal: privateKeyToAccount(this.seal).address,
      price: PRICE, cash: !!how.cash, feeBps: 200, weight: PHONE_GRAMS, tolerance: 5,
      deliverBy: now + pace.deliverIn, returnWindow: pace.returnWindow, returnTransit: pace.returnTransit,
      response: pace.response, panelTime: 1800, panelFee: PANEL_FEE,
      item: itemHash("Phone, 128 GB, black", "IMEI 356938035643809", randomHash()),
      route: [people.warehouse.address, people.courier.address],
      panel: [panel[0].address, panel[1].address, panel[2].address], salt: randomHash(),
    };
    this.id = orderId(net, this.terms);

    const setup: Call[] = [];
    for (const who of [people.warehouse, ...(how.backed ? [] : [people.courier]), people.seller]) {
      const salt = randomHash();
      setup.push(calls.mint(net, who.address, BOND));
      setup.push(calls.addBond(net, who.address, BOND, salt, await signPayment(net, who, BOND, bondNonce(salt))));
    }
    setup.push(calls.mint(net, people.buyer.address, this.before.buyer));
    setup.push(calls.mint(net, this.funder.address, PRICE));
    const agree = [people.seller, people.warehouse, people.courier].map((k) => signTerms(net, k, this.terms));
    const [sellerSig, ...carrierSigs] = await Promise.all(agree);
    setup.push(
      calls.open(net, this.terms, sellerSig, carrierSigs, await signOrder(net, people.buyer, this.terms)),
    );
    const tx = await this.send(how.cash ? "The buyer agrees to pay at the door" : "The buyer pays into the contract", ...setup);
    this.openBlock = tx.block;
    return tx;
  }

  /** Signing times must rise, and none may be ahead of the chain. */
  private async stamp(): Promise<number> {
    const now = await this.chain.now();
    const at = Math.max(now, this.lastAt + 1);
    if (at > now) await this.chain.until(at);
    this.lastAt = at;
    return at;
  }

  async sign(h: Handover, seal: LocalAccount, from: LocalAccount, to: LocalAccount): Promise<Receipt> {
    const { net } = this;
    const [sealSig, fromSig, toSig] = await Promise.all([
      signTap(net, seal, h), signHandover(net, from, h), signHandover(net, to, h),
    ]);
    return { h, sealSig, fromSig, toSig };
  }

  /** The next person's phone looks at the seal on the box. It gives up the key only if the seal is whole. */
  private look(who: Place, seal: Hex, what: Trick): Promise<Hex | null> {
    this.status(`The ${who} scans the seal`);
    return this.eyes.read(who, seal, what);
  }

  /** Something is wrong with the seal, so nobody signs. */
  async refuse(who: Place, what: Exclude<Trick, "whole">): Promise<void> {
    if (await this.look(who, this.seal, what)) throw new Error("The phone took a bad seal for a good one.");
  }

  /** One parcel changes hands and three keys sign: the seal first, then the giver and the receiver. */
  async hand(
    from: Place, to: Place, how: { contents?: number; reseal?: boolean; returning?: boolean; cash?: bigint } = {},
  ): Promise<Receipt> {
    const { contents = CONTENTS.notOpened, reseal = false, returning = false, cash = 0n } = how;
    if (reseal) {
      this.status(`The ${to} closes the box again`);
      this.newSeal = await this.eyes.learn(to);
    }
    const key = reseal ? this.newSeal : await this.look(to, returning ? this.newSeal : this.seal, "whole");
    if (!key) throw new Error("The phone could not read the seal.");
    this.status("Signing");
    const seal = privateKeyToAccount(key);
    const h: Handover = {
      order: this.id, from: this.people[from].address, to: this.people[to].address, at: await this.stamp(),
      weight: PHONE_GRAMS, contents, newSeal: reseal ? seal.address : NOBODY, cash,
      evidence: text(`${from} to ${to}: photos and readings`),
    };
    const receipt = await this.sign(h, seal, this.people[from], this.people[to]);
    this.slips.push({ from, to, at: h.at, opened: contents !== CONTENTS.notOpened, receipt });
    return receipt;
  }

  confirmDelivery = (x: Receipt) =>
    this.send("The buyer's signature reaches the contract", calls.confirmDelivery(this.net, this.terms, x));

  /** The funder signed in advance, so the seller is paid in the transaction that records the delivery. */
  async deliverAndPay(x: Receipt): Promise<Tx> {
    const pay = await signPayment(this.net, this.funder, advanceAmount(this.terms), advanceNonce(this.id));
    return this.send(
      "Delivery is recorded and the seller is paid", calls.confirmDelivery(this.net, this.terms, x),
      calls.advance(this.net, this.terms, this.funder.address, pay),
    );
  }

  finalize = () => this.send("The contract pays out", calls.finalize(this.net, this.terms));
  collectReturn = (x: Receipt) =>
    this.send("The contract refunds the buyer", calls.collectReturn(this.net, this.terms, x));
  reportWrong = (x: Receipt) =>
    this.send("Two signatures say the item is wrong", calls.reportWrongContents(this.net, this.terms, x));
  openCase = (...xs: Receipt[]) =>
    this.send(
      xs.length ? "The case opens and receipts move the baton" : "The case opens",
      calls.openCase(this.net, this.terms), ...(xs.length ? [calls.pass(this.net, this.terms, xs)] : []),
    );
  pass = (...xs: Receipt[]) => this.send("Receipts move the baton", calls.pass(this.net, this.terms, xs));
  expire = () => this.send("The contract settles the case", calls.expire(this.net, this.terms));

  async claimToPanel(): Promise<Tx> {
    const evidence = text("unboxing video");
    const fee = await signPayment(this.net, this.people.buyer, PANEL_FEE, claimNonce(this.id, evidence));
    return this.send("The buyer asks the panel", calls.claimToPanel(this.net, this.terms, evidence, fee));
  }

  /** Whoever the contract asks can call the reviewers. The fee comes out of their bond. */
  async callPanel(who: Place): Promise<Tx> {
    const evidence = text("photos from the day it was packed");
    const sig = await signEscalate(this.net, this.people[who], this.id, evidence);
    return this.send(`The ${who} asks the panel`, calls.escalate(this.net, this.terms, evidence, sig));
  }

  async vote(responsible: Place, ...seats: number[]): Promise<Tx> {
    const o = await this.chain.order(this.terms);
    const name = this.people[responsible].address;
    const votes = await Promise.all(seats.map(async (seat) =>
      calls.vote(this.net, this.terms, seat, name, await signVote(this.net, this.panel[seat], {
        order: this.id, accused: o.holder, closesAt: o.respondBy, responsible: name,
      }))));
    return this.send("Two reviewers vote", ...votes);
  }

  async money(): Promise<Money> {
    const { chain, people, funder, how } = this;
    if (!this.terms) return this.before;
    const [order, buyer, seller, funded, sellerBond, warehouse, courier, pool] = await Promise.all([
      chain.order(this.terms), chain.balance(people.buyer.address), chain.balance(people.seller.address),
      chain.balance(funder.address), chain.account(people.seller.address), chain.account(people.warehouse.address),
      chain.account(people.courier.address), how.backed ? chain.pool(people.courier.address) : null,
    ]);
    // The courier pays the backers a tiny part of a rupee every second. That is not what this is about.
    const near = (n: bigint) => ((n + rupees(0.5)) / rupees(1)) * rupees(1);
    return {
      buyer, seller: seller + sellerBond.bond, warehouse: warehouse.bond, courier: pool ? near(pool.own) : courier.bond, funder: funded,
      contract: order.state === "Delivered" || (order.state === "Open" && !how.cash) ? PRICE : 0n,
      ...(pool ? { backers: near(pool.theirs) } : {}),
    };
  }

  /** Banknotes that changed hands. */
  get notes(): { buyer: bigint; courier: bigint } {
    const n = this.slips.reduce((sum, { receipt }) => sum + receipt.h.cash, 0n);
    return { buyer: -n, courier: n };
  }

  async cover(): Promise<Cover> {
    const [warehouse, courier] = await Promise.all([
      this.chain.account(this.people.warehouse.address), this.chain.account(this.people.courier.address),
    ]);
    return { warehouse: warehouse.locked, courier: courier.locked };
  }

  private async takeBond(who: Place): Promise<Call> {
    const me = this.people[who];
    if (who === "courier" && this.how.backed) {
      const [pool, { asked }] = await Promise.all([this.chain.pool(me.address), this.chain.part(me.address, this.self.address)]);
      return (await unstake(this.net, this.self, me.address, pool!.own, asked))[0];
    }
    const { bond } = await this.chain.account(me.address);
    return calls.withdrawBond(this.net, me.address, bond, await signWithdraw(this.net, me, bond, await this.chain.asked(me.address)));
  }

  /** Ways to wriggle out while holding the baton. The live contract refuses every one. */
  async escapes(holder: Place): Promise<Escape[]> {
    const { net, terms, people } = this;
    const me = people[holder];
    const o = await this.chain.order(terms);
    const returning = o.state === "Returning";
    const seal = privateKeyToAccount(returning ? this.newSeal : this.seal);
    // Whoever should have signed next, and the call that would take their signature.
    const to: Place = returning ? "seller" : holder === "seller" ? "warehouse" : "buyer";
    const next = people[to];
    const show = (x: Receipt) =>
      to === "seller" ? calls.confirmReturn(net, terms, x)
        : to === "buyer" ? calls.confirmDelivery(net, terms, x)
          : calls.pass(net, terms, [x]);
    const friend = person();
    // Newer than anything the contract has seen, so an attempt is judged on what is wrong with it.
    const at = Math.max(await this.chain.now(), o.lastAt + 1);
    await this.chain.until(at);
    const h: Handover = {
      order: this.id, from: me.address, to: next.address, at, weight: PHONE_GRAMS,
      contents: CONTENTS.notOpened, newSeal: NOBODY, cash: 0n, evidence: text("trust me"),
    };
    // Better a receipt that did pass the parcel on, from before this case. Otherwise the one that took it in.
    const passed = this.slips.findLast((s) => s.from === holder);
    const old = passed ?? this.slips.findLast((s) => s.to === holder)!;
    return [
      {
        label: "Forge the next signature",
        why: `Only the ${to}'s own key can sign for the ${to}.`,
        call: show(await this.sign(h, seal, me, me)),
      },
      {
        label: "Blame a friend with no money",
        why: "The baton can only go to a carrier who agreed to this order and has the full price locked.",
        call: calls.pass(net, terms, [await this.sign({ ...h, to: friend.address }, seal, me, friend)]),
      },
      {
        label: "Put on a new seal",
        why: "The order names one seal. Seeds never fall the same way twice, so a new one signs with another key.",
        call: show(await this.sign(h, friend, me, next)),
      },
      {
        label: "Show an old receipt again",
        why: passed
          ? "Each receipt must be newer than the last one, so nobody can use the same one twice."
          : `It says who gave the parcel to the ${holder}, not who took it away.`,
        call: calls.pass(net, terms, [old.receipt]),
      },
      // A seller has no money covering parcels. What a seller could run off with is the buyer's payment.
      holder === "seller"
        ? {
          label: "Take the buyer's money now",
          why: "It stays in the contract until this is settled.",
          call: calls.finalize(net, terms),
        }
        : {
          label: "Take the bond and run",
          why: holder === "courier" && this.how.backed
            ? "The courier's own part has to stay while other people's money covers the parcel. It is lost first."
            : "The full price is locked until this is settled. It was locked before the parcel left the shop.",
          call: await this.takeBond(holder),
        },
    ];
  }
}
