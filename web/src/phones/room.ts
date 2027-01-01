// A handover between real devices. Every phone keeps its own key and its own copy of what was signed.
// Phones talk through a mailbox on the relay, and when there is no internet they show each other codes.
// Either way a phone checks every signature itself, so the relay is trusted with nothing. This file
// has no screens in it, which lets the tests play all the devices at once.
import { keccak256, type Address, type Hex, type LocalAccount } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { explain, type Account, type Chain } from "../../../shared/chain.ts";
import { poolOf } from "../../../shared/passkey.ts";
import {
  advanceAmount, advanceNonce, answerCase, calls, CONTENTS, itemHash, NO_HASH, NOBODY, orderId, pack, randomHash,
  signedHandover, signedPayment, signedTerms, tapped, unpack, validReceipt, type Call, type Handover, type Payment,
  type Receipt, type Terms,
} from "../../../shared/protocol.ts";
import type { Want } from "../../../shared/seal/session.ts";
import { NoRelay } from "../api.ts";
import { PANEL_FEE, PRICE, type Cover, type Money, type Place } from "../story/world.ts";
import type { Lock } from "./lock.ts";
import { codesOf, readNews, type Offer } from "./slip.ts";
import { oops } from "../words.ts";

export const ROLES: Place[] = ["seller", "warehouse", "courier", "buyer"];
export const CARRIERS = ["warehouse", "courier"] as const;
export const carries = (r: Place): r is "warehouse" | "courier" => r === "warehouse" || r === "courier";

export type Message = { n: number; kind: string; body: string };
type Note = Omit<Message, "n">;
export type Mail = {
  say(kind: string, body: string): Promise<unknown>;
  listen(after: number, signal: AbortSignal): Promise<Message[]>;
};
export type Item = { product: string; serial: string; salt: Hex };
/** Somebody takes a place at the table. `rent` says that the address is a pool, and what its carrier pays the
 *  backers. `was` is the rent of the pool that a carrier leaves behind. */
export type Seat = { role: Place; address: Address; rent?: number; was?: number };
export type Onchain = Awaited<ReturnType<Chain["order"]>>;
export type Moment = { label: string; hash?: Hex };

/** The watchtower has to read terms and receipts to show them for people, and their signatures protect them. */
const IN_CLEAR = new Set(["terms", "receipt", "watchtower"]);

/** Set by the contract when the person holding the baton called the panel. */
const ESCALATED = 8;
/** What a carrier or a seller needs free in their bond to take part: the price, and the fee to ask the panel. */
export const NEEDED = PRICE + PANEL_FEE;
/** How far a receipt may be ahead of this phone's idea of chain time, in seconds. */
const AHEAD = 90;

/** Stands in for a seal when nobody has seeds or tape. Anybody can copy a printed code. */
export const newSeed = (): Hex => randomHash().slice(0, 34) as Hex;
export const sealFrom = (seed: Hex): LocalAccount => privateKeyToAccount(keccak256(seed));

/** Photos travel as small JPEGs. The receipt holds only the hash, and both people sign that. */
const bytesOf = (jpeg: string) => Uint8Array.from(atob(jpeg), (c) => c.charCodeAt(0));
export const hashOf = (jpeg: string): Hex => keccak256(bytesOf(jpeg));

/** What a phone keeps, so it can go on after a restart and defend its owner if the relay forgets everything. */
export type Saved = { seen: number; notes: Note[]; unsent: Note[]; order?: Onchain; lead: number };

export const swallow = <T>(p: Promise<T>): Promise<T | null> => p.catch(() => null);
/** Gives up after a while. A phone in a basement can wait for an answer that never comes. */
export const soon = <T>(p: Promise<T>, ms = 3_000): Promise<T> => Promise.race([
  p, new Promise<never>((_, no) => setTimeout(() => no(new NoRelay()), ms)),
]);
export const same = (a?: string | null, b?: string | null) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

