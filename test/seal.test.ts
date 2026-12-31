// A seal made of mustard seeds: the same seal gives the same key, and nothing else does.
import assert from "node:assert/strict";
import { test } from "node:test";
import { draw, photograph, pose, scatter } from "../shared/seal/draw.ts";
import { findFrame, leanOf, Lens, project, viewOf, type Corners } from "../shared/seal/find.ts";
import { Heights, MM } from "../shared/seal/measure.ts";
import { make, sealed } from "./seals.ts";

const { r, label, mark, key, check } = sealed(2027);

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

/** Where a camera sees the square when it leans over by `lean`, through a lens this many pixels away. */
const [width, height] = [1080, 1080];
const seenFrom = (lens: number, lean: number, way: number): { corners: Corners } => {
  const [c, k, x, y, far] = [Math.cos(lean), Math.sin(lean), Math.cos(way), Math.sin(way), lens / (0.4 * height)];
  const corner = (u: number, v: number) => {
    const [a, b] = [u - 0.5, v - 0.5];
    const deep = far - y * k * a + x * k * b;
    return {
      x: width / 2 + (lens * ((c + x * x * (1 - c)) * a + x * y * (1 - c) * b)) / deep + (r() - 0.5) * 0.3,
      y: height / 2 + (lens * (x * y * (1 - c) * a + (c + y * y * (1 - c)) * b)) / deep + (r() - 0.5) * 0.3,
    };
  };
  return { corners: [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)] };
};

test("the square tells the phone which lens it films with", () => {
  for (const real of [500, 1500, 3000]) {
    const lens = new Lens();
    const before = lens.of({ width, height, lens: 1536 });
    for (let k = 0; k < 12; k++) lens.add(seenFrom(real, 0.35 * Math.sin(k), 0.4), { width, height, lens: 1536 });
    assert.equal(before, 1536, "at first it takes the usual one for granted");
    assert.ok(Math.abs(lens.of({ width, height, lens: 1536 }) / real - 1) < 0.08, `${real} pixels`);
  }
});

test("somebody who films for a minute does not slow the phone down", () => {
  const lens = new Lens();
  const heights = new Heights(lens);
  const slip = () => (r() - 0.5) * 0.04 * MM;
  const began = performance.now();
  for (let k = 0; k < 1000; k++) {
    const frame = seenFrom(1200, 0.35 * Math.sin(k / 9), 0.4 + 0.2 * Math.cos(k / 5));
    const lean = leanOf(viewOf(frame, { width, height, lens: 1200 }));
    lens.add(frame, { width, height });
    // One picture in five is spoiled by a reflection.
    heights.add(frame, { width, height }, 0, k % 5 ? { x: lean.x * 0.9 * MM + slip(), y: lean.y * 0.9 * MM + slip() } : { x: r() * MM, y: r() * MM });
    if (k > 20) assert.ok(Math.abs(heights.value!.mm - 0.9) < 3 * 0.05, "and the height stays right");
  }
  assert.equal(heights.count, 1000);
  assert.ok(performance.now() - began < 15_000, "every picture costs about the same");
});

test("a label that glows white in the picture is still read", () => {
  const more = { light: 1.25 };
  assert.equal(make(label, r, more).step, "done");
  assert.equal(check(label, { frames: 30, more }).verdict, "whole");
});

test("another seal never opens, and the phone says so", () => {
  const seen = check(draw(scatter(r, "mustard")));
  assert.deepEqual([seen.key, seen.verdict], [null, "other"]);
});

test("a changed mark never gives the key", () => {
  for (const at of [40, 700, 1290]) {
    const digit = mark[at] === "0" ? "1" : "0";
    const seen = check(label, { frames: 5, with: `${mark.slice(0, at)}${digit}${mark.slice(at + 1)}` as `0x${string}` });
    assert.equal(seen.key, null);
  }
  for (const bad of ["0x", "0x00", `${mark}00`, "0xzz"] as const) assert.equal(check(label, { frames: 1, with: bad as `0x${string}` }).key, null);
});
