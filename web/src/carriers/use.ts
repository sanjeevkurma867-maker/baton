// What the chain says about one carrier, read again every few seconds.
import { useCallback, useEffect, useState } from "react";
import { isAddress, type Address } from "viem";
import { explain, type Account, type Chain, type Pool } from "../../../shared/chain.ts";
import type { Call } from "../../../shared/protocol.ts";
import { relay, where } from "../api.ts";
import type { Line } from "../words.ts";

/** For somebody who typed something else. */
export const ADDRESS: Line = ["An address begins with {start}, and 40 letters and numbers follow.", { start: "0x" }];

export type Carrier = {
  who: Address; account: Account; pool: Pool | null;
  /** What this device's owner has behind the carrier. */
  part: Awaited<ReturnType<Chain["part"]>> | null;
  /** When it was read, on this device's clock and on the chain's. */
  read: number; now: number;
};

async function look(chain: Chain, who: Address, me?: Address): Promise<Carrier> {
  const [account, pool, now] = await Promise.all([chain.account(who), chain.pool(who), chain.now()]);
  return { who, account, pool, part: pool && me ? await chain.part(who, me) : null, read: Date.now(), now };
}

/** `lost` says why nothing has come back so far. */
export function useCarrier(chain: Chain, who: string, me?: Address) {
  const [carrier, setCarrier] = useState<Carrier | null>(null);
  const [lost, setLost] = useState<string | null>(null);
  const again = useCallback(async () => {
    if (isAddress(who)) setCarrier(await look(chain, who, me));
    setLost(null);
  }, [chain, who, me]);
  useEffect(() => {
    let live = true;
    const pace = chain.net.chainId === 31337 ? 1500 : 5000;
    void (async () => {
      for (; live; await new Promise((r) => setTimeout(r, pace))) {
        if (!document.hidden) await again().catch((e) => live && setLost(explain(e)));
      }
    })();
    return () => { live = false; };
  }, [again, chain]);
  return { carrier, again, lost };
}

/** The chain's time, counted on from when it was last read. */
export const timeOf = ({ now, read }: Carrier) => now + (Date.now() - read) / 1000;

/** Sends signed calls and waits until they have happened. */
export const settle = async (chain: Chain, list: Call[]) => void (await chain.receipt(await relay(list)));

/** Where other phones find this site, or null when they cannot. They cannot open "localhost", so they need this
 *  computer's address on the Wi-Fi. People carry a laptop to another network, so this keeps asking. */
export function useOrigin(): string | null {
  const [origin, setOrigin] = useState<string | null>(location.origin);
  useEffect(() => {
    if (!/^(localhost|127\.)/.test(location.hostname)) return;
    const look = () => void where().then(setOrigin, () => {});
    look();
    const timer = setInterval(look, 5_000);
    addEventListener("online", look);
    return () => {
      clearInterval(timer);
      removeEventListener("online", look);
    };
  }, []);
  return origin;
}

export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
/** The link that asks somebody to stand behind a carrier. A name in it goes from person to person. */
export const invitation = (origin: string, pool: Address, name = "") =>
  `${origin}/#/back/${pool}${name.trim() ? `/${encodeURIComponent(name.trim())}` : ""}`;