export class Room {
  readonly chain: Chain;
  private readonly mail: Mail;
  private readonly relay: (list: Call[]) => Promise<Hex>;
  readonly lock: Lock;

  people: Partial<Record<Place, Address>> = {};
  /** Carriers who work with other people's money behind them. */
  backed: Partial<Record<Place, boolean>> = {};
  funder?: Address;
  panel?: Terms["panel"];
  terms?: Terms;
  item?: Item;
  id?: Hex;
  agreed: Partial<Record<Place, Hex>> = {};
  /** The funder signs before delivery, so the seller can be paid in the same transaction. */
  early?: Payment;
  /** Every receipt this phone has checked, oldest first. */
  receipts: Receipt[] = [];
  offer?: Offer;
  /** Why the last person would not sign. */
  refusal?: { role: Place; why: string };
  /** What a phone needs to check the seals made of seeds. A printed code needs nothing. */
  seals: Want[] = [];
  photos: Record<Hex, string> = {};
  claimPhoto?: Hex;
  /** Nobody took the box, so it goes back to the seller the way it came. */
  turned = false;
  /** What everyone had just before the order began. */
  before?: Money;
  log: Moment[] = [];
  /** What the contract says. This phone may know more, see `order`. */
  onchain?: Onchain;
  bonds: Partial<Record<Place, Account>> = {};
  /** The mailbox is gone or full. The chain and this phone's receipts do not need it. */
  closed = false;
  /** The relay does not answer, and most of the time that means there is no internet. */
  alone = false;
  /** Why the contract would not take a receipt, if that happened. */
  trouble?: string;
  /** Off when somebody sends from their own wallet, because then every transaction needs their yes. */
  auto = true;
  openBlock = 0;

  private asked = false;
  private notes: Note[] = [];
  private unsent: Note[] = [];
  private seen = 0;
  private lead = 0;
  private clockRead = 0;
  private hot = 0;
  private wake = () => {};
  private version = 0;
  private turn: Promise<unknown> = Promise.resolve();
  private job?: Promise<void>;
  /** The receipt the contract refused, how often, and when to try it again. */
  private refused = { at: 0, times: 0, again: 0 };
  /** Seconds this phone gives the giver's phone to tell the contract. Phones differ, so they do not all try at once. */
  patience = 5 + Math.random() * 4;
  /** When this phone gave the box away. It is the one that should tell the contract, and it waits for nobody. */
  readonly gave = new Set<number>();
  private stopper = new AbortController();
  private readonly listeners = new Set<() => void>();

  constructor(chain: Chain, mail: Mail, relay: (list: Call[]) => Promise<Hex>, lock: Lock) {
    this.chain = chain;
    this.mail = mail;
    this.relay = relay;
    this.lock = lock;
  }

  get net() { return this.chain.net; }
  /** Chain time, estimated between reads. */
  now = () => Math.floor(Date.now() / 1000 + this.lead);
  subscribe = (f: () => void) => {
    this.listeners.add(f);
    return () => { this.listeners.delete(f); };
  };
  snapshot = () => this.version;
  private changed() {
    this.version++;
    for (const f of this.listeners) f();
  }

  // ───────────────────────────── Keeping up ─────────────────────────────

  start() {
    this.stopper = new AbortController();
    const { signal } = this.stopper;
    const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
    // Look often just after something happened, and otherwise go easy on public nodes.
    const calm = this.net.chainId === 31337 ? 1500 : 6000;
    const rest = () => new Promise<void>((r) => {
      const timer = setTimeout(r, Date.now() < this.hot ? 1500 : calm);
      this.wake = () => {
        clearTimeout(timer);
        r();
      };
    });
    void (async () => {
      for (let misses = 0; !signal.aborted && !this.closed; ) {
        try {
          await this.catchUp(await this.mail.listen(this.seen, signal));
          misses = 0;
          this.reach(true);
        } catch (e) {
          if (signal.aborted) return;
          if (/has closed/.test((e as Error).message)) return this.shut();
          if (++misses === 3) this.reach(false);
          await pause(1500);
        }
      }
    })();
    void (async () => {
      while (!signal.aborted) {
        await swallow(this.refresh(Date.now() - this.clockRead > 60_000));
        await rest();
      }
    })();
    void (async () => {
      for (; !signal.aborted; await pause(2000)) await swallow(this.tend());
    })();
  }
  stop() { this.stopper.abort(); }

