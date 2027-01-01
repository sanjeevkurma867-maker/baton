// One evening at the loading dock, on the real contract: a warehouse, a courier, a scanner for each of them, and six
// parcels. Nobody signs by hand here. The camera gives the key of each seal, and the two scanners add their signatures.
import type { Hex, LocalAccount } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import type { Chain } from "../../../shared/chain.ts";
import {
  bondNonce, calls, CONTENTS, itemHash, NOBODY, orderId, randomHash, rupees, signDevice, signHandover, signOrder, signPayment,
  signRevoke, signTap, signTerms, text, type Call, type Handover, type Net, type Receipt, type Terms,
} from "../../../shared/protocol.ts";
import { BOND, DEMO_PACE, PANEL_FEE, SLOW_PACE, type Relay, type Tx } from "../story/world.ts";
import type { Size } from "./belt.ts";

/** What is in the six boxes. Only this page knows it. The contract sees the price and a fingerprint of the rest. */
export const GOODS: { name: string; price: bigint; grams: number; size: Size }[] = [
  { name: "Earbuds", price: rupees(1_799), grams: 180, size: "usual" },
  { name: "Cotton kurta", price: rupees(1_299), grams: 340, size: "flat" },
  { name: "Smart watch", price: rupees(4_999), grams: 210, size: "usual" },
  { name: "Coffee mug", price: rupees(449), grams: 420, size: "tall" },
  { name: "Phone", price: rupees(14_999), grams: 390, size: "flat" },
  { name: "Hair dryer", price: rupees(1_199), grams: 610, size: "usual" },
];
/** Somebody in the warehouse has opened the box with the watch. The phone leaves with the courier and never arrives. */
export const OPENED = 2, LOST = 4;

const person = () => privateKeyToAccount(generatePrivateKey());
export type Company = "warehouse" | "courier";
/** A parcel on the belt, with the receipt from the morning, when the seller brought it in. */
export type Parcel = { terms: Terms; id: Hex; seal: LocalAccount; receipts: Receipt[] };

export class Shift {
  readonly net: Net;
  readonly chain: Chain;
  private readonly relay: Relay;
  readonly pace: { deliverIn: number; response: number };
  readonly seller = person();
  readonly companies: Record<Company, LocalAccount> = { warehouse: person(), courier: person() };
  /** A scanner has a key of its own, and its company has told the contract that this key signs for it. */
  readonly scanners: Record<Company, LocalAccount> = { warehouse: person(), courier: person() };
  readonly parcels: Parcel[] = [];
  readonly txs: Tx[] = [];
  block = 0;
  stoppedAt = 0;
  status: (text: string) => void = () => {};

  constructor(net: Net, chain: Chain, relay: Relay, pace = net.chainId === 11155111 ? SLOW_PACE : DEMO_PACE) {
    [this.net, this.chain, this.relay, this.pace] = [net, chain, relay, pace];
  }

  private async send(label: string, list: Call[]): Promise<Tx> {
    this.status("Sending the transaction");
    const hash = await this.relay(list);
    this.status("Waiting for the block");
    const tx: Tx = { label, ...(await this.chain.receipt(hash)) };
    this.txs.push(tx);
    return tx;
  }

  /** Both companies lock a bond and name their scanners, and six people order something. All of it fits into one transaction.
   *  `keys` are the keys of the six seals, and only whoever sees a whole seal has one. */
  async begin(keys: Hex[]): Promise<Tx> {
    const { net, seller, companies: { warehouse, courier }, scanners, pace } = this;
    this.status("Everybody signs");
    const now = await this.chain.now(), list: Call[] = [];
    for (const [who, scanner] of [[warehouse, scanners.warehouse], [courier, scanners.courier]] as const) {
      const salt = randomHash(), pair = [net, scanner, who.address, scanner.address] as const;
      list.push(
        calls.mint(net, who.address, BOND),
        calls.addBond(net, who.address, BOND, salt, await signPayment(net, who, BOND, bondNonce(salt))),
        calls.addDevice(net, who.address, scanner.address, await signDevice(net, who, who.address, scanner.address), await signDevice(...pair)),
      );
    }
    const panel = [person(), person(), person()].map((p) => p.address) as [Hex, Hex, Hex];
    for (const [n, { name, price, grams }] of GOODS.entries()) {
      const buyer = person(), seal = privateKeyToAccount(keys[n]);
      const terms: Terms = {
        seller: seller.address, buyer: buyer.address, seal: seal.address, price, cash: true, feeBps: 200, weight: grams, tolerance: 5,
        deliverBy: now + pace.deliverIn, returnWindow: DEMO_PACE.returnWindow, returnTransit: DEMO_PACE.returnTransit, response: pace.response,
        panelTime: 1800, panelFee: PANEL_FEE, item: itemHash(name, `Serial ${n + 1}`, randomHash()), route: [warehouse.address, courier.address], panel, salt: randomHash(),
      };
      const [sellerSig, ...carrierSigs] = await Promise.all([seller, warehouse, courier].map((k) => signTerms(net, k, terms)));
      list.push(calls.open(net, terms, sellerSig, carrierSigs, await signOrder(net, buyer, terms)));
      this.parcels.push({ terms, id: orderId(net, terms), seal, receipts: [] });
    }
    // The seller brought them in the morning, and the scanner at that door signed for the warehouse.
    await Promise.all(this.parcels.map(async (p) => {
      p.receipts.push(await this.receipt(p, p.seal, seller, warehouse.address, scanners.warehouse, now, "brought in by the seller"));
    }));
    const tx = await this.send("Six orders, two bonds and two scanners", list);
    this.block = tx.block;
    return tx;
  }

