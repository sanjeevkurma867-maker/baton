// The relay. It pays gas and carries messages between phones. It decides nothing: every call it
// forwards is already signed by the people involved, and the contract checks those signatures.
// If this server lied or vanished, anyone could send the same signed messages themselves.
import { Hono, type Context } from "hono";
import { BaseError, decodeFunctionData, isAddressEqual, keccak256, toFunctionSelector, type Address, type Hex, type LocalAccount } from "viem";
import { batonAbi, passkeysAbi, poolAbi, poolsAbi } from "../shared/abi.ts";
import { Chain, explain, lineOf } from "../shared/chain.ts";
import { poolOf } from "../shared/passkey.ts";
import {
  answerCase, asOne, orderId, unpack, validReceipt, type Call, type Net, type Receipt, type Terms,
} from "../shared/protocol.ts";

const RELAYED = [
  "open", "cancel", "confirmDelivery", "advance", "finalize", "collectReturn", "confirmReturn", "openCase", "pass",
  "reportWrongContents", "claimToPanel", "escalate", "vote", "expire", "addBond", "withdrawBond", "addDevice", "revokeDevice",
];
const POOL_RELAYED = ["back", "stake", "leave", "takeOut", "unstake", "tidy"];
const selectors = (abi: readonly { type: string; name?: string }[], names: string[]) => new Set(
  abi.filter((x) => x.type === "function" && names.includes(x.name!)).map((x) => toFunctionSelector(x as never)),
);
const batonSelectors = selectors(batonAbi, RELAYED);
const poolSelectors = selectors(poolAbi, POOL_RELAYED);
const mintSelector = toFunctionSelector("mint(address,uint256)");
const [walletSelector] = selectors(passkeysAbi, ["create"]);
const [startSelector] = selectors(poolsAbi, ["start"]);

const MAX_CALLS = 12;
const MAX_GAS = 4_000_000n;
const MAX_BODY = 64 * 1024;
const MAX_ROOMS = 150;
const MAX_MESSAGES = 200;
const MAX_ROOM_BYTES = 1024 * 1024;
const ROOM_LIFE = 24 * 3600_000;

type Message = { n: number; kind: string; body: string };
type Room = {
  messages: Message[]; bytes: number; born: number; waiting: Set<() => void>; busy: boolean;
  /** When the watchtower next needs to look at this order. */
  look: number;
};

/** Allows `limit` actions per visitor in each window. */
class Limiter {
  private seen = new Map<string, { n: number; until: number }>();
  private limit: number;
  private window: number;
  constructor(limit: number, window: number) {
    this.limit = limit;
    this.window = window;
  }
  take(who: string): boolean {
    const now = Date.now();
    if (this.seen.size > 10_000) for (const [k, v] of this.seen) if (v.until < now) this.seen.delete(k);
    const mine = this.seen.get(who);
    if (!mine || mine.until < now) {
      this.seen.set(who, { n: 1, until: now + this.window });
      return true;
    }
    return ++mine.n <= this.limit;
  }
}

class Refused extends Error {}

export type Options = { net: Net; publicNet: Net; relayer: LocalAccount; log?: (line: string) => void };

