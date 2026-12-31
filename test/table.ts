// A table with five separate devices, each with its own keys, its own copy of the room and its own
// internet connection.
import assert from "node:assert/strict";
import { type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import type { Chain } from "../shared/chain.ts";
import { forPool, type Signer } from "../shared/passkey.ts";
import { CONTENTS, pack, unpack, type Call } from "../shared/protocol.ts";
import { NoRelay } from "../web/src/api.ts";
import { Host } from "../web/src/phones/host.ts";
import { lockFor, newSecret } from "../web/src/phones/lock.ts";
import { Player, todo, type Lent, type Seal } from "../web/src/phones/player.ts";
import { newSeed, Room, ROLES, sealFrom, type Mail, type Message, type Saved } from "../web/src/phones/room.ts";
import { Reel } from "../web/src/phones/slip.ts";
import type { Place } from "../web/src/story/world.ts";
import { setup } from "./setup.ts";

export let env: Awaited<ReturnType<typeof setup>>;
export const begin = async (port: number) => { env = await setup(port); };

export const person = () => privateKeyToAccount(generatePrivateKey());
export const PHOTO = Buffer.from([0xff, 0xd8, 0xff, ...Array.from({ length: 400 }, (_, i) => i % 251)]).toString("base64");

/** One device's connection. Switched off, it reaches neither the mailbox nor the chain nor the relay. */
export class Line {
  on = true;
  private check() { if (!this.on) throw new NoRelay(); }
  mail = (real: Mail): Mail => ({
    say: async (kind, body) => { this.check(); return real.say(kind, body); },
    listen: async (after, signal) => { this.check(); return real.listen(after, signal); },
  });
  relay = async (list: Call[]): Promise<Hex> => { this.check(); return env.relay(list); };
  chain = (real: Chain): Chain => new Proxy(real, {
    get: (chain, name) => {
      const v = Reflect.get(chain, name) as unknown;
      return typeof v !== "function" ? v : async (...a: unknown[]) => { this.check(); return (v as (...a: unknown[]) => unknown).apply(chain, a); };
    },
  });
}

export const thousands = (list: bigint[]) => list.map((n) => Number(n / 1_000_000n));

/** Whom the others see when a carrier has people behind them. */
export const face = (who: Signer | Lent): Signer => ("rent" in who ? forPool(env.net.pools, who.self, who.rent) : who);

export async function table(own: Partial<Record<Place, Signer | Lent>> = {}, { cash = false } = {}) {
  const { id } = (await (await fetch(`${env.url}/api/rooms`, { method: "POST" })).json()) as { id: string };
  const at = `${env.url}/api/rooms/${id}`;
  const mail: Mail = {
    say: (kind, body) => fetch(at, { method: "POST", body: JSON.stringify({ kind, body }) }),
    listen: async (after) => ((await (await fetch(`${at}?after=${after}`)).json()) as { messages: Message[] }).messages,
  };
  const lock = lockFor(id, newSecret());
  const lines = Object.fromEntries(ROLES.map((r) => [r, new Line()])) as Record<Place, Line>;
  const device = (line = new Line()) => new Room(line.chain(env.chain), line.mail(mail), line.relay, lock);
  const rooms: Room[] = [];
  const host = new Host(device(), person(), [person(), person(), person()]);
  rooms.push(host.room);
  const cast = Object.fromEntries(ROLES.map((r) => {
    const who = own[r] ?? person();
    const p = new Player(device(lines[r]), r, face(who), !!own[r], "rent" in who ? who : undefined);
    rooms.push(p.room);
    return [r, p];
  })) as Record<Place, Player>;
  /** Every device that has internet reads its mail and looks at the chain. */
  const sync = async () => {
    const news = await mail.listen(0, undefined as never);
    await Promise.all(rooms.map(async (r) => {
      const line = lines[ROLES.find((role) => cast[role].room === r)!];
      if (line && !line.on) return;
      await r.refresh(); // a receipt may not come from the future, so know the time first
      await r.catchUp(news);
      await r.refresh();
    }));
  };
  const seal: Seal = { key: sealFrom(newSeed()) };
  const backSeal: Seal = { key: sealFrom(newSeed()) };
  await host.open();
  for (const r of ROLES) await cast[r].join();
  await sync();

  const start = async () => {
    await cast.seller.sell({ product: "Phone, 128 GB, black", serial: "356938035643809", grams: 412, seal, minutes: 5, cash });
    await sync();
    await host.tick();
    await cast.warehouse.takeJob();
    await cast.courier.takeJob();
    await sync();
    await host.tick();
    await cast.buyer.pay();
    await sync();
  };
  const hand = async (from: Place, to: Place, by: Seal, contents: number = CONTENTS.notOpened, grams = 412, more: { jpeg?: string; notes?: boolean } = {}) => {
    const look = await cast[to].look(by);
    assert.ok(look.whole, "the seal answers with the right key");
    assert.ok(cast[to].weightFits(grams));
    await cast[to].receive(look, grams, contents, more);
    await sync();
    assert.ok(cast[from].room.offer, `the ${from}'s phone shows what the ${to} found`);
    await cast[from].give();
    await sync();
  };
  /** Closes the case that nobody answered, the way the computer on the table does. */
  const wait = async () => {
    await env.chain.until(host.room.onchain!.respondBy + 2);
    await sync();
    await host.tick();
    await sync();
  };
  const purse = async () => (await host.room.money())!;
  return { ...cast, cast, host, mail, lock, lines, sync, start, hand, wait, purse, seal, backSeal, rooms, device };
}
export type Table = Awaited<ReturnType<typeof table>>;

/** A phone that has only what it kept, and a mailbox that is gone. */
export async function alone(t: Table, saved: Saved, relay = env.relay) {
  const gone = () => Promise.reject(new Error("That room has closed."));
  const room = new Room(env.chain, { say: gone, listen: gone }, relay, t.lock);
  await room.restore(unpack<Saved>(pack(saved))); // the way a phone stores it
  return room;
}

/** Looks at the moving code on another phone, starting somewhere in the middle. */
export function scan(who: Player, code: string[]): Promise<"offer" | "receipt"> {
  const reel = new Reel();
  let all: Uint8Array | null = null;
  for (let i = code.length >> 1; !all; i++) all = reel.add(code[i % code.length]);
  return who.room.readCode(all);
}

/** The two phones look at each other's codes: first the receiver's, then the giver's. */
export async function byCode(t: Table, from: Place, to: Place, by: Seal, contents: number = CONTENTS.notOpened, grams = 412, notes = false): Promise<string[][]> {
  const [giver, taker] = [t.cast[from], t.cast[to]];
  // The giver's last receipt says who has the box and which way it goes. A seller's first code is empty.
  assert.equal(await scan(taker, giver.room.codeFor(from)!), "receipt");
  const look = await taker.look(by);
  assert.ok(look.whole);
  await taker.receive(look, grams, contents, { notes });
  const offer = taker.room.codeFor(to)!;
  assert.equal(await scan(giver, offer), "offer");
  assert.equal(todo(giver).kind, "give");
  await giver.give();
  const receipt = giver.room.codeFor(from)!;
  assert.equal(await scan(taker, receipt), "receipt");
  assert.equal(taker.room.holder, to);
  assert.equal(giver.room.holder, to);
  return [offer, receipt];
}
export const cutOff = (t: Table) => {
  for (const r of ROLES) {
    t.lines[r].on = false;
    t.cast[r].room.reach(false);
  }
};
/** Internet comes back, and every phone tells the others and the contract what it kept. */
export const comeBack = async (t: Table, who: Place[] = ROLES) => {
  for (const r of who) {
    t.lines[r].on = true;
    t.cast[r].room.reach(true);
    t.cast[r].room.patience = -5;
  }
  for (let i = 0; i < 4; i++) {
    for (const r of who) await t.cast[r].room.tend();
    await t.sync();
  }
};
