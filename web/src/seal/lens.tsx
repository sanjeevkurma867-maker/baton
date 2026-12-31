// A phone's camera over a seal the computer drew. Only the pictures are drawn. The code that reads
// them is the code that runs on the phones.
import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { privateKeyToAccount } from "viem/accounts";
import { after, dice, draw, photograph, scatter, sweep, type Grain, type Label, type Trick } from "../../../shared/seal/draw.ts";
import type { Gray } from "../../../shared/seal/find.ts";
import type { Sealed } from "../../../shared/seal/seal.ts";
import { Session, type Sight, type Want } from "../../../shared/seal/session.ts";
import { Finder } from "./SealCamera.tsx";

// Every point of a drawn picture needs a few random numbers, so these are the quick kind. The key is not made from them.
const roll = dice(crypto.getRandomValues(new Uint32Array(1))[0]);
const SIZE = 480;
/** Slow enough to follow with the eye. */
const PACE = 130;

export type Drawn = { seeds: Grain[]; sealed: Sealed };
export const wantOf = ({ mark, key }: Sealed): Want => ({ mark, address: privateKeyToAccount(key).address });

export class Lens {
  img: Gray | null = null;
  sight: Sight | null = null;
  private turn = 0;
  private version = 0;
  private readonly listeners = new Set<() => void>();
  subscribe = (f: () => void) => {
    this.listeners.add(f);
    return () => { this.listeners.delete(f); };
  };
  snapshot = () => this.version;
  private show(img: Gray | null, sight: Sight | null) {
    [this.img, this.sight] = [img, sight];
    this.version++;
    for (const f of this.listeners) f();
  }

  /** Whoever waits for this camera then waits for ever, because nobody is there to look. */
  stop() { this.turn++; }

  private async watch(label: Label, want: Want[] | null): Promise<Sight> {
    const mine = ++this.turn;
    this.show(this.img, null);
    for (;;) {
      const session = new Session(want);
      for (const shot of sweep(roll, 0.15, 60)) {
        const began = performance.now();
        const img = photograph(label, { ...shot, width: SIZE, height: SIZE, all: true }, roll);
        const sight = session.add(img);
        this.show(img, sight);
        if (sight.step === "done" || sight.step === "stop") return sight;
        await new Promise((r) => setTimeout(r, Math.max(16, PACE - (performance.now() - began))));
        if (mine !== this.turn) return new Promise(() => {});
      }
    }
  }

  /** Scatters seeds and learns how they fell. If there are too few this time, it throws new ones. */
  async learn(): Promise<Drawn> {
    for (;;) {
      const seeds = scatter(roll, "mustard");
      const { sealed } = await this.watch(draw(seeds), null);
      if (sealed) return { seeds, sealed };
    }
  }

  /** Looks at a seal again after something happened to it. */
  read = ({ seeds, sealed }: Drawn, trick: Trick): Promise<Sight> => this.watch(after(roll, trick, seeds), [wantOf(sealed)]);
}

export const useLens = (lens: Lens) => useSyncExternalStore(lens.subscribe, lens.snapshot);

export function LensView({ lens }: { lens: Lens }) {
  const seen = useLens(lens);
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => { paint(canvas.current, lens.img); }, [lens, seen]);
  return (
    <Finder sight={lens.sight} size={SIZE}>
      <canvas ref={canvas} width={SIZE} height={SIZE} role="img" aria-label="A drawn seal under a phone camera" />
    </Finder>
  );
}

function paint(canvas: HTMLCanvasElement | null, picture: Gray | null) {
  const on = canvas?.getContext("2d");
  if (!on || !picture) return;
  const { data, width, height } = picture;
  const img = on.createImageData(width, height);
  for (let i = 0; i < data.length; i++) {
    // Paper and tape are never quite grey.
    img.data[4 * i] = Math.min(255, data[i] * 1.04 + 4);
    img.data[4 * i + 1] = data[i] * 0.99 + 2;
    img.data[4 * i + 2] = data[i] * 0.92;
    img.data[4 * i + 3] = 255;
  }
  on.putImageData(img, 0, 0);
}