export function createApp({ net, publicNet, relayer, log = console.log }: Options) {
  const app = new Hono();
  const chain = new Chain(net);
  const rooms = new Map<string, Room>();
  const perVisitor = new Limiter(300, 10 * 60_000);
  const perDay = new Limiter(5_000, 24 * 3600_000);
  const roomLimit = new Limiter(30, 10 * 60_000);

  const shared = net.chainId !== 31337;
  let lastSent = 0;

  // One transaction at a time, so two requests never pick the same number.
  let queue: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(job: () => Promise<T>): Promise<T> => {
    const mine = queue.then(job, job);
    queue = mine.catch(() => {});
    return mine;
  };

  /** Whether an address is a pool that our own factory made. Each one has to be asked about only once. */
  const known = new Set<string>();
  async function isPool(to: Address): Promise<boolean> {
    if (known.has(to.toLowerCase())) return true;
    const yes = await chain.client.readContract({ address: net.pools, abi: poolsAbi, functionName: "isPool", args: [to] });
    if (yes) known.add(to.toLowerCase());
    return yes;
  }

  /** A pool can get its first money in the transaction that makes it, because its address is known before. */
  function expect({ to, data }: { to?: unknown; data?: unknown }) {
    if (typeof to !== "string" || typeof data !== "string" || to.toLowerCase() !== net.pools.toLowerCase()) return;
    try {
      const { args } = decodeFunctionData({ abi: poolsAbi, data: data as Hex });
      const [carrier, rent] = args as unknown as [Address, bigint];
      if (data.startsWith(startSelector)) known.add(poolOf(net.pools, carrier, Number(rent)).toLowerCase());
    } catch {
      // Not a call we know. The check below refuses it.
    }
  }

  async function check(list: unknown): Promise<Call[]> {
    if (!Array.isArray(list) || !list.length || list.length > MAX_CALLS) throw new Refused("Send between 1 and 12 calls.");
    for (const c of list) if (c) expect(c);
    return Promise.all(list.map(async (c: { to?: unknown; data?: unknown }) => {
      const { to, data } = c ?? {};
      if (typeof to !== "string" || !/^0x[0-9a-fA-F]{40}$/.test(to)) throw new Refused("Bad address.");
      if (typeof data !== "string" || !/^0x([0-9a-fA-F]{2}){4,}$/.test(data)) throw new Refused("Bad call data.");
      const selector = data.slice(0, 10).toLowerCase() as Hex;
      const allowed =
        (isAddressEqual(to as Address, net.baton) && batonSelectors.has(selector)) ||
        (isAddressEqual(to as Address, net.token) && selector === mintSelector) ||
        (isAddressEqual(to as Address, net.passkeys) && selector === walletSelector) ||
        (isAddressEqual(to as Address, net.pools) && selector === startSelector) ||
        (poolSelectors.has(selector) && (await isPool(to as Address)));
      if (!allowed) throw new Refused("The relay only forwards signed Baton actions.");
      return { to: to as Address, data: data as Hex };
    }));
  }

  /** What a call will use, or the contract's reason to refuse it. */
  async function gasFor(one: Call): Promise<bigint> {
    // Public nodes sit behind a balancer, and one can be a block behind what was sent a moment ago.
    const until = shared ? lastSent + 8_000 : 0;
    for (;;) {
      try {
        return await chain.client.estimateGas({ account: relayer.address, ...one });
      } catch (e) {
        if (lineOf(e)) throw e; // our own way to the chain, which says nothing about the call
        if (Date.now() > until) throw new Refused(explain(e));
        await new Promise((r) => setTimeout(r, 1_000));
      }
    }
  }

  /** The most we would pay for gas. It costs what the block asks for, so this leaves room for a busy minute. */
  let price: { at: number; most: Promise<{ maxFeePerGas: bigint; maxPriorityFeePerGas: bigint }> } | undefined;
  function fees() {
    if (!price || Date.now() - price.at > 10_000) {
      const most = chain.client.estimateFeesPerGas().then(({ maxFeePerGas, maxPriorityFeePerGas }) =>
        ({ maxFeePerGas: maxFeePerGas * 4n, maxPriorityFeePerGas }));
      price = { at: Date.now(), most };
      most.catch(() => { price = undefined; });
    }
    return price.most;
  }

  // Our transactions are numbered, and a missing number holds up all that follow. So every now and then the chain
  // says which number it is waiting for. If we have only just used that one, the chain has not seen it yet. If that
  // was long ago, or never, something got lost on the way or came from somewhere else, and we go on from there.
  const used = new Map<number, number>();
  let [number, asked] = [0, 0];
  const count = () => chain.client.getTransactionCount({ address: relayer.address, blockTag: "pending" });

  async function send(list: Call[]): Promise<Hex> {
    const one = asOne(net, list);
    // Everybody's calls are tried at the same time. Only the sending has to wait for its turn.
    const [gas, most] = await Promise.all([gasFor(one), fees()]);
    if (gas > MAX_GAS) throw new Refused("That would use too much gas.");
    return inTurn(async () => {
      if (Date.now() - asked > 20_000) {
        const waitsFor = await count();
        asked = Date.now();
        if (asked - (used.get(waitsFor) ?? 0) > 20_000) number = waitsFor;
      }
      for (let tries = 1; ; tries++) {
        const raw = await relayer.signTransaction({
          ...one, ...most, type: "eip1559", chainId: net.chainId, gas: (gas * 13n) / 10n, nonce: number,
        });
        const hash = keccak256(raw);
        try {
          await chain.client.sendRawTransaction({ serializedTransaction: raw });
        } catch (e) {
          const why = e instanceof BaseError ? e.details : "";
          const taken = /nonce too low|underpriced/i.test(why);
          // The first node may have passed it on before it fell silent, and then the second one knows it already.
          const there = /already (known|imported)/i.test(why)
            || (taken && await chain.client.getTransaction({ hash }).then(() => true, () => false));
          if (!there && (!taken || tries === 3)) throw e;
          if (!there) {
            number = Math.max(number + 1, await count());
            continue;
          }
        }
        lastSent = Date.now();
        used.set(number++, lastSent);
        return hash;
      }
    });
  }

  const visitor = (c: Context) =>
    c.req.header("x-forwarded-for")?.split(",")[0].trim() ||
    (c.env as { incoming?: { socket?: { remoteAddress?: string } } })?.incoming?.socket?.remoteAddress ||
    "unknown";

  app.onError((e, c) => {
    if (e instanceof Refused) return c.json({ error: e.message }, 400);
    log(`error ${c.req.method} ${c.req.path}: ${e.message.split("\n")[0]}`);
    return c.json({ error: "The relay could not do that just now. Please try again." }, 500);
  });

  app.use("/api/*", async (c, next) => {
    if (Number(c.req.header("content-length") ?? 0) > MAX_BODY) return c.json({ error: "Too large." }, 413);
    await next();
    c.header("Cache-Control", "no-store");
  });

  app.get("/api/config", (c) => c.json(publicNet));

  app.get("/api/health", async (c) => {
    const [balance, block] = await Promise.all([
      chain.client.getBalance({ address: relayer.address }), chain.client.getBlockNumber(),
    ]);
    return c.json({ relayer: relayer.address, balanceWei: balance.toString(), block: Number(block), rooms: rooms.size });
  });

  app.post("/api/relay", async (c) => {
    if (!perVisitor.take(visitor(c)) || !perDay.take("everyone")) {
      return c.json({ error: "Too many requests. Please wait a few minutes." }, 429);
    }
    const body = await c.req.text();
    if (body.length > MAX_BODY) return c.json({ error: "Too large." }, 413);
    let parsed: { calls?: unknown };
    try {
      parsed = JSON.parse(body);
    } catch {
      throw new Refused("Bad JSON.");
    }
    return c.json({ hash: await send(await check(parsed.calls)) });
  });

  // ── Rooms: a mailbox for phones that are handing a parcel to each other ──

  const add = (room: Room, kind: string, body: string) => {
    room.messages.push({ n: room.messages.length + 1, kind, body });
    room.bytes += body.length;
    for (const wake of room.waiting) wake();
  };

  app.post("/api/rooms", (c) => {
    if (!roomLimit.take(visitor(c))) return c.json({ error: "Too many rooms. Please wait a few minutes." }, 429);
    const now = Date.now();
    for (const [id, room] of rooms) if (now - room.born > ROOM_LIFE) rooms.delete(id);
    if (rooms.size >= MAX_ROOMS) return c.json({ error: "The relay is full. Please try later." }, 503);
    const id = Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("");
    rooms.set(id, { messages: [], bytes: 0, born: now, waiting: new Set(), busy: false, look: 0 });
    return c.json({ id });
  });

  app.post("/api/rooms/:id", async (c) => {
    const room = rooms.get(c.req.param("id"));
    if (!room) return c.json({ error: "That room has closed." }, 404);
    if (room.messages.length >= MAX_MESSAGES) return c.json({ error: "That room is full." }, 409);
    const text = await c.req.text();
    if (text.length > MAX_BODY) return c.json({ error: "Too large." }, 413);
    let m: { kind?: unknown; body?: unknown };
    try {
      m = JSON.parse(text);
    } catch {
      throw new Refused("Bad JSON.");
    }
    if (typeof m.kind !== "string" || m.kind.length > 20 || typeof m.body !== "string") throw new Refused("Bad message.");
    if (room.bytes + m.body.length > MAX_ROOM_BYTES) return c.json({ error: "That room is full." }, 409);
    add(room, m.kind, m.body);
    return c.json({ n: room.messages.length });
  });

  app.get("/api/rooms/:id", async (c) => {
    const room = rooms.get(c.req.param("id"));
    if (!room) return c.json({ error: "That room has closed." }, 404);
    const after = Math.max(0, Number(c.req.query("after") ?? 0) || 0);
    if (room.messages.length <= after && c.req.query("wait")) {
      // Hold the request open until something arrives, so phones update at once.
      await new Promise<void>((done) => {
        const end = () => {
          clearTimeout(timer);
          room.waiting.delete(end);
          done();
        };
        const timer = setTimeout(end, 20_000);
        timer.unref(); // a server that is stopping need not wait for this
        room.waiting.add(end);
      });
    }
    return c.json({ messages: room.messages.slice(after) });
  });

  /** Seconds until an order could next need an answer. A public node should not be asked for nothing. */
  function rest(o: Awaited<ReturnType<typeof chain.order>>, t: Terms, now: number): number {
    if (o.state === "Closed") return Infinity;
    if (o.stage === "Baton") return 0;
    if (o.stage === "Panel") return 60;
    if (o.state === "Delivered") return now > o.until ? 120 : 10;
    const due = o.state === "Returning" ? o.until : t.deliverBy;
    if (now > due) return o.state === "None" ? Infinity : now > due + 3600 ? 300 : 3;
    return Math.min(due - now, o.state === "None" ? 20 : 600);
  }

  /**
   * The watchtower. When a case opens, it presents the receipts people shared in the room, so a
   * carrier whose phone is off is not blamed for silence. It can repeat a receipt, never make one.
   */
  async function watch(everything = false) {
    for (const [id, room] of rooms) {
      if (room.busy || Date.now() - room.born > ROOM_LIFE || (!everything && Date.now() < room.look)) continue;
      const terms = room.messages.findLast((m) => m.kind === "terms");
      if (!terms) continue;
      room.busy = true;
      try {
        const t = unpack<{ terms: Terms }>(terms.body).terms;
        const [o, now] = await Promise.all([chain.order(t), chain.now()]);
        room.look = Date.now() + rest(o, t, now) * 1000;
        if (o.stage !== "Baton") continue;
        const seal = o.state === "Open" ? t.seal : o.returnSeal;
        const receipts: Receipt[] = [];
        for (const m of room.messages) {
          // Anyone in the room can post anything, so one bad receipt must not hide the good ones.
          if (m.kind !== "receipt") continue;
          const x = await Promise.resolve(m.body).then(unpack<Receipt>).catch(() => null);
          if (x?.h && x.h.order === orderId(net, t) && (await validReceipt(net, x, seal))) receipts.push(x);
        }
        const answer = answerCase(net, t, o, receipts);
        if (!answer) continue;
        const hash = await send(await check([answer.call]));
        log(`watchtower answered for order ${orderId(net, t).slice(0, 10)} in room ${id}: ${hash}`);
        add(room, "watchtower", JSON.stringify({ hash, count: answer.shown }));
        await chain.receipt(hash);
      } catch (e) {
        if (!(e instanceof Refused)) log(`watchtower: ${(e as Error).message.split("\n")[0]}`);
      } finally {
        room.busy = false;
      }
    }
  }

  return { app, watch, chain, relayer };
}
