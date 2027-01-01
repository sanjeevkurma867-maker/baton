// One person at the table: what they can do, and what they should do now. The screens only draw this.
import type { Address, Hex, LocalAccount } from "viem";
import type { Signer } from "../../../shared/passkey.ts";
import {
  bondNonce, calls, claimNonce, CONTENTS, itemHash, NO_HASH, NOBODY, pack, randomHash, signCancel, signEscalate,
  signHandover, signOrder, signPayment, signTap, signTerms, signWithdraw, text, walletFirst, type Handover,
  type Receipt, type Terms,
} from "../../../shared/protocol.ts";
import { NoRelay } from "../api.ts";
import { stake } from "../backing.ts";
import { BOND, PANEL_FEE, PRICE, type Place } from "../story/world.ts";
import { oops, type Line, type Sentence } from "../words.ts";
import { CARRIERS, NEEDED, same, soon, swallow, type Item, type Room, type Seat } from "./room.ts";

/** The seal's own key, and its mark if it is made of seeds. */
export type Seal = { key: LocalAccount; mark?: Hex };
/** What a phone found when it looked at the seal. */
export type Look = { at: number; tap: Hex; seal: Address; whole: boolean };
/** A carrier with other people's money behind them: the person who signs, and the rent they pay. */
export type Lent = { self: Signer; rent: number };
export type Parcel = { product: string; serial: string; grams: number; seal: Seal; minutes: number; cash?: boolean };

export class Player {
  readonly room: Room;
  readonly role: Place;
  readonly me: Signer;
  /** A finger or a wallet has to say yes each time, so ask for one signature at a time. */
  readonly asks: boolean;
  readonly lent?: Lent;

  constructor(room: Room, role: Place, me: Signer, asks = false, lent?: Lent) {
    this.room = room;
    this.role = role;
    this.me = me;
    this.asks = asks;
    this.lent = lent;
  }

  get mine() { return same(this.room.people[this.role], this.me.address); }
  private seat = (was?: number): Seat => ({ role: this.role, address: this.me.address, rent: this.lent?.rent, was });
  join = () => this.room.post("join", this.seat());
  /** A carrier changes over between their own money and other people's. `was` is the rent of the pool they leave. */
  async change(was?: number) {
    await this.room.say("join", this.seat(was));
    if (!this.mine) throw oops("The seller has made the offer already, so this cannot change now.");
  }

  /** Play money goes into the bond with one signature. */
  async bond() {
    const { room, me } = this;
    const { net } = room;
    const salt = randomHash();
    const pay = await signPayment(net, me, BOND, bondNonce(salt));
    await room.send(`The ${this.role} posts a bond`, ...walletFirst(net, me), calls.mint(net, me.address, BOND), calls.addBond(net, me.address, BOND, salt, pay));
  }
  private async bonded() {
    if (this.room.short(this.role) === null) await this.room.refresh();
    if (!this.room.short(this.role)) return;
    if (this.lent) throw oops("There is not enough money behind you yet.");
    await this.bond();
  }

  /** The carrier's own part goes in first, and then others can add theirs. */
  async stake(amount: bigint) {
    const { self, rent } = this.lent!;
    await this.room.send(`The ${this.role} puts in a part of their own`, ...(await stake(this.room.net, self, rent, amount)));
  }

  /** Lets the others check a seal made of seeds. */
  private async share({ key, mark }: Seal) {
    if (mark) await this.room.say("seal", { address: key.address, mark });
  }

  /** The seller closes the box, offers the terms and signs them. */
  async sell({ product, serial, grams, seal, minutes, cash = false }: Parcel) {
    const { room, me } = this;
    const { people, panel, chain, net } = room;
    if (!room.ready || !panel) throw oops("Everyone has to join first.");
    await this.bonded();
    const item: Item = { product, serial, salt: randomHash() };
    const now = await chain.now();
    const slow = net.chainId === 11155111;
    const terms: Terms = {
      seller: me.address, buyer: people.buyer!, seal: seal.key.address, price: PRICE, cash, feeBps: 200, weight: grams,
      tolerance: 5, deliverBy: now + minutes * 60, returnWindow: 600, returnTransit: minutes * 60,
      response: slow ? 90 : 40, panelTime: 900, panelFee: PANEL_FEE, item: itemHash(product, serial, item.salt),
      route: [people.warehouse!, people.courier!], panel, salt: randomHash(),
    };
    const sig = await signTerms(net, me, terms);
    await this.share(seal);
    await room.post("terms", { terms, item: room.lock.shut("item", pack(item)), sig });
  }

