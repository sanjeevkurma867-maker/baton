// The page's side of the belt. Helpers pack the boxes side by side, and then one of them sends what the camera sees.
import type { Gray } from "../../../shared/seal/find.ts";
import type { Answer, Ask } from "./belt.worker.ts";
import { CAMERA, type Look, type Packed, type Size } from "./belt.ts";

/** The page plays it this many times slower than the belt would run, or nobody could follow. */
export const SLOWER = 4;
/** Pictures that wait for their turn. Each of them is 216 kB. */
const AHEAD = 36;
/** So long the belt stands still when the camera has something to say, or a person, in seconds. */
const HOLD = { again: 1.1, why: 0.9, phone: 2.6 };

export type Seal = { packed: Packed; small: Gray };
export type Playing = {
  /** For every picture of the screen: what the camera sees, and how far the belt has moved, in millimetres. */
  frame: (look: Look, s: number) => void;
  /** Once for each thing the camera says. */
  says: (look: Look) => void;
};

export class Reel {
  readonly seals: (Seal | null)[];
  private readonly sizes: Size[];
  private readonly helpers: Worker[] = [];
  private readonly looks: Look[] = [];
  private over = false;
  private gone = false;

  constructor(sizes: Size[]) {
    this.sizes = sizes;
    this.seals = sizes.map(() => null);
  }

  /** Packs all the boxes. `done` hears about each of them. */
  pack(done: () => void): Promise<void> {
    const todo = this.sizes.map((_, n) => n);
    return new Promise((ready, failed) => {
      const count = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
      for (let k = 0; k < count; k++) {
        const helper = new Worker(new URL("./belt.worker.ts", import.meta.url), { type: "module" });
        this.helpers.push(helper);
        const next = () => { if (todo.length) helper.postMessage({ pack: todo.shift()! } satisfies Ask); };
        helper.onerror = (e) => failed(new Error(e.message || "This browser cannot run the camera."));
        helper.onmessage = ({ data }: MessageEvent<Answer>) => {
          if (!("n" in data)) return;
          this.seals[data.n] = { packed: data.packed, small: data.small };
          done();
          if (this.seals.every(Boolean)) ready();
          else next();
        };
        next();
      }
    });
  }

  /** The camera starts to look before the belt moves, so there is something to show from the first moment. */
  start(opened: number) {
    const [helper, ...rest] = this.helpers;
    for (const other of rest) other.terminate();
    helper.onmessage = ({ data }: MessageEvent<Answer>) => {
      if ("look" in data) this.looks.push(data.look);
      if ("over" in data) this.over = true;
    };
    helper.postMessage({ boxes: this.seals.map((seal, n) => ({ size: this.sizes[n], packed: seal!.packed })), opened } satisfies Ask);
    helper.postMessage({ more: AHEAD } satisfies Ask);
  }

  /** Plays everything, and ends when the last box has passed. If this device is slow, the belt is slow too. */
  play({ frame, says }: Playing): Promise<number> {
    const { looks, helpers: [helper] } = this, rate = CAMERA.fps / SLOWER;
    let here: Look | undefined, part = 1, hold = 0, last = performance.now();
    return new Promise((ready) => {
      const tick = (now: number) => {
        if (this.gone) return;
        const passed = Math.min(0.1, (now - last) / 1000);
        last = now;
        if (here && !looks.length && this.over) return ready(here.s);
        requestAnimationFrame(tick);
        if (hold > 0) { hold -= passed; return; }
        if (!looks.length) return;
        part += passed * rate * (this.over ? 1 : Math.min(1, 0.2 + looks.length / 10));
        while (part >= 1 && looks.length) {
          here = looks.shift()!;
          part--;
          helper.postMessage({ more: 1 } satisfies Ask);
          if (!here.says) continue;
          says(here);
          const wait = here.says === "again" ? HOLD.again : "why" in here.says ? HOLD.why : here.says.phone ? HOLD.phone : 0;
          if (wait) {
            [hold, part] = [wait, 0];
            break;
          }
        }
        if (here) frame(here, looks.length ? here.s + (looks[0].s - here.s) * part : here.s);
      };
      requestAnimationFrame(tick);
    });
  }

  close() {
    this.gone = true;
    for (const helper of this.helpers) helper.terminate();
  }
}
