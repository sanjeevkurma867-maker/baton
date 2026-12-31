// Is the blockchain there right now? One place asks, and every page can tell people.
import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { Chain } from "../../shared/chain.ts";

export type Live = {
  /** `slow` means the last question took long, `lost` that nothing has come back for a while. */
  state: "asking" | "live" | "slow" | "lost";
  block: number | null;
  /** When the last answer came, on this device's clock. */
  heard: number;
  again: () => void;
};
const Now = createContext<Live>({ state: "asking", block: null, heard: 0, again: () => {} });
export const useLive = () => use(Now);

/** A phone in a pocket does not need to know, so it only asks while somebody looks. */
export function LiveChain({ chain, children }: { chain: Chain | null; children: ReactNode }) {
  const [live, setLive] = useState<Omit<Live, "again">>({ state: "asking", block: null, heard: 0 });
  const wake = useRef(() => {});
  useEffect(() => {
    if (!chain) return;
    let [on, timer, failed] = [true, 0, 0];
    const pace = chain.net.chainId === 31337 ? 3_000 : 8_000;
    const look = async () => {
      clearTimeout(timer);
      const began = Date.now();
      try {
        const n = await chain.head();
        if (!on) return;
        failed = 0;
        setLive({ state: Date.now() - began > 4_000 ? "slow" : "live", block: n, heard: Date.now() });
      } catch {
        if (!on) return;
        failed++;
        // One lost question is nothing to worry anybody about.
        setLive((l) => ({ ...l, state: failed > 1 || !navigator.onLine ? "lost" : "slow" }));
      }
      if (on && !document.hidden) timer = setTimeout(look, failed ? 2_000 : pace) as unknown as number;
    };
    const seen = () => { if (!document.hidden) void look(); };
    // A phone that changes from Wi-Fi to mobile data is offline for a moment. So this asks first, and only then says so.
    const gone = () => {
      clearTimeout(timer);
      timer = setTimeout(look, 1_200) as unknown as number;
    };
    wake.current = () => void look();
    void look();
    document.addEventListener("visibilitychange", seen);
    window.addEventListener("online", seen);
    window.addEventListener("offline", gone);
    return () => {
      on = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", seen);
      window.removeEventListener("online", seen);
      window.removeEventListener("offline", gone);
    };
  }, [chain]);
  const again = useCallback(() => wake.current(), []);
  return <Now value={{ ...live, again }}>{children}</Now>;
}