  /** A carrier agrees to have the price locked in its bond. */
  async takeJob() {
    const { room, me } = this;
    if (!room.terms) throw oops("There is no job yet.");
    await this.bonded();
    await room.post("agree", { role: this.role, sig: await signTerms(room.net, me, room.terms) });
  }

  /** The buyer pays now, or orders and pays at the door. Either way they need the panel's fee, in play money. */
  async pay() {
    const { room, me } = this;
    const { net, terms, id, agreed } = room;
    if (!terms || !id || !room.booked) throw oops("The carriers have not agreed yet.");
    const yes = await signOrder(net, me, terms);
    const block = await room.send(
      terms.cash ? "The buyer orders and will pay in cash" : "The buyer pays into the contract", ...walletFirst(net, me),
      calls.mint(net, me.address, terms.cash ? PANEL_FEE : PRICE + PANEL_FEE),
      calls.open(net, terms, agreed.seller!, CARRIERS.map((r) => agreed[r]!), yes),
    );
    await room.say("opened", { block });
  }

  /** The seal signs this moment. That has to happen before anyone opens the box. */
  async look(seal: Seal | null): Promise<Look> {
    const { room, me } = this;
    if (!room.id) throw oops("There is no order yet.");
    // Without internet this phone's own idea of the time has to do.
    const now = room.alone ? room.now() : await soon(room.chain.now()).catch(() => room.now());
    const at = Math.max(now, room.lastAt + 1);
    if (!seal) return { at, tap: "0x", seal: NOBODY, whole: false };
    const from = room.people[room.holder]!;
    const { address } = seal.key;
    const tap = await signTap(room.net, seal.key, { order: room.id, from, to: me.address, at });
    if (this.collecting) await this.share(seal);
    return { at, tap, seal: address, whole: this.collecting ? !same(address, room.terms?.seal) : same(address, room.seal) };
  }

  /** True while this carrier is taking a return from the buyer and closing the box again. */
  get collecting() {
    return this.room.order?.state === "Delivered" && this.room.wantsReturn && this.role === "courier";
  }
  /** True when the buyer has to hand over banknotes before anyone signs. */
  get owesCash() { return this.role === "buyer" && !!this.room.terms?.cash && !this.room.goingBack; }

  weightFits(grams: number) {
    const { terms, packed } = this.room;
    if (!terms) return false;
    return this.collecting ? grams > 0 : Math.abs(grams - packed) <= terms.tolerance;
  }

  /** The receiver signs first. The giver's phone then shows what was found. `notes`: a carrier refunds a return in cash. */
  async receive(look: Look, grams: number, contents: number, { jpeg, notes = false }: { jpeg?: string; notes?: boolean } = {}) {
    const { room, me } = this;
    if (this.collecting) await this.afford(notes);
    const paid = this.collecting ? notes : this.owesCash && contents !== CONTENTS.wrong;
    const h: Handover = {
      order: room.id!, from: room.people[room.holder]!, to: me.address, at: look.at, weight: grams, contents,
      newSeal: this.collecting ? look.seal : NOBODY, cash: paid ? room.terms!.price : 0n,
      evidence: jpeg ? await room.addPhoto(jpeg) : NO_HASH,
    };
    await room.say("offer", { h, sealSig: look.tap, toSig: await signHandover(room.net, me, h) });
  }

  /** A courier has to cover a return like any other parcel. A refund in cash comes back into the bond first. */
  private async afford(notes: boolean) {
    const free = await swallow(soon(this.free()));
    if (free !== null && free < (notes ? PANEL_FEE : NEEDED)) throw oops("There is not enough money left in your bond to take this back.");
  }

  refuse = (why: Sentence) => this.room.say("refused", { role: this.role, why });

