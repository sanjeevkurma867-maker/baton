// Seals for the tests, drawn by shared/seal/draw.ts. "npm run seal" does this for many more seals and
// worse pictures.
import assert from "node:assert/strict";
import { draw, photograph, scatter, sweep, type Label, type Shot } from "../shared/seal/draw.ts";
import { dice } from "../shared/seal/repair.ts";
import { Checker, Maker, type Checked, type Making } from "../shared/seal/seal.ts";

/** The packer's phone looks at a label until it has learned it or given up. */
export function make(of: Label, r: () => number, more: Partial<Shot> = {}): Making {
  const maker = new Maker(r);
  let made: Making = { step: "look" };
  for (const s of sweep(r, 0.2, 30)) {
    made = maker.add(photograph(of, { ...s, ...more }, r));
    if (made.step === "done" || made.step === "stop") break;
  }
  return made;
}

/** A seal that a phone has learned, and a way to check any label against it. */
export function sealed(seed: number) {
  const r = dice(seed);
  const seeds = scatter(r, "mustard");
  const label = draw(seeds);
  const made = make(label, r);
  assert.ok(made.step === "done", "the packer's phone learns the seal");
  const { mark, key } = made.sealed;
  const check = (of: Label, { hard = 0.2, frames = 24, with: m = mark, more = {} as Partial<Shot> } = {}): Checked => {
    const checker = new Checker(m, (k) => k === key);
    let seen!: Checked;
    for (const s of sweep(r, hard, frames)) {
      seen = checker.add(photograph(of, { ...s, ...more }, r));
      if (seen.verdict) break;
    }
    return seen;
  };
  return { r, seeds, label, mark, key, check };
}
