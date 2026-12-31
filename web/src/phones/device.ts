// What this device remembers: its keys, everything said at each table, and the photos it has seen.
import type { Address, Hex } from "viem";
import { pack, unpack } from "../../../shared/protocol.ts";
import type { Place } from "../story/world.ts";
import { LANGS, type Lang } from "../words.ts";
import type { Finger } from "./finger.ts";
import { hashOf, type Saved } from "./room.ts";

const read = <T>(key: string): T | null => {
  try {
    return unpack<T | null>(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
};
const write = (key: string, v: unknown) => {
  try {
    localStorage.setItem(key, pack(v));
  } catch {
    // Private windows may refuse storage. The page still works until it is closed.
  }
};

/** A key this page made, a key that only a fingerprint can use, or a wallet that holds its own. `rent` is
 *  there when a carrier works with other people's money behind them. */
export type Own = ({ way: "key"; secret: Hex } | ({ way: "finger" } & Finger) | { way: "wallet"; address: Address }) & { rent?: number };
export type Way = Own["way"];
export type Keys = Partial<Record<Place, Own>>;
export const loadKeys = (room: string) => read<Keys>(`baton:room:${room}`) ?? {};
export const saveKeys = (room: string, keys: Keys) => write(`baton:room:${room}`, keys);

/** Sellers and carriers keep their key, so their public record grows with every parcel. A buyer gets a
 *  new one for each order, so nobody can see that two orders belong to the same person. */
export async function ownFor(role: Place | "backer", way: Way, make: () => Promise<Own>): Promise<Own> {
  if (role === "buyer" || way === "wallet") return make();
  const own = kept()[`${role} ${way}`] ?? (await make());
  keepKey(role, own);
  return own;
}
const kept = () => read<Record<string, Own>>("baton:me") ?? {};
export const keptKeys = (): Own[] => Object.values(kept());
export const keepKey = (role: Place | "backer", own: Own) => write("baton:me", { ...kept(), [`${role} ${own.way}`]: own });
/** The key this device used before when it stood behind a carrier. */
export const backerKey = (): Own | null => {
  const keys = kept();
  return (["finger", "wallet", "key"] satisfies Way[]).map((w) => keys[`backer ${w}`]).find(Boolean) ?? null;
};
/** What somebody has put behind a carrier, to compare with what it is worth now. */
export const loadPut = (pool: Address): bigint => read<Record<Address, bigint>>("baton:put")?.[pool] ?? 0n;
export const savePut = (pool: Address, amount: bigint) => write("baton:put", { ...read<object>("baton:put"), [pool]: amount });

/** Names stay between people. They travel in a link, and the chain never sees them. */
const NAME = 24;
export const loadName = () => read<string>("baton:name") ?? "";
export const saveName = (name: string) => write("baton:name", name.slice(0, NAME));
export const nameOf = (who: Address): string | null => read<Record<Address, string>>("baton:names")?.[who.toLowerCase() as Address] ?? null;
export function learnName(who: Address, name: string) {
  const known = Object.entries(read<Record<string, string>>("baton:names") ?? {}).filter(([a]) => a !== who.toLowerCase()).slice(-40);
  write("baton:names", Object.fromEntries([...known, [who.toLowerCase(), name.trim().slice(0, NAME)]]));
}

/** Storage is small, so a device forgets the tables it has not used for the longest time. */
const TABLES = 8;
export const loadSaved = (room: string) => read<Saved>(`baton:saved:${room}`);
export function save(room: string, saved: Saved) {
  const [last, ...rest] = read<string[]>("baton:tables") ?? [];
  if (last !== room) {
    const all = [room, ...[last, ...rest].filter((r) => r && r !== room)];
    for (const old of all.splice(TABLES)) for (const what of ["saved", "room"]) localStorage.removeItem(`baton:${what}:${old}`);
    write("baton:tables", all);
  }
  write(`baton:saved:${room}`, saved);
}

/** What the seller has typed so far. The camera app opens a new page, and nobody should type it twice. */
export type Draft = { product: string; serial: string; grams: string; minutes: number; cash: boolean };
const EXAMPLE: Draft = { product: "Phone, 128 GB, black", serial: "356938035643809", grams: "412", minutes: 5, cash: false };
export const loadDraft = (): Draft => ({ ...EXAMPLE, ...read<Draft>("baton:draft") });
export const saveDraft = (d: Draft) => write("baton:draft", d);

export type Table = { room: string; secret: string; funder: Hex; panel: [Hex, Hex, Hex]; seals: [Hex, Hex] };
export const loadTable = () => {
  const t = read<Table>("baton:table");
  return t?.secret ? t : null;
};
/** What a phone needs to join: where the mailbox is, and the key to its messages. */
export const linkTo = (t: Table) => `${t.room}.${t.secret}`;
export const saveTable = (t: Table | null) => write("baton:table", t);

const album = "baton:photos";
type Album = [Hex, string][];
export const loadPhotos = (): Record<Hex, string> => Object.fromEntries(read<Album>(album) ?? []);
export function savePhotos(photos: Record<Hex, string>) {
  const old = read<Album>(album) ?? [];
  const fresh = (Object.entries(photos) as Album).filter(([hash]) => !old.some(([h]) => h === hash));
  // Keep the latest few.
  if (fresh.length) write(album, [...old, ...fresh].slice(-24));
}
/** Finds a photo by its hash and checks that it still matches. */
export function loadPhoto(hash: Hex): string | null {
  const url = loadPhotos()[hash];
  const jpeg = url?.split(",")[1];
  return url && jpeg && hashOf(jpeg) === hash ? url : null;
}

export const loadLang = (): Lang => {
  const known = (l?: string | null) => LANGS.find(([code]) => code === l?.slice(0, 2))?.[0];
  return known(read<string>("baton:lang")) ?? known(navigator.languages.find((l) => known(l))) ?? "en";
};
export const saveLang = (lang: Lang) => write("baton:lang", lang);