  /** The giver signs what the receiver found. If money depends on it, the receipt goes to the contract. */
  async give() {
    const { room, me } = this;
    const { offer, net } = room;
    if (!offer) throw oops("There is nothing to sign.");
    const x: Receipt = { ...offer, fromSig: await signHandover(net, me, offer.h) };
    // All three signatures are on this phone now, so nothing that follows can undo the handover.
    room.gave.add(x.h.at);
    await room.say("receipt", x);
    // A return may have begun a moment ago, and this phone looks at the contract only now and then.
    if (room.due?.h.at !== x.h.at && !room.alone) await swallow(soon(room.refresh(false)));
    if (room.due?.h.at !== x.h.at) return;
    await room.record(x).catch((e) => { if (!(e instanceof NoRelay)) throw e; });
  }

  askReturn = () => this.room.say("return", {});
  /** Nobody is home, or the next person will not take it. The box can go back, or out again. */
  turn = (on: boolean) => this.room.say("back", { on });

  /** The seller gives the money back. The carriers' money is free again too. */
  async cancel() {
    const { room, me } = this;
    const sig = await signCancel(room.net, me, room.id!);
    await room.send(room.terms!.cash ? "The seller ends the order" : "The seller refunds the buyer", calls.cancel(room.net, room.terms!, sig));
  }

  /** Shares a photo with the reviewers. If the mailbox is gone, this phone still keeps it. */
  private async evidence(jpeg: string | undefined, instead: string): Promise<Hex> {
    const { room } = this;
    if (jpeg) await swallow(room.addPhoto(jpeg));
    const print = jpeg ? room.keepPhoto(jpeg) : text(instead);
    await room.say("claim", { evidence: print });
    return print;
  }

  /** The buyer opened the box alone. No receipt can settle that, so the panel has to. */
  async claim(jpeg?: string) {
    const { room, me } = this;
    const evidence = await this.evidence(jpeg, "opened alone, no photo");
    const fee = await signPayment(room.net, me, PANEL_FEE, claimNonce(room.id!, evidence));
    await room.send("The buyer asks the panel", calls.claimToPanel(room.net, room.terms!, evidence, fee));
  }

  /** The next person would not sign for a good box, or two people lied. Only the panel can look into that. */
  async escalate(jpeg?: string) {
    const { room, me } = this;
    const evidence = await this.evidence(jpeg, "no photo");
    const sig = await signEscalate(room.net, me, room.id!, evidence);
    await room.send(`The ${this.role} asks the panel`, calls.escalate(room.net, room.terms!, evidence, sig));
  }

  openCase = () => this.room.send("The parcel is late, so a case opens", calls.openCase(this.room.net, this.room.terms!));

  /** Shows the receipts on this phone. The watchtower usually gets there first. */
  async show() {
    const { answer } = this.room;
    if (!answer) throw oops("There is no receipt to show.");
    await this.room.send(answer.shown === 1 ? "A receipt is shown" : `${answer.shown} receipts are shown`, answer.call);
  }

  /** What is free in this person's bond right now. */
  async free(): Promise<bigint> {
    const { bond, locked } = await this.room.chain.account(this.me.address);
    return bond - locked;
  }
  async takeOut(amount: bigint) {
    const { room, me } = this;
    const sig = await signWithdraw(room.net, me, amount, await room.chain.asked(me.address));
    await room.send(`The ${this.role} takes money out of the bond`, calls.withdrawBond(room.net, me.address, amount, sig));
  }
}

export type Todo =
  | { kind: "wait"; title: Line; body: Line }
  | { kind: "bond" | "pool" | "sell" | "take" | "pay" | "carry" | "undo" | "give" | "keep" | "collect" | "prove" | "receive" | "done" };

