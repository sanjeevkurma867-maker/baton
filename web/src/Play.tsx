import { useState } from "react";
import type { Chain } from "../../shared/chain.ts";
import { Front } from "./Front.tsx";
import { Stage } from "./Stage.tsx";
import { stories } from "./story/stories.ts";

/** Every story has its own address, so a link can open it and the back button leaves it. */
export function Play({ chain, id }: { chain: Chain; id?: string }) {
  const [n, setN] = useState(0);
  const story = stories.find((s) => s.id === id);
  const again = () => {
    setN(n + 1);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  return story
    ? <Stage key={`${story.id} ${n}`} chain={chain} story={story} again={again} leave={() => { location.hash = "#/"; }} />
    : <Front net={chain.net} />;
}
