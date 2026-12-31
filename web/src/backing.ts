// People who stand behind a carrier with little money. Each action is a few signed calls, sent as one
// transaction. The carrier puts in a small part of their own first, and that part is lost first.
import type { Address } from "viem";
import type { Pool } from "../../shared/chain.ts";
import { poolOf, type Signer } from "../../shared/passkey.ts";
import {
  backNonce, calls, pools, randomHash, rupees, signLeave, signPayment, signUnstake, stakeNonce, walletFirst,
  type Call, type Net,
} from "../../shared/protocol.ts";

/** Twelve percent a year, the way the contract counts it. */
export const RENT = 1_200;
/** What a carrier puts in to begin with. Others may add up to ten times as much. */
export const OWN_PART = rupees(2_500);
const TIMES = 10n;
const YEAR = 10_000n * 365n * 86_400n;

/** Makes the pool, if nobody has, and puts the carrier's own part into it. */
export async function stake(net: Net, carrier: Signer, rent: number, amount: bigint): Promise<Call[]> {
  const [at, salt] = [poolOf(net.pools, carrier.address, rent), randomHash()];
  return [
    ...walletFirst(net, carrier), calls.mint(net, carrier.address, amount), pools.start(net, carrier.address, rent),
    pools.stake(at, carrier.address, amount, salt, await signPayment(net, carrier, amount, stakeNonce(salt), at)),
  ];
}

export async function back(net: Net, who: Signer, at: Address, amount: bigint): Promise<Call[]> {
  const salt = randomHash();
  return [
    ...walletFirst(net, who), calls.mint(net, who.address, amount),
    pools.back(at, who.address, amount, salt, await signPayment(net, who, amount, backNonce(salt), at)),
  ];
}

export const leave = async (net: Net, who: Signer, at: Address, asked: bigint): Promise<Call[]> =>
  [pools.leave(at, who.address, await signLeave(net, who, at, asked))];
export const takeOut = (who: Address, at: Address): Call[] => [pools.takeOut(at, who)];
export const unstake = async (net: Net, carrier: Signer, at: Address, amount: bigint, asked: bigint): Promise<Call[]> =>
  [pools.unstake(at, amount, await signUnstake(net, carrier, at, amount, asked))];

// ───────────────────────────── Sums the screens show ─────────────────────────────

/** What the backers have some seconds after it was read. The rent comes out of the carrier's own part. */
export const later = (theirs: bigint, rent: number, ms: number): bigint =>
  theirs + (theirs * BigInt(rent) * BigInt(Math.max(0, Math.round(ms)))) / (YEAR * 1_000n);
export const perDay = (theirs: bigint, rent: number): bigint => later(theirs, rent, 86_400_000) - theirs;

/** What people can choose to put in. */
export const CHOICES = [5_000, 10_000, 20_000].map(rupees);
/** Without the part below a rupee, which only gets in the way of reading. */
export const whole = (n: bigint): bigint => n - (n % rupees(1));

/** How much more others may put in, because the carrier has to keep a tenth of their own at stake. */
export const room = ({ own, theirs }: Pool): bigint => (own * TIMES > theirs ? own * TIMES - theirs : 0n);
/** What the carrier could take out and still have enough at stake. A little stays, because the rent runs on. */
export const spare = ({ own, theirs, rent }: Pool): bigint => {
  const least = (later(theirs, rent, 600_000) + TIMES - 1n) / TIMES + (later(theirs, rent, 600_000) - theirs);
  return own > least ? own - least : 0n;
};
/** What the carrier still has to make good after a loss that was bigger than their own part. */
export const debt = ({ owed, theirs }: Pool): bigint => whole(owed - theirs);
/** Who loses what if a parcel of this price never arrives. The carrier's own part goes first. */
export function ifLost({ own, theirs }: Pick<Pool, "own" | "theirs">, price: bigint): { own: bigint; theirs: bigint } {
  const first = price < own ? price : own;
  const rest = price - first;
  return { own: first, theirs: rest < theirs ? rest : theirs };
}
