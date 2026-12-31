// One scan of a seal from start to finish: what the phone should tell its owner after each picture.
import { isAddressEqual, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { findFrame, type Corners, type Frame, type Gray } from "./find.ts";
import { BLURRED, Checker, Maker, type Checked, type Dot, type Sealed } from "./seal.ts";

/** A seal somebody made: its mark, and the address its key belongs to. */
export type Want = { mark: Hex; address: Address };
export type Why = "few" | "flat" | "moved" | "cut" | "other";
export type Sight = {
  step: "look" | "near" | "far" | "tilt" | "again" | "done" | "stop"; // too near or too far to be sharp
  why?: Why;
  done: number; // how far along, from 0 to 1
  corners: Corners | null;
  dots: Dot[];
  mm: number | null; // how high the seeds stand
  sealed?: Sealed;
};

/** Without a seal to look for, it learns a new one and then checks that it can be read again. */
export class Session {
  private maker: Maker | null;
  private checkers: { mark: Hex; checker: Checker }[];
  private readonly making: boolean;
  private last: Pick<Sight, "step" | "done"> = { step: "look", done: 0 };
  private lost = 0;

  constructor(want: Want[] | null, random?: () => number) {
    this.making = !want;
    this.maker = want ? null : new Maker(random);
    this.checkers = (want ?? []).map(({ mark, address }) => ({
      mark, checker: new Checker(mark, (key) => isAddressEqual(privateKeyToAccount(key).address, address)),
    }));
  }

  add(img: Gray): Sight {
    const found = findFrame(img);
    const sight = this.look(img, found);
    if (sight.step !== "look") {
      [this.last, this.lost] = [{ step: sight.step, done: sight.done }, 0];
      return sight;
    }
    // One bad picture is nothing to talk about. After a few, the phone says what to do.
    const now = { ...sight, ...this.last, corners: found?.corners ?? null };
    if (++this.lost < 5) return now;
    if (!found || found.blur <= (this.maker ? BLURRED.packing : BLURRED.checking)) return { ...now, step: "look" };
    const [a, b] = found.corners;
    const small = Math.hypot(b.x - a.x, b.y - a.y) < 0.3 * Math.min(img.width, img.height);
    return { ...now, step: small ? "far" : "near" };
  }

  private look(img: Gray, found: Frame | null): Sight {
    const blank = { corners: found?.corners ?? null, dots: [], mm: null };
    if (this.maker) {
      const made = this.maker.add(img, found);
      if (made.step === "look") return { ...blank, step: "look", done: 0 };
      if (made.step === "tilt") return { ...blank, step: "tilt", done: made.done * 0.75 };
      if (made.step === "stop") return { ...blank, step: "stop", why: made.why, done: 0 };
      const { mark, key } = made.sealed;
      this.maker = null;
      this.checkers = [{ mark, checker: new Checker(mark, (k) => k === key) }];
      return { ...blank, step: "again", done: 0.75, mm: made.mm };
    }
    const all = this.checkers.map(({ mark, checker }) => ({ mark, checker, seen: checker.add(img, found) }));
    const best = all.find((c) => c.seen.key) ?? all[0];
    if (!best) return { ...blank, step: "stop", why: "other", done: 0 };
    const { seen, checker, mark } = best;
    const { corners } = seen;
    const rest = { corners, dots: corners ? checker.dots(img, corners) : [], mm: seen.height?.mm ?? null };
    const from = this.making ? 0.75 : 0;
    const done = from + (1 - from) * progress(seen);
    if (seen.verdict === "whole") return { ...rest, step: "done", done: 1, sealed: { mark, key: seen.key! } };
    if (seen.verdict && all.every((c) => c.seen.verdict)) return { ...rest, step: "stop", why: seen.verdict, done };
    return { ...rest, step: !seen.seen ? "look" : this.making ? "again" : "tilt", done };
  }
}

const progress = ({ key, height }: Checked) => (key ? 0.3 + 0.65 * Math.min(1, 0.12 / (height?.off ?? 1)) : 0);