  /** Whether the relay answers. The page also says so when the phone loses its connection. */
  reach(yes: boolean) {
    if (this.alone !== yes) return;
    this.alone = !yes;
    this.changed();
  }
  private shut() {
    this.closed = true;
    this.changed();
  }

  async catchUp(list: Message[]) {
    for (const m of list) {
      if (m.n <= this.seen) continue;
      this.seen = m.n;
      await this.hear(m);
    }
    if (!list.length) return;
    this.changed();
    this.hot = Date.now() + 12_000;
    this.wake();
  }

  /** Messages are read one at a time, because the next one may depend on this one. */
  private hear({ kind, body }: Note): Promise<unknown> {
    // Photos are large and have a place of their own.
    if (kind !== "photo") this.notes = [...this.notes.filter((n) => n.body !== body), { kind, body }];
    // Anyone can post, so a message that will not unlock or makes no sense is skipped.
    this.turn = this.turn.then(() => swallow(this.take({ kind, body })));
    return this.turn;
  }

  async refresh(clock = true) {
    if (clock) {
      this.lead = (await this.chain.now()) - Date.now() / 1000;
      this.clockRead = Date.now();
    }
    if (this.terms) this.onchain = await this.chain.order(this.terms);
    if (!this.onchain || this.onchain.state === "None") {
      const who = (["seller", ...CARRIERS] as Place[]).filter((r) => this.people[r]);
      const read = await Promise.all(who.map((r) => this.chain.account(this.people[r]!)));
      this.bonds = Object.fromEntries(who.map((r, i) => [r, read[i]]));
    }
    this.changed();
  }

  /** What this phone still owes: messages the others have not had, and a receipt the contract has not seen. */
  async tend() {
    while (this.unsent.length && !this.closed) {
      try {
        await this.mail.say(this.unsent[0].kind, this.unsent[0].body);
      } catch (e) {
        if (e instanceof NoRelay) break;
        this.shut();
      }
      this.unsent.shift();
      this.changed();
    }
    const x = this.due;
    // The giver's phone tells the contract as soon as it can. Everyone else gives it a few seconds first.
    const turn = x && (this.gave.has(x.h.at) || this.now() - x.h.at >= this.patience);
    if (turn && this.auto && Date.now() >= this.refused.again) await this.record(x);
  }

  // ───────────────────────────── Talking ─────────────────────────────

  private note = (kind: string, value: unknown): Note =>
    ({ kind, body: IN_CLEAR.has(kind) ? pack(value) : this.lock.shut(kind, pack(value)) });

  /** Tells the others, and fails if they cannot be told. */
  post = async (kind: string, value: unknown): Promise<void> => {
    const { body } = this.note(kind, value);
    await this.mail.say(kind, body);
  };

  /** Tells the others now, or as soon as there is internet again. This phone knows it at once. */
  say = async (kind: string, value: unknown): Promise<void> => {
    const note = this.note(kind, value);
    await this.hear(note);
    this.changed();
    if (this.closed) return;
    if (!this.alone && !this.unsent.length) {
      try {
        await this.mail.say(note.kind, note.body);
        return;
      } catch (e) {
        if (!(e instanceof NoRelay)) return this.shut();
        this.reach(false);
      }
    }
    this.unsent.push(note);
    this.changed();
  };

  /** Photos are too big for a code, so the others have to get this one now. */
  async addPhoto(jpeg: string): Promise<Hex> {
    await this.post("photo", { jpeg });
    return this.keepPhoto(jpeg);
  }
  keepPhoto(jpeg: string): Hex {
    const hash = hashOf(jpeg);
    this.photos[hash] = `data:image/jpeg;base64,${jpeg}`;
    return hash;
  }

