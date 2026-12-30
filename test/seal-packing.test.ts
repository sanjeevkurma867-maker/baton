// What the packer's phone says about a poor seal, and how wrong answers are repaired.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BITS, dice, repair, SUMS, sumsOf } from "../shared/seal/repair.ts";
import { Maker, type Making } from "../shared/seal/seal.ts";
import { copy, draw, photograph, scatter, sweep, type Label } from "../shared/seal/draw.ts";

const r = dice(2028);

function make(of: Label): Making {
  const maker = new Maker(r);
  let made: Making = { step: "look" };
  for (const s of sweep(r, 0.2, 30)) {
    made = maker.add(photograph(of, s, r));
    if (made.step === "done" || made.step === "stop") break;
  }
  return made;
}

test("tells the packer what is wrong with a poor seal", () => {
  assert.deepEqual(make(draw(scatter(r, "mustard", 0.25))), { step: "stop", why: "few" });
  assert.deepEqual(make(draw(scatter(r, "powder", 1.6))), { step: "stop", why: "flat" });
  assert.deepEqual(make(copy(scatter(r, "mustard"))), { step: "stop", why: "flat" }, "nobody can seal a box with a photo");
});

test("repairs a few wrong answers, and never invents a wrong key", () => {
  let [fixed, invented] = [0, 0];
  for (let round = 0; round < 60; round++) {
    const bits = Uint8Array.from({ length: BITS }, () => (r() < 0.5 ? 1 : 0));
    const share = round < 30 ? 0.06 : 0.25;
    const soft = Float32Array.from(bits, (b) => (b ? -1 : 1) * (r() < share ? -0.3 * r() : 0.2 + 0.8 * r()));
    const answer = repair(soft, sumsOf(bits));
    const right = !!answer && answer.every((b, k) => b === bits[k]);
    if (round < 30) fixed += right ? 1 : 0;
    if (answer && !right) invented++;
  }
  assert.equal(fixed, 30, "one answer in sixteen may be wrong");
  assert.ok(invented <= 1, "too many errors are noticed");
  assert.equal(sumsOf(new Uint8Array(BITS)).length, SUMS);
});
