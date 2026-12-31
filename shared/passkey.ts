// Accounts that a fingerprint or a face controls. The key is made inside the phone's security chip
// and never leaves it. This file turns what a phone returns into a signature the contract accepts,
// and checks such a signature without asking anyone, so it also works with no internet.
import { p256 } from "@noble/curves/p256.js";
import {
  concatHex, decodeAbiParameters, encodeAbiParameters, getContractAddress, getCreate2Address, hashTypedData, hexToBytes,
  hexToNumber, isAddressEqual, padHex, sha256, size, sliceHex, toHex, type Address, type Hex, type LocalAccount,
} from "viem";
import { toAccount } from "viem/accounts";

export type Point = { x: Hex; y: Hex };
/** What a phone hands back after a touch. */
export type Assertion = { authenticatorData: Uint8Array; clientDataJSON: Uint8Array; signature: Uint8Array };
/** Somebody who signs with a key in software, or with a finger. A finger's wallet has to be made once. */
export type Signer = LocalAccount & { point?: Point };

const parts = [
  { type: "bytes32" }, { type: "bytes32" }, { type: "uint256" }, { type: "uint256" }, { type: "bytes" }, { type: "bytes" },
] as const;
const ascii = (b: Uint8Array) => String.fromCharCode(...b);
const word = (n: bigint) => toHex(n, { size: 32 });
const base64url = (b: Uint8Array) => btoa(ascii(b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const challenge = (digest: Hex) => `"challenge":"${base64url(hexToBytes(digest))}"`;
const TYPE = '"type":"webauthn.get"';

/** The code that all the small copies made by one of our factories run. */
export const templateOf = (factory: Address): Address => getContractAddress({ from: factory, nonce: 1n });
/** Where a factory puts, or will put, the copy with these two words in it. The same sum as in the contracts. */
const copyOf = (factory: Address, a: Hex, b: Hex): Address => getCreate2Address({
  from: factory, salt: word(0n),
  bytecode: concatHex([
    "0x61", toHex(64 + 45, { size: 2 }), "0x3d81600a3d39f3363d3d373d3d3d363d73", templateOf(factory),
    "0x5af43d82803e903d91602b57fd5bf3", a, b,
  ]),
});
/** Where the wallet for a key is, or will be. */
export const walletOf = (factory: Address, { x, y }: Point): Address => copyOf(factory, x, y);
/** Where the pool of people who stand behind a carrier is, or will be. */
export const poolOf = (factory: Address, carrier: Address, rent: number): Address =>
  copyOf(factory, padHex(carrier, { size: 32 }), word(BigInt(rent)));

/** The key travels at the end of its own signature, so the other phone can check it alone. */
export function wrap({ x, y }: Point, digest: Hex, { authenticatorData, clientDataJSON, signature }: Assertion): Hex {
  // Phones may return either of two equal signatures, and the contract accepts only the lower one.
  const { r, s } = p256.Signature.fromDER(signature).normalizeS();
  const text = ascii(clientDataJSON);
  return concatHex([
    encodeAbiParameters(parts, [
      word(r), word(s), BigInt(text.indexOf(challenge(digest))), BigInt(text.indexOf(TYPE)), toHex(authenticatorData),
      toHex(clientDataJSON),
    ]), x, y,
  ]);
}

/** The wallet that a fingerprint's signature says it comes from. */
export function walletIn(factory: Address, signature: Hex): Address {
  const end = size(signature);
  return walletOf(factory, { x: sliceHex(signature, end - 64, end - 32), y: sliceHex(signature, end - 32) });
}

/** Whoever signs for a pool adds the rent in two bytes. Everything before that is their own signature. */
export function split(signature: Hex): { own: Hex; rent: number | null } {
  const end = size(signature);
  let own = 65;
  if (end > 67) {
    // A fingerprint's signature says itself how long it is.
    const at = hexToNumber(sliceHex(signature, 160, 192));
    own = at + 32 + Math.ceil(hexToNumber(sliceHex(signature, at, at + 32)) / 32) * 32 + 64;
  }
  if (end !== own && end !== own + 2) throw new Error("That is not a signature.");
  return { own: sliceHex(signature, 0, own), rent: end === own ? null : hexToNumber(sliceHex(signature, own)) };
}

export function checkPasskey(factory: Address, who: Address, digest: Hex, signature: Hex): boolean {
  const end = size(signature);
  if (end < 256) return false;
  const [x, y] = [sliceHex(signature, end - 64, end - 32), sliceHex(signature, end - 32)];
  if (!isAddressEqual(walletOf(factory, { x, y }), who)) return false;
  const [r, s, at, type, data, client] = decodeAbiParameters(parts, sliceHex(signature, 0, end - 64));
  const text = ascii(hexToBytes(client));
  const want = challenge(digest);
  const flags = hexToBytes(data)[32] ?? 0;
  if (text.slice(Number(type), Number(type) + TYPE.length) !== TYPE) return false;
  if (text.slice(Number(at), Number(at) + want.length) !== want) return false;
  // Touched, and the finger or face was checked. A key cannot be backed up if it may not be.
  if ((flags & 5) !== 5 || (flags & 24) === 16) return false;
  return p256.verify(
    { r: BigInt(r), s: BigInt(s) }, hexToBytes(sha256(concatHex([data, sha256(client)]))),
    hexToBytes(concatHex(["0x04", x, y])), { lowS: true, prehash: false },
  );
}

const CHALLENGE = 43; // letters in the name of a digest

/** The same signature without what the other phone can work out. Two phones with no internet show it as a code. */
export function thin(signature: Hex, digest: Hex): Hex {
  if (size(signature) < 68) return signature;
  const { own, rent } = split(signature);
  const end = size(own);
  const [r, s, at, type, data, client] = decodeAbiParameters(parts, sliceHex(own, 0, end - 64));
  const from = Number(at) + challenge(digest).indexOf(base64url(hexToBytes(digest)));
  const two = (n: number) => toHex(n, { size: 2 });
  return concatHex([
    r, s, sliceHex(own, end - 64), two(Number(at)), two(Number(type)), two(size(client) - CHALLENGE), toHex(size(data), { size: 1 }),
    data, sliceHex(client, 0, from), sliceHex(client, from + CHALLENGE), ...(rent === null ? [] : [two(rent)]),
  ]);
}

export function fat(short: Hex, digest: Hex): Hex {
  if (size(short) < 68) return short;
  const b = hexToBytes(short);
  const word = (i: number) => toHex(b.slice(i, i + 32));
  const two = (i: number) => b[i] * 256 + b[i + 1];
  const [at, type, long, data] = [two(128), two(130), two(132), b.slice(135, 135 + b[134])];
  const start = 135 + b[134];
  const rest = ascii(b.slice(start, start + long));
  const from = at + '"challenge":"'.length;
  const client = rest.slice(0, from) + base64url(hexToBytes(digest)) + rest.slice(from);
  return concatHex([
    encodeAbiParameters(parts, [word(0), word(32), BigInt(at), BigInt(type), toHex(data), toHex(Uint8Array.from(client, (c) => c.charCodeAt(0)))]),
    word(64), word(96), toHex(b.slice(start + long)),
  ]);
}

const never = async (): Promise<never> => {
  throw new Error("This account only signs receipts and payments.");
};

/** A carrier with other people's money behind them. To everybody else the pool is the carrier. */
export function forPool(factory: Address, carrier: Signer, rent: number): Signer {
  const account = toAccount({
    address: poolOf(factory, carrier.address, rent), signMessage: never, signTransaction: never,
    signTypedData: async (message) => concatHex([await carrier.signTypedData(message as never), toHex(rent, { size: 2 })]),
  });
  return Object.assign(account, { point: carrier.point });
}

/** Makes an account out of a key and a way to ask for a touch. */
export function passkeyAccount(factory: Address, point: Point, ask: (digest: Hex) => Promise<Assertion>): Signer {
  const account = toAccount({
    address: walletOf(factory, point), signMessage: never, signTransaction: never,
    signTypedData: async (message) => {
      const digest = hashTypedData(message as never);
      return wrap(point, digest, await ask(digest));
    },
  });
  return Object.assign(account, { point });
}
