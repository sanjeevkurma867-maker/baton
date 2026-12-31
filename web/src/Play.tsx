import { useState } from "react";
import type { Chain } from "../../shared/chain.ts";
import { Front } from "./Front.tsx";
import { Stage } from "./Stage.tsx";
import type { Story } from "./story/stories.ts";

export function Play({ chain }: { chain: Chain }) {
  const [run, setRun] = useState<{ story: Story; n: number } | null>(null);
  const start = (story: Story) => {
    setRun({ story, n: (run?.n ?? 0) + 1 });
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  return run
    ? <Stage key={run.n} chain={chain} story={run.story} again={() => start(run.story)} leave={() => setRun(null)} />
    : <Front chain={chain} pick={start} />;
}
