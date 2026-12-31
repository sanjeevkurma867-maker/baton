// Two phones with no internet hand a parcel over by showing each other codes. A code holds what people
// signed, so it needs no trust and no connection. Whatever both phones already know is left out. What is
// left goes into a few small pictures, shown one after another, because a cheap camera reads those best.
import { concatBytes, hexToBytes, isAddressEqual, keccak256, size, toHex, type Address, type Hex } from "viem";
import { fat, thin } from "../../../shared/passkey.ts";
import {
  handoverDigest, NO_HASH, NOBODY, type Handover, type Net, type Receipt, type Terms,
} from "../../../shared/protocol.ts";
import type { Want } from "../../../shared/seal/session.ts";
import { oops } from "../words.ts";

/** What the receiver signed, before the giver has signed as well. */
export type Offer = { h: Handover; sealSig: Hex; toSig: Hex };
export type Known = { net: Net; id: Hex; terms: Terms };
/** `turned` and `asked` are not signed, because they only decide which screen the other phone shows. */
export type News = { list: (Offer | Receipt)[]; seals: Want[]; turned: boolean; asked: boolean };

const LETTERS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";
const HEAD = "BATON:";
const BAD = "That is not a code from a Baton phone.";
/** How much goes into one picture. */
const PIECE = 360;

/** Base45. A QR code stores these letters in hardly more room than the bytes themselves. */
export function toLetters(b: Uint8Array): string {
  let out = "";
  for (let i = 0; i < b.length; i += 2) {
    const two = i + 1 < b.length;
    let n = two ? b[i] * 256 + b[i + 1] : b[i];
    for (let k = two ? 3 : 2; k; k--, n = Math.floor(n / 45)) out += LETTERS[n % 45];
  }
  return out;
}
export function fromLetters(s: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < s.length; i += 3) {
    const part = Array.from(s.slice(i, i + 3), (c) => LETTERS.indexOf(c));
    const n = part.reduceRight((a, v) => a * 45 + v, 0);
    if (part.length < 2 || part.includes(-1) || n > (part.length === 3 ? 65535 : 255)) throw oops(BAD);
    if (part.length === 3) out.push(n >> 8);
    out.push(n & 255);
  }
  return Uint8Array.from(out);
}

// ───────────────────────────── Pictures ─────────────────────────────

const nameOf = (b: Uint8Array) => keccak256(b).slice(0, 10);

function pictures(b: Uint8Array): string[] {
  const n = Math.ceil(b.length / PIECE);
  const name = hexToBytes(nameOf(b) as Hex);
  return Array.from({ length: n }, (_, i) =>
    HEAD + toLetters(concatBytes([Uint8Array.of(i, n), name, b.slice(i * PIECE, (i + 1) * PIECE)])));
}

/** Collects the pictures of a moving code, in any order. */
export class Reel {
  private name = "";
  private parts: (Uint8Array | undefined)[] = [];
  get got() { return this.parts.filter(Boolean).length; }
  get of() { return this.parts.length; }

  /** Takes one picture in, and gives everything back once none is missing. */
  add(text: string): Uint8Array | null {
    if (!text.startsWith(HEAD)) throw oops(BAD);
    const b = fromLetters(text.slice(HEAD.length));
    const [i, n] = b;
    if (b.length < 7 || i >= n) throw oops(BAD);
    const name = toHex(b.slice(2, 6));
    // The other phone may start showing something new halfway through.
    if (name !== this.name) [this.name, this.parts] = [name, Array.from({ length: n })];
    this.parts[i] = b.slice(6);
    if (this.got < this.of) return null;
    const all = concatBytes(this.parts as Uint8Array[]);
    if (nameOf(all) !== name) throw oops(BAD);
    return all;
  }
}

// ───────────────────────────── What is in them ─────────────────────────────

const number = (n: number, bytes: number) => hexToBytes(toHex(n, { size: bytes }));
const long = (x: Hex) => [...number(size(x), 2), ...hexToBytes(x)];
const everyone = ({ terms }: Known) => [terms.seller, ...terms.route, terms.buyer];

export function codesOf(known: Known, { list, seals, turned, asked }: News): string[] {
  const people = everyone(known);
  const seat = (who: Address) => people.findIndex((p) => isAddressEqual(p, who));
  const out = [(turned ? 1 : 0) | (asked ? 2 : 0), list.length, seals.length, ...hexToBytes(known.id).slice(0, 4)];
  for (const x of list) {
    const { h, sealSig, toSig } = x;
    const [seal, photo] = [h.newSeal !== NOBODY, h.evidence !== NO_HASH];
    const signed = "fromSig" in x ? [toSig, x.fromSig] : [toSig];
    const flags = [signed.length === 2, seal, photo, h.cash > 0n];
    const digest = handoverDigest(known.net, h);
    out.push(
      flags.reduce((n, on, k) => n | (on ? 1 << k : 0), 0), seat(h.from) | (seat(h.to) << 3) | (h.contents << 6),
      ...number(h.at, 5), ...number(h.weight, 4), ...(seal ? hexToBytes(h.newSeal) : []), ...(photo ? hexToBytes(h.evidence) : []),
      ...hexToBytes(sealSig), ...signed.flatMap((s) => long(thin(s, digest))),
    );
  }
  for (const s of seals) out.push(...hexToBytes(s.address), ...long(s.mark));
  return pictures(Uint8Array.from(out));
}

/** Reads what was in a code. This says nothing about whether the signatures in it are good. */
export function readNews(known: Known, b: Uint8Array): News {
  let at = 0;
  const take = (n: number): Hex => {
    if (at + n > b.length) throw oops(BAD);
    return toHex(b.slice(at, (at += n)));
  };
  const count = (bytes = 1) => Number(take(bytes));
  const [hints, slips, seals] = [count(), count(), count()];
  if (take(4) !== known.id.slice(0, 10)) throw oops("That code belongs to another parcel.");
  const people = everyone(known);
  const list = Array.from({ length: slips }, (): Offer | Receipt => {
    const [flags, who] = [count(), count()];
    const [both, seal, photo, cash] = [0, 1, 2, 3].map((k) => (flags & (1 << k)) !== 0);
    const [from, to] = [people[who & 7], people[(who >> 3) & 7]];
    if (!from || !to) throw oops(BAD);
    const h: Handover = {
      order: known.id, from, to, at: count(5), weight: count(4), contents: who >> 6, newSeal: seal ? take(20) : NOBODY,
      evidence: photo ? take(32) : NO_HASH, cash: cash ? known.terms.price : 0n,
    };
    const digest = handoverDigest(known.net, h);
    const sealSig = take(65);
    const sig = () => fat(take(count(2)), digest);
    const toSig = sig();
    return both ? { h, sealSig, toSig, fromSig: sig() } : { h, sealSig, toSig };
  });
  return {
    list, turned: (hints & 1) !== 0, asked: (hints & 2) !== 0,
    seals: Array.from({ length: seals }, () => ({ address: take(20), mark: take(count(2)) })),
  };
}
