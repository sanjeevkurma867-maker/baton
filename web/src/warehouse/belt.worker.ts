// Packs boxes and runs the belt away from the page, which stays quick while this works.
import { dice } from "../../../shared/seal/draw.ts";
import type { Gray } from "../../../shared/seal/find.ts";
import { pack, portrait, run, type Look, type Packed, type Size } from "./belt.ts";

export type Ask = { pack: number } | { boxes: { size: Size; packed: Packed }[]; opened: number } | { more: number };
export type Answer = { n: number; packed: Packed; small: Gray } | { look: Look } | { over: true };

const here = self as unknown as { postMessage(a: Answer, give?: Transferable[]): void; onmessage: ((e: MessageEvent<Ask>) => void) | null };
const r = dice(crypto.getRandomValues(new Uint32Array(1))[0]);
let belt: Generator<Look> | null = null, wanted = 0;

here.onmessage = ({ data }) => {
  if ("pack" in data) {
    const packed = pack(r), small = portrait(r, packed);
    return here.postMessage({ n: data.pack, packed, small }, [small.data.buffer as ArrayBuffer]);
  }
  if ("boxes" in data) belt = run(r, data.boxes, data.opened);
  else wanted += data.more;
  // It draws as many pictures as the page has asked for, and then waits. Otherwise a slow page would drown in them.
  for (; belt && wanted > 0; wanted--) {
    const { value, done } = belt.next();
    if (done) {
      belt = null;
      return here.postMessage({ over: true });
    }
    here.postMessage({ look: value }, [value.img.data.buffer as ArrayBuffer]);
  }
};
