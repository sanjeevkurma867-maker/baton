import { useEffect, useState, useSyncExternalStore } from "react";
import type { Chain } from "../../../shared/chain.ts";
import { relay, rooms } from "../api.ts";
import { readCase, type Loaded } from "../verdict.ts";
import { lockFor } from "./lock.ts";
import { Room } from "./room.ts";

export const useRoom = (room: Room) => useSyncExternalStore(room.subscribe, room.snapshot);

export function openRoom(chain: Chain, link: string) {
  const [id, secret = ""] = link.split(".");
  return new Room(chain, {
    say: (kind, body) => rooms.say(id, kind, body),
    listen: (after, signal) => rooms.listen(id, after, signal),
  }, relay, lockFor(id, secret));
}

/** Countdowns should move every second, even when nothing else changes. */
export function useSeconds() {
  const [, beat] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => beat((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, []);
}

/** Once an order is closed, what the chain says about it. On a bad connection the first try may well fail. */
export function useVerdict({ chain, id, openBlock, onchain }: Room): Loaded | null {
  const [end, setEnd] = useState<Loaded | null>(null);
  const closed = onchain?.state === "Closed";
  useEffect(() => {
    if (!closed || !id) return;
    let live = true;
    void (async () => {
      for (; live; await new Promise((r) => setTimeout(r, 2_000))) {
        const read = await readCase(chain, id, openBlock || chain.net.deployBlock).catch(() => null);
        if (read && live) return setEnd(read);
      }
    })();
    return () => { live = false; };
  }, [chain, id, openBlock, closed]);
  return end;
}