  async send(label: string, ...list: Call[]): Promise<number> {
    const hash = await this.relay(list);
    await this.say("tx", { label, hash });
    const { block } = await this.chain.receipt(hash);
    await this.refresh();
    return block;
  }

  /** What this phone can show as a code: what its owner just signed, or else everything the next person
   *  needs to know who has the box and why. */
  codeFor(role: Place): string[] | null {
    const { net, id, terms, offer, turned } = this;
    if (!id || !terms) return null;
    const mine = offer && this.roleOf(offer.h.to) === role ? offer : null;
    const last = this.receipts.findLast((r) => [r.h.from, r.h.to].some((a) => this.roleOf(a) === role));
    // A seller has no receipt before the first handover, and says so. That way it always begins the same.
    if (!mine && !last && this.holder !== role) return null;
    // Whoever takes a return may have missed the delivery, and the new seal that came after it.
    const turns = this.receipts.filter(({ h }) => last && h.at < last.h.at && (same(h.to, terms.buyer) || h.newSeal !== NOBODY));
    return codesOf({ net, id, terms }, {
      list: mine ? [mine] : last ? [...turns, last] : [], seals: mine || !this.goingBack ? [] : this.want, turned, asked: this.wantsReturn,
    });
  }

  /** Reads the code on another phone. All of it has to pass the same checks as a message. */
  async readCode(code: Uint8Array): Promise<"offer" | "receipt"> {
    const { net, id, terms } = this;
    if (!id || !terms) throw oops("There is no order yet.");
    const { list, seals, turned, asked } = readNews({ net, id, terms }, code);
    const last = list.at(-1);
    if (!last) return "receipt";
    const kind = "fromSig" in last ? "receipt" : "offer";
    const known = ({ h }: Offer) => (kind === "receipt" ? this.receipts.some((r) => r.h.at === h.at) : this.offer?.h.at === h.at);
    for (const x of list) if (!known(x)) await this.say(kind, x);
    for (const s of seals) if (!this.seals.some((o) => o.mark === s.mark)) await this.say("seal", s);
    this.asked ||= asked;
    if (kind === "receipt" && last.h.at >= this.lastAt) this.turned = turned;
    this.changed();
    if (known(last)) return kind;
    if (kind === "offer" && last.h.at <= this.lastAt) throw oops("That code is an old one. Ask them to show the new one.");
    if (kind === "offer" && last.h.evidence !== NO_HASH) throw oops("There is a photo with this, and a code is too small for it. Ask them to sign without one.");
    throw oops("That code does not fit this parcel, so this phone does not accept it.");
  }

  // ───────────────────────────── Memory ─────────────────────────────

  /** Changes whenever there is something new worth keeping. */
  get stamp(): string {
    const o = this.onchain;
    return [this.notes.length, this.seen, this.unsent.length, Object.keys(this.photos).length, o?.state, o?.stage, o?.lastAt, o?.respondBy].join();
  }

  saved(): Saved | null {
    const { seen, notes, unsent, onchain, lead } = this;
    return this.panel ? { seen, notes, unsent, order: onchain, lead } : null;
  }

  /** Picks everything up again from what this phone kept. Every signature is checked once more. */
  async restore({ seen, notes, unsent, order, lead }: Saved) {
    [this.seen, this.unsent, this.onchain, this.lead] = [seen, unsent, order, lead];
    for (const n of notes) await this.hear(n);
    this.changed();
  }

  // ───────────────────────────── Who has the box ─────────────────────────────

  roleOf(a?: Address): Place | null {
    return ROLES.find((r) => same(this.people[r], a)) ?? null;
  }

