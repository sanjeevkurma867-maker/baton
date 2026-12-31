import type { Hex } from "viem";
import type { Call, Net } from "../../shared/protocol.ts";
import type { Sentence } from "./words.ts";

/** The relay could not be reached, or it would not serve anyone. The contract is still there. */
export class NoRelay extends Error {
  constructor(text: string = "No answer. Check your internet and try again." satisfies Sentence) { super(text); }
}

/** A phone with one bar of signal can wait forever, so every question has a time limit. */
const limit = (seconds: number, stop?: AbortSignal | null): AbortSignal => {
  const late = AbortSignal.timeout(seconds * 1000);
  return stop ? AbortSignal.any?.([stop, late]) ?? stop : late;
};

async function ask<T>(path: string, init: RequestInit = {}, seconds = 8): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { ...init, signal: limit(seconds, init.signal) });
  } catch {
    throw new NoRelay();
  }
  const body = (await res.json().catch(() => ({ error: "The relay sent an answer we could not read." }))) as T & { error?: string };
  if (!res.ok) throw new (res.status >= 429 ? NoRelay : Error)(body.error ?? "The relay could not do that.");
  return body;
}

const post = <T>(path: string, body?: unknown, seconds?: number) => ask<T>(path, {
  method: "POST", headers: { "content-type": "application/json" }, body: body === undefined ? "" : JSON.stringify(body),
}, seconds);

export const getNet = () => ask<Net>("/api/config");

type Send = (calls: Call[]) => Promise<Hex>;
let own: Send | null = null;
/** From now on this device sends its own transactions. */
export const sendWith = (send: Send) => { own = send; };
/** The relay pays the gas, and that is all it adds. Every call is already signed. */
export const relay: Send = async (calls) => own ? own(calls) : (await post<{ hash: Hex }>("/api/relay", { calls }, 30)).hash;

/** This computer's address on the Wi-Fi, when the relay runs on it. */
export const where = async () => (await ask<{ url: string | null }>("/api/where")).url;

export type Message = { n: number; kind: string; body: string };
export const rooms = {
  create: async () => (await post<{ id: string }>("/api/rooms")).id,
  say: (id: string, kind: string, body: string) => post<{ n: number }>(`/api/rooms/${id}`, { kind, body }),
  /** The relay holds this question open for up to twenty seconds, until there is something to say. */
  listen: async (id: string, after: number, signal: AbortSignal) =>
    (await ask<{ messages: Message[] }>(`/api/rooms/${id}?after=${after}&wait=1`, { signal }, 28)).messages,
};
