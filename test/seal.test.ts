// A seal made of mustard seeds: the same seal gives the same key, and nothing else does.
import assert from "node:assert/strict";
import { test } from "node:test";
import { draw, photograph, pose, scatter } from "../shared/seal/draw.ts";
import { findFrame, project, viewOf } from "../shared/seal/find.ts";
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

test("somebody who films for a minute does not slow the phone down", () => {
  const heights = new Heights();
  const lean = (k: number) => ({ x: 0.3 * Math.sin(k / 9), y: 0.05 * Math.cos(k / 5) });
  const slip = () => (r() - 0.5) * 0.04 * MM;
  const began = performance.now();
  for (let k = 0; k < 1000; k++) {
    const { x, y } = lean(k);
    // One picture in five is spoiled by a reflection.
    heights.add({ x, y }, k % 5 ? { x: x * 0.9 * MM + slip(), y: y * 0.9 * MM + slip() } : { x: r() * MM, y: r() * MM });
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