/** What this person should do now. */
export function todo({ room, role, asks, lent }: Player): Todo {
  const { order, terms, offer, holder, next, asker, due } = room;
  const wait = (title: Line, body: Line): Todo => ({ kind: "wait", title, body });
  const begun = order && order.state !== "None";
  if (!begun && lent && room.short(role)) return { kind: "pool" };
  if (!begun && asks && room.short(role)) return { kind: "bond" };
  if (!room.ready) return wait(["You are the {role}", { role }], "Waiting for everyone else to join.");
  if (!terms) return role === "seller" ? { kind: "sell" } : wait(["You are the {role}", { role }], "The seller is packing the box.");
  if (!begun) {
    if (role === "buyer") return room.booked ? { kind: "pay" } : wait("Your order is almost ready", "Both carriers have to agree first.");
    if (role === "seller") return wait("Your offer is out", terms.cash ? "The carriers have to agree, and then the buyer orders it." : "The carriers have to agree, and then the buyer pays.");
    return room.agreed[role] ? wait("You took the job", "₹20,000 is locked in your bond when the buyer orders.") : { kind: "take" };
  }
  if (order.state === "Closed") return { kind: "done" };
  if (order.stage === "Panel") {
    return wait("The panel is deciding", asker === "buyer"
      ? "The buyer opened the box alone, so three reviewers have to judge it."
      : ["The {who} asked for it, because no receipt can settle this. Two of the three reviewers have to agree.", { who: asker! }]);
  }
  if (offer && holder === role) return { kind: "give" };
  if (offer && room.roleOf(offer.h.to) === role) return wait("You have signed", ["Now the {holder} has to sign too.", { holder }]);
  if (order.stage === "Baton" && room.roleOf(order.holder) === role) return { kind: "prove" };
  if (room.closer === role) return wait("The item was wrong", "You closed this box, so the contract is about to ask you.");
  if (room.closer) {
    const signer = room.roleOf(room.receipts.at(-1)!.h.from);
    return wait("The item was wrong", role === signer ? "You signed for what you saw. You pay only if the panel finds that it is not true."
      : role !== (room.goingBack ? "seller" : "buyer") ? "You are not responsible for it."
      : room.goingBack ? "You get ₹20,000 from the courier's bond, unless the panel decides otherwise."
        : terms.cash ? "You paid nothing, so you owe nothing. Give the box back to the courier."
          : "You get your money back, unless the panel decides otherwise.");
  }
  if (order.state === "Delivered") {
    if (role === "buyer" && room.now() > order.until) {
      return wait("It is yours", "The time to return it is over, so the contract pays the seller.");
    }
    if (role === "buyer") return room.wantsReturn ? wait("Give the box to the courier", "The courier checks the item, closes the box with a new seal and signs. Then you are refunded.") : { kind: "keep" };
    if (role === "courier" && room.wantsReturn) return { kind: "collect" };
    if (role === "seller") {
      return order.owed ? wait("You have been paid ₹19,600", "A funder paid you now and takes ₹20,000 when the time to return it is over.")
        : wait("The buyer has it", due ? "You are paid as soon as the contract knows." : "You are paid when the time to return it is over.");
    }
    if (due) return wait("Your part is done", "Your bond is free again as soon as the contract knows.");
    return wait("Your part is done", terms.cash && role === "courier" ? "You have the notes, and the contract took the same amount from your bond." : "The money in your bond is free again.");
  }
  // A return only counts once the contract knows about it. Then the refund is there, and the way back is covered.
  const back = order.state === "Returning" && holder === "courier" ? room.collected : null;
  if (back && due?.h.at === back.at && !room.alone) {
    if (role === "buyer") return wait("Keep the box for now", "The contract does not know about the return yet. Let go of the box when this phone says so.");
    if (role === "courier") return wait("Do not take the box yet", "The contract does not know about the return yet. Take it when this phone says so.");
  }
  if (back && !due && role === "buyer") {
    return wait("You have been refunded", back.cash ? "You have ₹20,000 in cash. Give the box to the courier." : "The contract paid you ₹20,000. Give the box to the courier.");
  }
  if (holder === role && !room.goingBack) return { kind: room.turned && role === "seller" ? "undo" : "carry" };
  if (room.turned && role === "buyer") {
    return wait("Your order is going back", terms.cash ? "You paid nothing, so you owe nothing."
      : "The seller refunds you when the box is back. If that does not happen in time, the contract does it.");
  }
  if (holder === role) return wait("You have the box", ["Hand it to the {next}. You are responsible until the {next} signs.", { next: next ?? "seller" }]);
  if (next === role) return { kind: "receive" };
  return wait(["The {holder} has the box", { holder }], next ? ["It goes to the {next} next.", { next }] : "It is back where it came from.");
}

/** The time to deliver, or to bring a return back, has run out and nobody has asked about it yet. */
export function isLate({ order, terms, now }: Room): boolean {
  if (!order || !terms || order.stage !== "None") return false;
  return (order.state === "Open" && now() > terms.deliverBy) || (order.state === "Returning" && now() > order.until);
}

export const settle = (room: Room) => room.send("The contract settles the case", calls.expire(room.net, room.terms!));
export const payOut = (room: Room) => room.send("The contract pays out", calls.finalize(room.net, room.terms!));