  /** The order as it will be once the contract has seen every receipt on this phone. The chain may be
   *  a few seconds behind, or a whole trip when there is no internet. */
  get order(): Onchain | undefined {
    const { onchain, terms } = this;
    if (!onchain || !terms || onchain.stage === "Panel") return onchain;
    let o = onchain;
    for (const { h } of this.receipts) {
      if (h.at <= o.lastAt || h.contents === CONTENTS.wrong) continue;
      const next: Partial<Onchain> | null =
        o.state === "Open" && same(h.to, terms.buyer) ? { state: "Delivered", until: h.at + terms.returnWindow }
          : o.state === "Delivered" && h.newSeal !== NOBODY ? { state: "Returning", until: h.at + terms.returnTransit }
            : o.state === "Returning" && same(h.to, terms.seller) ? { state: "Closed" } : null;
      if (next) o = { ...o, ...next, stage: "None", lastAt: h.at };
    }
    return o;
  }

  /** A receipt that moves money or ends a case, and that the contract has not seen yet. */
  get due(): Receipt | null {
    const { onchain: o, terms } = this;
    if (!o || !terms || o.stage === "Panel") return null;
    return this.receipts.find(({ h }) => h.at > o.lastAt && (
      h.contents === CONTENTS.wrong ? o.state === "Open" || o.state === "Returning"
        : o.state === "Open" ? same(h.to, terms.buyer)
          : o.state === "Delivered" ? h.newSeal !== NOBODY
            : o.state === "Returning" && same(h.to, terms.seller))) ?? null;
  }

  /** The receipts that would answer the contract right now, if anyone has them. */
  get answer() {
    const { onchain, terms } = this;
    return onchain?.stage === "Baton" && terms ? answerCase(this.net, terms, onchain, this.receipts) : null;
  }

  /** Who has the box, going by the last receipt all three signed. */
  get holder(): Place {
    const good = this.receipts.findLast((x) => x.h.contents !== CONTENTS.wrong);
    return (good && this.roleOf(good.h.to)) ?? "seller";
  }
  get lastAt() { return this.receipts.at(-1)?.h.at ?? 0; }
  /** Two people signed that the item is wrong under a whole seal, so whoever closed the box has to answer for it. */
  get closer(): Place | null {
    const { state } = this.order ?? {};
    if (this.receipts.at(-1)?.h.contents !== CONTENTS.wrong || (state !== "Open" && state !== "Returning")) return null;
    return this.goingBack ? "courier" : "seller";
  }

  /** The handover that began the return, if this phone has seen it. */
  get collected() { return this.receipts.find((x) => x.h.newSeal !== NOBODY)?.h ?? null; }
  /** Set once a carrier has closed the box again for a return. */
  get backSeal(): Address | null {
    const said = this.onchain?.returnSeal;
    return this.collected?.newSeal ?? (said && said !== NOBODY ? said : null);
  }
  get seal(): Address | null { return this.backSeal ?? this.terms?.seal ?? null; }
  get goingBack() { return this.backSeal !== null; }
  /** What the box weighed when it was last closed. */
  get packed(): number {
    return this.goingBack ? (this.collected?.weight ?? this.onchain!.returnWeight) : (this.terms?.weight ?? 0);
  }
  /** The marks of the seal that is on the box now. Empty when it is a printed code. */
  get want(): Want[] { return this.seals.filter((s) => same(s.address, this.seal)); }
  get wantsReturn() { return this.asked && !this.goingBack; }

  /** Who asked the panel to decide. */
  get asker(): Place | null {
    if (this.onchain?.stage !== "Panel") return null;
    return this.onchain.flags & ESCALATED ? this.roleOf(this.onchain.holder) : "buyer";
  }
  /** Whom the reviewers can name. Someone who has paid nothing, or has given a return back, cannot lose anything.
   *  A carrier who signed that the item was wrong can, because they may have swapped it or lied about it. */
  get nameable(): Place[] {
    const { asker, onchain: o, terms: t } = this;
    if (!asker || !o || !t) return [];
    const witness = o.witness ? this.roleOf(t.route[o.witness - 1]) : null;
    const hasPaid = o.state === "Delivered" || (o.state === "Open" && !t.cash);
    return [...new Set([asker === "buyer" ? null : asker, "seller", witness, hasPaid ? "buyer" : null] as const)].filter((r) => r !== null);
  }
  get ready() { return ROLES.every((r) => this.people[r]) && !!this.panel; }
  get booked() { return !!this.terms && CARRIERS.every((r) => this.agreed[r]) && !!this.agreed.seller; }
  /** Whether this carrier or seller has to put up a bond first. Null while nobody has looked yet. */
  short(role: Place): boolean | null {
    const a = this.bonds[role];
    return role === "buyer" ? false : a ? a.bond - a.locked < NEEDED : null;
  }

