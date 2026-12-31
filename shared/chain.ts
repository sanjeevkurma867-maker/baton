// Everything the app reads comes straight from the contract through a public node.
import {
  BaseError, ContractFunctionRevertedError, createPublicClient, decodeErrorResult, defineChain, fallback, http,
  encodeEventTopics, formatLog, HttpRequestError, LimitExceededRpcError, parseEventLogs, TimeoutError,
  toHex, WaitForTransactionReceiptTimeoutError, type Address, type Hex, type Log, type PublicClient,
} from "viem";
import { batchAbi, batonAbi, poolAbi, poolsAbi, testRupeeAbi } from "./abi.ts";
import { orderId, STAGE, STATE, type Call, type Net, type Terms } from "./protocol.ts";

export type BatonEvent = ReturnType<typeof readEvents>[number];
export const readEvents = (logs: Log[]) => parseEventLogs({ abi: batonAbi, logs });

/** A carrier's or a seller's public record, and the money behind it. */
export type Account = { bond: bigint; locked: bigint; carried: number; faults: number };
/** People who stand behind a carrier. */
export type Pool = {
  at: Address; carrier: Address;
  /** What the carrier pays the backers, in hundredths of a percent a year, and how many seconds before they can leave. */
  rent: number; notice: number;
  /** The carrier's own part, what belongs to the backers, and what they are owed. After a big loss that is more. */
  own: bigint; theirs: bigint; owed: bigint;
  /** False when the carrier's own part is too small, and then the pool covers no new parcels. */
  staked: boolean;
};

export const chainOf = (net: Net) =>
  defineChain({
    id: net.chainId, name: net.name, nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: { default: { http: [net.rpcUrl] } },
  });

export class Chain {
  readonly net: Net;
  readonly client: PublicClient;

  constructor(net: Net, origin = "") {
    this.net = net;
    const node = (url: string) => http(url, { retryCount: 4, retryDelay: 400, batch: { batchSize: 20 } });
    const first = node(net.rpcUrl.startsWith("/") ? origin + net.rpcUrl : net.rpcUrl);
    this.client = createPublicClient({
      chain: chainOf(net), transport: net.backup ? fallback([first, node(net.backup)]) : first,
      pollingInterval: net.chainId === 31337 ? 500 : 1_200,
    }) as PublicClient;
  }

  /** The newest block. */
  head = async (): Promise<number> => Number(await this.client.getBlockNumber({ cacheTime: 0 }));

  async now(): Promise<number> {
    return Number((await this.client.getBlock({ blockTag: "latest" })).timestamp);
  }

  /** Waits for chain time, which can lag or lead the clock on this device. */
  async until(time: number, tick?: (left: number) => void): Promise<void> {
    for (;;) {
      const left = time - (await this.now());
      tick?.(Math.max(0, left));
      if (left <= 0) return;
      // Count down here, and ask the node again only when the time should be up.
      const end = Date.now() + left * 1000;
      while (Date.now() < end) {
        await new Promise((r) => setTimeout(r, Math.min(500, end - Date.now())));
        tick?.(Math.max(1, Math.ceil((end - Date.now()) / 1000)));
      }
    }
  }

  async order(t: Terms) {
    const o = await this.client.readContract({
      address: this.net.baton, abi: batonAbi, functionName: "getOrder", args: [orderId(this.net, t)],
    });
    return { ...o, state: STATE[o.state], stage: STAGE[o.stage] };
  }

  balance = (who: Address) =>
    this.client.readContract({ address: this.net.token, abi: testRupeeAbi, functionName: "balanceOf", args: [who] });
  /** The money behind a carrier or a seller, how much of it is covering parcels, and their public record. */
  account = (who: Address) =>
    this.client.readContract({ address: this.net.baton, abi: batonAbi, functionName: "account", args: [who] });

  /** Everyone who ever put up a bond, newest first. The list is in the contract, so no server can leave anyone out. */
  async parties(most = 200): Promise<{ list: { who: Address; account: Account }[]; total: number }> {
    const read = (from: bigint, count: bigint) =>
      this.client.readContract({ address: this.net.baton, abi: batonAbi, functionName: "parties", args: [from, count] });
    const [, , total] = await read(0n, 0n);
    const [who, accounts] = await read(total > BigInt(most) ? total - BigInt(most) : 0n, BigInt(most));
    const seen = new Set<Address>();
    const list = who.map((w, i) => ({ who: w, account: accounts[i] })).reverse().filter(({ who: w }) => !seen.has(w) && seen.add(w));
    return { list, total: Number(total) };
  }