  private async receipt({ id, terms }: Parcel, seal: LocalAccount, from: LocalAccount, to: Hex, scanner: LocalAccount, at: number, note: string, giver = from): Promise<Receipt> {
    const h: Handover = {
      order: id, from: from.address, to, at, weight: terms.weight, contents: CONTENTS.notOpened, newSeal: NOBODY, cash: 0n, evidence: text(note),
    };
    const [sealSig, fromSig, toSig] = await Promise.all([signTap(this.net, seal, h), signHandover(this.net, giver, h), signHandover(this.net, scanner, h)]);
    return { h, sealSig, fromSig, toSig };
  }

  /** The box passes from the warehouse to the courier. `key` is what the camera has read, and nothing goes to the blockchain. */
  async take(n: number, key: Hex): Promise<Receipt> {
    const p = this.parcels[n], { warehouse, courier } = this.companies;
    const now = await this.chain.now(), at = Math.max(now, p.receipts[0].h.at + 1);
    if (at > now) await this.chain.until(at); // no receipt may be ahead of the chain
    const receipt = await this.receipt(p, privateKeyToAccount(key), warehouse, courier.address, this.scanners.courier, at, "over the belt", this.scanners.warehouse);
    p.receipts.push(receipt);
    return receipt;
  }

  /** The courier cannot find its scanner. One signature stops it for good. */
  async stop(): Promise<Tx> {
    const { net, scanners: { courier }, companies } = this;
    const tx = await this.send("The courier stops its scanner", [calls.revokeDevice(net, courier.address, await signRevoke(net, companies.courier, courier.address))]);
    this.stoppedAt = await this.chain.now();
    return tx;
  }

  /** Two parcels never arrive. Their receipts show who had each of them last, and a clock starts for that company. */
  async ask(...missing: number[]): Promise<Tx> {
    const { net, chain } = this, due = this.parcels[0].terms.deliverBy;
    await chain.until(due + 1, (left) => this.status(left > 0 ? `Time to deliver: ${left} s` : "One moment"));
    return this.send("Two parcels are missing", missing.flatMap((n) => {
      const { terms, receipts } = this.parcels[n];
      return [calls.openCase(net, terms), calls.pass(net, terms, receipts)];
    }));
  }

  /** Who the contract asks about a parcel now, and until when. */
  async holder(n: number): Promise<{ who: Company | "seller" | null; respondBy: number }> {
    const o = await this.chain.order(this.parcels[n].terms), { warehouse, courier } = this.companies;
    return { who: o.holder === warehouse.address ? "warehouse" : o.holder === courier.address ? "courier" : o.holder === this.seller.address ? "seller" : null, respondBy: o.respondBy };
  }

  /** The warehouse still answers for the opened box. So somebody there takes the courier's old scanner and signs with it.
   *  This asks the live contract, and returns its reason to refuse. */
  async cheat(n: number): Promise<string | null> {
    const p = this.parcels[n], { warehouse, courier } = this.companies, at = this.stoppedAt + 1;
    await this.chain.until(at);
    const fake = await this.receipt(p, p.seal, warehouse, courier.address, this.scanners.courier, at, "trust me", this.scanners.warehouse);
    return this.chain.refusal(calls.pass(this.net, p.terms, [fake]));
  }

  /** Nobody has shown a newer signature, so the bonds pay the seller. */
  async settle(...missing: number[]): Promise<Tx> {
    const { respondBy } = await this.holder(missing[missing.length - 1]);
    await this.chain.until(respondBy + 1, (left) => this.status(left > 0 ? `Time to answer: ${left} s` : "One moment"));
    return this.send("The bonds pay the seller", missing.map((n) => calls.expire(this.net, this.parcels[n].terms)));
  }

  /** What each of them has now. Everybody began with their bond, and the seller with nothing. */
  async money(): Promise<{ seller: bigint } & Record<Company, bigint>> {
    const { chain, seller, companies: { warehouse, courier } } = this;
    const [s, w, c] = await Promise.all([chain.balance(seller.address), chain.account(warehouse.address), chain.account(courier.address)]);
    return { seller: s, warehouse: w.bond, courier: c.bond };
  }
}