  /** On the way back the contract leaves out a carrier who took their money out in the meantime. A receipt from
   *  them protects nobody, so nobody should hand them the box. */
  private leftOut(role: Place): boolean {
    const o = this.onchain;
    return o?.state === "Returning" && carries(role) && !((o.covered >> CARRIERS.indexOf(role)) & 1);
  }

  /** Who should take the box next. */
  get next(): Place | null {
    const step = this.goingBack || this.turned ? -1 : 1;
    let i = ROLES.indexOf(this.holder) + step;
    while (this.goingBack && ROLES[i] && this.leftOut(ROLES[i])) i += step;
    return ROLES[i] ?? null;
  }

  // ───────────────────────────── Checking ─────────────────────────────

  /** The same rules as the contract. A phone must not count a receipt that the contract would refuse,
   *  and must never let its owner sign one, because it would protect nobody. */
  private counts(h: Handover, back: boolean): boolean {
    const { terms: t, id } = this;
    if (!t || h.order !== id || h.at > this.now() + AHEAD) return false;
    const [from, to] = [this.roleOf(h.from), this.roleOf(h.to)];
    if (!from || !to || from === to) return false;
    if (h.newSeal !== NOBODY) {
      return from === "buyer" && carries(to) && h.contents === CONTENTS.match && !same(h.newSeal, t.seal) && (h.cash === 0n || h.cash === t.price);
    }
    if (from === "buyer" || (back && (from === "seller" || to === "buyer" || this.leftOut(to)))) return false;
    // Cash at the door goes to a carrier, because the contract takes the same amount from a bond.
    if (t.cash && from === "seller" && to === "buyer") return false;
    if (h.contents === CONTENTS.wrong) return to === (back ? "seller" : "buyer") && carries(from) && h.cash === 0n;
    const packed = back ? this.packed : t.weight;
    return h.contents < CONTENTS.wrong && Math.abs(h.weight - packed) <= t.tolerance && h.cash === (to === "buyer" && t.cash ? t.price : 0n);
  }

  /** The seal that signed says which trip a receipt belongs to. */
  private async good(x: Receipt): Promise<boolean> {
    const { net, terms, backSeal } = this;
    if (x.h.newSeal !== NOBODY) return this.counts(x.h, false) && validReceipt(net, x, x.h.newSeal);
    for (const [seal, back] of [[terms?.seal, false], [backSeal, true]] as const) {
      if (seal && this.counts(x.h, back) && (await validReceipt(net, x, seal))) return true;
    }
    return false;
  }

  private async goodOffer({ h, sealSig, toSig }: Offer) {
    const seal = h.newSeal !== NOBODY ? h.newSeal : this.seal;
    if (!seal || h.at <= this.lastAt || !this.counts(h, this.goingBack) || !same(h.from, this.people[this.holder])) return false;
    // Nobody should sign for a photo they have not seen.
    if (h.evidence !== NO_HASH && !this.photos[h.evidence]) return false;
    return (await tapped(this.net, h, seal, sealSig)) && (await signedHandover(this.net, h, h.to, toSig));
  }