  /** The pool at an address, or null if our factory did not make one there. */
  async pool(at: Address): Promise<Pool | null> {
    const { client, net } = this;
    if (!(await client.readContract({ address: net.pools, abi: poolsAbi, functionName: "isPool", args: [at] }))) return null;
    const ask = { address: at, abi: poolAbi } as const;
    const [carrier, rent, notice, own, theirs, owed, staked] = await Promise.all([
      client.readContract({ ...ask, functionName: "carrier" }), client.readContract({ ...ask, functionName: "rate" }),
      client.readContract({ ...ask, functionName: "notice" }), client.readContract({ ...ask, functionName: "own" }),
      client.readContract({ ...ask, functionName: "theirs" }), client.readContract({ ...ask, functionName: "owed" }),
      client.readContract({ ...ask, functionName: "staked" }),
    ]);
    return { at, carrier, rent: Number(rent), notice: Number(notice), own, theirs, owed, staked };
  }

  /** What one person has in a pool, when they may take it out, and how often they have asked it for something. */
  async part(at: Address, who: Address): Promise<{ value: bigint; leavingAt: number; asked: bigint }> {
    const ask = { address: at, abi: poolAbi, args: [who] } as const;
    const [value, leavingAt, asked] = await Promise.all([
      this.client.readContract({ ...ask, functionName: "valueOf" }), this.client.readContract({ ...ask, functionName: "leavingAt" }),
      this.client.readContract({ ...ask, functionName: "nonces" }),
    ]);
    return { value, leavingAt: Number(leavingAt), asked };
  }

  /** How many times somebody has asked for their bond back. */
  asked = (who: Address) =>
    this.client.readContract({ address: this.net.baton, abi: batonAbi, functionName: "nonces", args: [who] });

  /** Asks the live contract what it would do, without sending anything. Null means it would accept. */
  async refusal(call: Call, from?: Address): Promise<string | null> {
    try {
      await this.client.call({ to: call.to, data: call.data, account: from });
      return null;
    } catch (e) {
      return explain(e);
    }
  }

  async receipt(hash: Hex) {
    const r = await this.client.waitForTransactionReceipt({ hash, timeout: 90_000 });
    if (r.status !== "success") throw new Error("The transaction was mined but failed.");
    return { hash, block: Number(r.blockNumber), gas: r.gasUsed, events: readEvents(r.logs) };
  }

  /** Looks for events between two blocks until `enough` have turned up, from the first block on or back from the
   *  last. Public nodes refuse to search far in one go. Some take 10,000 blocks or more, many 2,000, and some only 200. */
  private async search(
    topics: (Hex | null)[], [first, last]: [number, number], enough: (found: BatonEvent[]) => boolean, back = false,
  ): Promise<BatonEvent[]> {
    const found: Log[] = [];
    let page = 10_000;
    for (let done = 0; done <= last - first && done < 1_000_000; ) {
      const parts = Array.from({ length: 10 }, (_, i) => done + i * page).filter((n) => first + n <= last);
      try {
        const pages = await Promise.all(parts.map((n) => {
          const from = back ? Math.max(first, last - n - page + 1) : first + n;
          const to = back ? last - n : Math.min(last, first + n + page - 1);
          return this.client.request({
            method: "eth_getLogs", params: [{ address: this.net.baton, topics, fromBlock: toHex(from), toBlock: toHex(to) }],
          });
        }));
        found.push(...pages.flat().map((l) => formatLog(l)));
      } catch (e) {
        // Without a line a shorter search does not help either.
        if (page <= 200 || lineOf(e) === "gone") throw e;
        page = page > 2000 ? 2000 : 200;
        continue;
      }
      if (enough(readEvents(found))) break;
      done += parts.length * page;
    }
    return readEvents(found);
  }

  private newest = async () => Number(await this.client.getBlockNumber({ cacheTime: 0 }));

  /** Every event for one order, up to the one that closes it. */
  async history(id: Hex, fromBlock: number): Promise<BatonEvent[]> {
    return this.search([null, id], [fromBlock, await this.newest()], ended);
  }

