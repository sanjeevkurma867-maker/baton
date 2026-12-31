// What people may try with a seal, and one whole scan the way the phone does it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { privateKeyToAccount } from "viem/accounts";
import { copy, cut, disturb, draw, photograph, sweep, type Label } from "../shared/seal/draw.ts";
import { Session, type Want } from "../shared/seal/session.ts";
import { sealed } from "./seals.ts";

const { r, seeds, label, mark, key, check } = sealed(2029);

test("a printed photo of the seal has the right pattern and is refused, because it is flat", () => {
  const seen = check(copy(seeds));
  assert.equal(seen.key, key, "a photo shows the same pattern");
  assert.equal(seen.verdict, "flat");
  // This is as far as a camera goes. The app asks the person to feel the seeds as well.
  assert.equal(check(copy(seeds, 0.8)).verdict, "whole", "a print raised to the height of a seed");
});

test("a seal that was opened and closed again is refused", () => {
  assert.equal(check(cut(label, 0.4, 0.05)).verdict, "cut");
  assert.equal(check(draw(disturb(r, seeds, 0.15))).verdict, "moved");
});

test("one scan learns a seal, makes sure it can be read again, and then checks it", () => {
  const scan = (of: Label, want: Want[] | null) => {
    const session = new Session(want, r);
    const steps = new Set<string>();
    for (const s of sweep(r, 0.2, 60)) {
      const sight = session.add(photograph(of, s, r));
      steps.add(sight.step);
      if (sight.step === "done" || sight.step === "stop") return { sight, steps: [...steps] };
    }
    throw new Error("it never ended");
  };
  const { sight: packed, steps } = scan(label, null);
  assert.deepEqual(steps, ["tilt", "again", "done"]);
  assert.equal(packed.dots.length, 256);
  assert.ok(packed.dots.every((d) => d.ok) && packed.corners);
  const want = [{ mark, address: "0x0000000000000000000000000000000000000001" }, {
    mark: packed.sealed!.mark, address: privateKeyToAccount(packed.sealed!.key).address,
  }] satisfies Want[];
  const { sight } = scan(label, want);
  assert.equal(sight.step, "done", "it tries every mark it was sent");
  assert.equal(sight.sealed!.key, packed.sealed!.key);
  const opened = scan(draw(disturb(r, seeds, 0.2)), [want[1]]).sight;
  assert.deepEqual([opened.step, opened.why], ["stop", "moved"]);
  assert.ok(opened.dots.some((d) => !d.ok), "and shows which seeds moved");
});