  private async take(m: Note): Promise<void> {
    const v = unpack<unknown>(IN_CLEAR.has(m.kind) ? m.body : this.lock.open(m.kind, m.body));
    const { net } = this;
    switch (m.kind) {
      case "host": {
        const h = v as { funder: Address; panel: Terms["panel"] };
        if (!this.panel) [this.funder, this.panel] = [h.funder, h.panel];
        return;
      }
      case "join": {
        const { role, address, rent, was } = v as Seat;
        if (!ROLES.includes(role) || this.roleOf(address)) return;
        const had = this.people[role];
        // Before the terms are out, a carrier may change over to the people who stand behind them, or back
        // again. The address of a pool proves whose it is, so nobody can take somebody else's place.
        const moved = had && carries(role) && !this.terms && (rent !== undefined
          ? same(poolOf(net.pools, had, rent), address) : was !== undefined && same(poolOf(net.pools, address, was), had));
        if (had && !moved) return;
        this.people[role] = address;
        this.backed[role] = rent !== undefined;
        delete this.bonds[role];
        return;
      }
      case "terms": {
        const d = v as { terms: Terms; item: string; sig: Hex };
        const t = d.terms;
        const item = unpack<Item>(this.lock.open("item", d.item));
        const { seller, buyer, warehouse, courier } = this.people;
        if (this.terms || !seller || !(await signedTerms(net, t, seller, d.sig))) return;
        if (!same(t.seller, seller) || !same(t.buyer, buyer) || !same(t.route[0], warehouse) || !same(t.route[1], courier)) return;
        if (t.route.length !== 2 || t.panel.some((p, i) => !same(p, this.panel?.[i]))) return;
        if (itemHash(item.product, item.serial, item.salt) !== t.item) return;
        [this.terms, this.item, this.id, this.agreed.seller] = [t, item, orderId(net, t), d.sig];
        return;
      }
      case "agree": {
        const { role, sig } = v as { role: Place; sig: Hex };
        const who = this.people[role];
        if (this.terms && who && (await signedTerms(net, this.terms, who, sig))) this.agreed[role] = sig;
        return;
      }
      case "early": {
        const p = v as Payment;
        const { terms, id, funder } = this;
        if (!terms || !id || !funder || this.early) return;
        if (await signedPayment(net, funder, advanceAmount(terms), advanceNonce(id), p)) this.early = p;
        return;
      }
      case "before": {
        this.before ??= v as Money;
        return;
      }
      case "seal": {
        const { address, mark } = v as Want;
        // Anyone here could post a wrong mark. It cannot open anything, so keep a few and try them all.
        const known = this.seals.filter((s) => same(s.address, address));
        if (known.length < 3 && !known.some((s) => s.mark === mark)) this.seals.push({ address, mark });
        return;
      }
      case "photo": {
        const { jpeg } = v as { jpeg: string };
        const bytes = bytesOf(jpeg);
        if (bytes[0] === 0xff && bytes[1] === 0xd8) this.photos[keccak256(bytes)] = `data:image/jpeg;base64,${jpeg}`;
        return;
      }
      case "claim": {
        this.claimPhoto = (v as { evidence: Hex }).evidence;
        return;
      }
      case "offer": {
        const o = v as Offer;
        if (await this.goodOffer(o)) [this.offer, this.refusal] = [o, undefined];
        return;
      }
      case "receipt": {
        const x = v as Receipt;
        // One phone may have missed a handover between two others, so a gap is fine. The three signatures count.
        if (this.receipts.some((r) => r.h.at === x.h.at) || !(await this.good(x))) return;
        this.receipts = [...this.receipts, x].sort((a, b) => a.h.at - b.h.at);
        if (this.offer && this.offer.h.at <= this.lastAt) this.offer = undefined;
        this.refusal = undefined;
        return;
      }
      case "refused": {
        const { role, why } = v as { role: Place; why: string };
        if (!ROLES.includes(role)) return;
        this.offer = undefined;
        this.refusal = { role, why: String(why).slice(0, 80) };
        return;
      }
      case "return": {
        this.asked = true;
        return;
      }
      case "back": {
        this.turned = (v as { on: boolean }).on === true;
        return;
      }
      case "opened": {
        this.openBlock ||= Number((v as { block: number }).block) || 0;
        return;
      }
      case "tx": {
        const { label, hash } = v as { label: string; hash: Hex };
        if (/^0x[0-9a-f]{64}$/.test(hash) && !this.log.some((l) => l.hash === hash)) this.log.push({ label: String(label).slice(0, 80), hash });
        return;
      }
      case "watchtower": {
        const { hash, count } = v as { hash: Hex; count: number };
        if (!/^0x[0-9a-f]{64}$/.test(hash) || !Number.isInteger(count) || this.log.some((l) => l.hash === hash)) return;
        this.log.push({ label: `The watchtower showed ${count === 1 ? "a receipt" : `${count} receipts`}`, hash });
        return;
      }
    }
  }

