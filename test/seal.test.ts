// A seal made of mustard seeds: the same seal gives the same key, and nothing else does. The pictures
// are drawn by shared/seal/draw.ts. "npm run seal" does this for many more seals and worse pictures.
import assert from "node:assert/strict";
import { test } from "node:test";
import { privateKeyToAccount } from "viem/accounts";
import { findFrame, project, viewOf } from "../shared/seal/find.ts";
import { dice } from "../shared/seal/repair.ts";
import { Checker, Maker, type Checked, type Making } from "../shared/seal/seal.ts";
import { Session, type Want } from "../shared/seal/session.ts";
import { copy, cut, disturb, draw, photograph, pose, scatter, sweep, type Label } from "../shared/seal/draw.ts";

const r = dice(2027);
const seeds = scatter(r, "mustard");
const label = draw(seeds);

function make(of: Label): Making {
  const maker = new Maker(r);
  let made: Making = { step: "look" };
  for (const s of sweep(r, 0.2, 30)) {
    made = maker.add(photograph(of, s, r));
    if (made.step === "done" || made.step === "stop") break;
  }
  return made;
}
const made = make(label);
assert.ok(made.step === "done", "the packer's phone learns the seal");
const { mark, key } = made.sealed;

function check(of: Label, { hard = 0.2, frames = 24, with: m = mark } = {}): Checked {
  const checker = new Checker(m, (k) => k === key);
  let seen!: Checked;
  for (const s of sweep(r, hard, frames)) {
    seen = checker.add(photograph(of, s, r));
    if (seen.verdict) break;
  }
  return seen;
}

test("finds the printed square, and knows where the camera is", () => {
  const shot = pose(r, 0.3, { tilt: 0, turn: 0, fill: 0.6, barrel: 0 });
  const img = photograph(label, shot, r);
  const frame = findFrame(img)!;
  const view = viewOf(frame, img);
  assert.ok(Math.abs(view.x - 0.5) < 0.12 && Math.abs(view.y - 0.5) < 0.12, "right above the middle");
  assert.ok(view.far > 2 && view.far < 4, "a few label widths away");
  const mid = project(frame.corners)(0.5, 0.5);
  assert.ok(Math.hypot(mid.x - 640, mid.y - 360) < 80);
  assert.equal(findFrame({ data: new Uint8Array(640 * 480).fill(120), width: 640, height: 480 }), null);
});

test("a whole seal gives the same key, in good light and in bad", () => {
  for (const hard of [0.2, 1]) {
    const seen = check(label, { hard, frames: 40 });
    assert.equal(seen.key, key);
    assert.equal(seen.verdict, "whole");
    assert.ok(Math.abs(seen.height!.mm - 0.82) < 0.4, "the seeds stand up from the paper");
  }
});

test("a label that glows white in the picture is still read", () => {
  const shine = (hard: number) => sweep(r, hard, 30).map((s) => photograph(label, { ...s, light: 1.25 }, r));
  const maker = new Maker(r);
  const learned = shine(0.2).map((img) => maker.add(img)).find((m) => m.step !== "tilt" && m.step !== "look");
  assert.equal(learned?.step, "done");
  const checker = new Checker(mark, (k) => k === key);
  assert.equal(shine(0.2).map((img) => checker.add(img).verdict).find(Boolean), "whole");
});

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

test("another seal never opens, and the phone says so", () => {
  const seen = check(draw(scatter(r, "mustard")));
  assert.deepEqual([seen.key, seen.verdict], [null, "other"]);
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
  const want = [{ mark: made.step === "done" ? made.sealed.mark : "0x", address: "0x0000000000000000000000000000000000000001" }, {
    mark: packed.sealed!.mark, address: privateKeyToAccount(packed.sealed!.key).address,
  }] satisfies Want[];
  const { sight } = scan(label, want);
  assert.equal(sight.step, "done", "it tries every mark it was sent");
  assert.equal(sight.sealed!.key, packed.sealed!.key);
  const opened = scan(draw(disturb(r, seeds, 0.2)), [want[1]]).sight;
  assert.deepEqual([opened.step, opened.why], ["stop", "moved"]);
  assert.ok(opened.dots.some((d) => !d.ok), "and shows which seeds moved");
});

test("a changed mark never gives the key", () => {
  for (const at of [40, 700, 1290]) {
    const digit = mark[at] === "0" ? "1" : "0";
    const seen = check(label, { frames: 5, with: `${mark.slice(0, at)}${digit}${mark.slice(at + 1)}` as `0x${string}` });
    assert.equal(seen.key, null);
  }
  for (const bad of ["0x", "0x00", `${mark}00`, "0xzz"] as const) assert.equal(check(label, { frames: 1, with: bad as `0x${string}` }).key, null);
});