  /** The cases in which somebody was found responsible, newest first, and where each of them began. The record
   *  says how many there are, so the search knows when to stop. */
  async faults(who: Address, count: number): Promise<{ id: Hex; block: number }[]> {
    if (!count) return [];
    const { deployBlock } = this.net;
    const topics = encodeEventTopics({ abi: batonAbi, eventName: "Resolved", args: { responsible: who } }) as (Hex | null)[];
    const found = await this.search(topics, [deployBlock, await this.newest()], (all) => all.length >= count, true);
    const cases = found.flatMap((e) => (e.eventName === "Resolved" ? [{ id: e.args.id, end: Number(e.blockNumber) }] : []))
      .sort((a, b) => b.end - a.end);
    return Promise.all(cases.map(async ({ id, end }) => {
      const topic = encodeEventTopics({ abi: batonAbi, eventName: "Opened", args: { id } }) as (Hex | null)[];
      const [began] = await this.search(topic, [deployBlock, end], (all) => all.length > 0, true);
      return { id, block: Number(began?.blockNumber ?? deployBlock) };
    }));
  }
}

/** Whether nothing more can happen to an order. If the buyer is found responsible, a payout still follows. */
const ended = (events: BatonEvent[]): boolean => {
  const buyer = events.find((e) => e.eventName === "Opened")?.args.buyer;
  return events.some((e) => ["Cancelled", "Finalized", "ReturnReceived"].includes(e.eventName)
    || (e.eventName === "Resolved" && e.args.responsible !== buyer));
};

const said: Record<string, (a: readonly unknown[]) => string> = {
  BadSignature: ([who]) =>
    who === "seal" ? "The seal on the box did not sign this." : who ? `The ${who} did not sign this.` : "That signature does not fit.",
  BadReceipt: ([why]) => `This receipt does not count: ${why}.`,
  BadTerms: ([what]) => `These terms are not allowed: ${what}.`,
  NotOnRoute: () => "That person is not on the route the seller agreed to.",
  BondTooLow: () => "There is not enough free money in that bond.",
  TooEarly: () => "It is too early for that.",
  TooLate: () => "The deadline has passed.",
  WrongState: () => "The order is not at that stage.",
  NotAllowed: () => "The contract does not allow that.",
  StakeTooLow: () => "The carrier has to put in more of their own first.",
  LossesFirst: () => "This carrier owes the backers more than there is, so nobody new can join.",
};

/** Whether an error is about the way to the chain: `gone` if nothing came back, `busy` if a node could not answer. */
export function lineOf(e: unknown): "gone" | "busy" | null {
  if (!(e instanceof BaseError)) return null;
  const http = e.walk((x) => x instanceof HttpRequestError) as HttpRequestError | null;
  if (http) return http.status ? "busy" : "gone";
  const slow = [TimeoutError, LimitExceededRpcError, WaitForTransactionReceiptTimeoutError];
  return e.walk((x) => slow.some((kind) => x instanceof kind)) ? "busy" : null;
}

/** Turns a revert, or a bad line, into a sentence. */
export function explain(e: unknown): string {
  if (e instanceof BaseError) {
    const reverted = e.walk((x) => x instanceof ContractFunctionRevertedError) as ContractFunctionRevertedError | null;
    if (reverted?.data) return sentence(reverted.data.errorName, reverted.data.args ?? []);
    const withData = e.walk((x) => typeof (x as { data?: unknown }).data === "string") as { data?: Hex } | null;
    if (withData?.data && withData.data.length >= 10) return explainData(withData.data);
    const line = lineOf(e);
    if (line) return line === "gone" ? "No answer. Check your internet and try again." : "The blockchain does not answer yet.";
    return e.shortMessage;
  }
  return e instanceof Error ? e.message : String(e);
}

export function explainData(data: Hex): string {
  try {
    const d = decodeErrorResult({ abi: [...batonAbi, ...poolAbi, ...testRupeeAbi, ...batchAbi], data });
    return sentence(d.errorName, (d.args ?? []) as readonly unknown[]);
  } catch {
    return "The contract refused.";
  }
}

const sentence = (name: string, args: readonly unknown[]) =>
  name === "Error" ? `${args[0]}.` : (said[name]?.(args) ?? `The contract refused (${name}).`);