  // ───────────────────────────── Telling the contract ─────────────────────────────

  /** Shows the contract a receipt. Anyone who has it may do this, so a failure can be tried again. */
  record(x: Receipt): Promise<void> {
    this.job ??= this.show(x).finally(() => { this.job = undefined; });
    return this.job;
  }

  private async show(x: Receipt) {
    try {
      // The contract takes nothing from the future, and this phone may have guessed the time.
      if ((await soon(this.chain.now())) < x.h.at) await this.chain.until(x.h.at);
      await this.showNow(x);
      this.trouble = undefined;
    } catch (e) {
      if (e instanceof NoRelay) throw e;
      await swallow(this.refresh());
      if (this.due?.h.at !== x.h.at) return; // somebody else was faster
      const times = this.refused.at === x.h.at ? this.refused.times + 1 : 1;
      this.refused = { at: x.h.at, times, again: Date.now() + Math.min(60, 2 ** times) * 1000 };
      if (times > 1) this.trouble = explain(e);
      throw e;
    } finally {
      this.changed();
    }
  }

  private async showNow(x: Receipt) {
    const { net, people, funder, early } = this;
    const terms = this.terms!;
    if (x.h.newSeal !== NOBODY) {
      await this.send("The return is collected and the buyer is refunded", calls.collectReturn(net, terms, x));
    } else if (x.h.contents === CONTENTS.wrong) {
      await this.send("Two people sign that the item is wrong", calls.reportWrongContents(net, terms, x));
    } else if (same(x.h.to, people.seller)) {
      await this.send("The seller has the return", calls.confirmReturn(net, terms, x));
    } else {
      const delivered = calls.confirmDelivery(net, terms, x);
      if (early && funder) {
        const paid = await swallow(this.send(
          "Delivery is recorded and the seller is paid", delivered, calls.advance(net, terms, funder, early),
        ));
        if (paid) return;
      }
      // Being paid early is a bonus. It must never stand in the way of the delivery itself.
      await this.send("Delivery is recorded", delivered);
    }
  }

  /** What everyone has now, and how much of each carrier's bond is covering this parcel. */
  async money(): Promise<{ money: Money; cover: Cover } | null> {
    const { chain, people, funder, terms } = this;
    if (!this.ready || !funder || !terms) return null;
    const p = people as Record<Place, Address>;
    const [order, buyer, seller, funded, sellerBond, warehouse, courier, spare, rest] = await Promise.all([
      chain.order(terms), chain.balance(p.buyer), chain.balance(p.seller), chain.balance(funder), chain.account(p.seller),
      chain.account(p.warehouse), chain.account(p.courier), chain.balance(p.warehouse), chain.balance(p.courier),
    ]);
    return {
      money: {
        buyer, seller: seller + sellerBond.bond, warehouse: warehouse.bond + spare, courier: courier.bond + rest, funder: funded,
        contract: order.state === "Delivered" || (order.state === "Open" && !terms.cash) ? PRICE : 0n,
      },
      cover: { warehouse: warehouse.locked, courier: courier.locked },
    };
  }

  /** Banknotes that changed hands, going by the receipts. */
  get notesHeld(): { buyer: bigint; courier: bigint } {
    const n = this.receipts.reduce((sum, { h }) => sum + (h.newSeal === NOBODY ? h.cash : -h.cash), 0n);
    return { buyer: -n, courier: n };
  }
}
