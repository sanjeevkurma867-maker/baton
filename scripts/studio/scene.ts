// What one picture of the studio is made of: a camera, lamps, seeds, and where the moving parts are.
import { dice, scatter } from "../../shared/seal/draw.ts";
import { LABEL } from "../../shared/seal/find.ts";
import type { prints } from "./prints.ts";

export type V = [number, number, number];
export const less = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const times = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: V) => times(a, 1 / Math.hypot(...a));

/** A soft square lamp at `at` that shines towards `to`. */
export const lamp = (at: V, to: V, wide: number, high: number, glow: V, bright: number) => {
  const n = unit(less(to, at));
  const u = unit(cross(Math.abs(n[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0], n));
  return [...at, ...times(u, wide), ...times(cross(n, u), high), ...times(glow, bright)];
};
export const WARM: V = [1, 0.93, 0.83], COOL: V = [0.80, 0.92, 1], PLAIN: V = [1, 0.985, 0.96];
/** Daylight from a big window on the left, a weak lamp on the right, and one behind that draws the edges. */
export const lamps = (k: number, m = 1, behind: V = [22, 44, -58]) => [
  lamp([-46 * k, 62 * k, 40 * k], [0, 4 * k, 0], 20 * k, 20 * k, WARM, 13 * m),
  lamp([64 * k, 34 * k, 34 * k], [0, 4 * k, 0], 26 * k, 26 * k, COOL, 1.7 * m),
  lamp(times(behind, k), [0, 6 * k, 0], 26 * k, 12 * k, PLAIN, 9 * m),
];

export type Shot = {
  make: string; // the words that things.metal looks for
  size: [number, number]; tries: number;
  from: V; to: V; angle?: number; flat?: number; // how wide the lens sees, or dots per unit for a model without perspective
  slant?: [number, number]; // for the loading dock, as view.ts describes it, and then `from` means nothing
  floor?: boolean; // false leaves out the shadow on the floor
  sharp?: { open: number; at: V };
  low: V; high: V; k?: number; light?: number; bright?: number;
  seeds?: number[][]; film?: number[]; behind?: V; lamp?: [at: V, wide: number, bright: number]; // one more lamp, which shines straight down
  pose?: number[][]; // where the moving parts are, and things.metal says what the numbers mean
  stage?: { floor: V; wall: V; far: number }; // a real floor and a cloth behind it, instead of nothing at all
  tape?: number[]; // the middle of the clear tape over the seal, and from where to where it is stuck on already
};
/** How far the lids of the box are open, in the order front, back, left, right. */
export const lids = (open: number[], lift = [0, 0, 0, 0], give = open.map(() => 0.01)) => [open.map(Math.sin), open.map(Math.cos), lift, give];
export const HELD = [[], [], [], [], [10.4, 21.6, 5.0], [-0.34, 0.56, 0.10]]; // the phone over the box

/** The pinch of seeds in the square, and the same one torn away from the box. */
export const pinch = (y: number, turn: number, amount: number) => {
  const inner = LABEL.side / 10;
  return scatter(dice(11), "mustard", amount).map((g) => {
    const [x, z] = [(g.x - 0.5) * inner, (g.y - 0.5) * inner - 0.4];
    const r = g.size * inner * 1.05;
    return [x * Math.cos(turn) + z * Math.sin(turn), y + r * 0.92, -x * Math.sin(turn) + z * Math.cos(turn), r];
  });
};

/** The order for one picture, as studio.swift reads it. `small` makes it smaller, and `tries` says how often each dot is looked at. */
export function order(s: Shot, out: string, paper: Awaited<ReturnType<typeof prints>>, small = 1, tries = s.tries) {
  const [w, h] = s.size.map((n) => Math.round(n * small));
  const [down, lean] = s.slant ?? [], tip = ((down ?? 0) * Math.PI) / 180;
  const ahead = unit(s.slant ? [lean!, -Math.tan(tip), -1] : less(s.to, s.from));
  const right: V = s.slant ? [1, 0, 0] : unit(cross(ahead, [0, 1, 0])), up: V = s.slant ? [0, 1 / Math.cos(tip), 0] : cross(right, ahead);
  const lens = s.angle ? h / 2 / Math.tan((s.angle * Math.PI) / 360) : 0;
  const at = less(s.sharp?.at ?? s.to, s.from), away = at[0] * ahead[0] + at[1] * ahead[1] + at[2] * ahead[2];
  const seeds = s.seeds ?? [], far = (k: number, f: (...n: number[]) => number) => (seeds.length ? f(...seeds.map((g) => g[k])) : 0);
  // Without perspective the picture starts on a plane well in front of everything.
  const eye = s.flat ? less(s.to, times(ahead, 60)) : s.from;
  return {
    out, scene: s.make, size: [w, h, tries], eye, right, up, ahead: [...ahead, lens], pose: s.pose ?? [], tape: s.tape,
    lens: [s.sharp?.open ?? 0, away, (s.flat ?? 1) * small, s.bright ?? 1], ...(s.floor === false && !s.stage ? {} : { ground: s.stage ? [...s.stage.floor, s.floor === false ? -14 : 0] : [0.55, 0.55, 0.52, 0] }), ...(s.stage && { wall: [...s.stage.wall, s.stage.far] }), sky: [0.50, 0.53, 0.50].map((c) => c * (s.light ?? 1)),
    low: s.low, high: s.high, pinchLow: [far(0, Math.min) - 0.2, far(1, Math.min) - 0.2, far(2, Math.min) - 0.2], pinchHigh: [far(0, Math.max) + 0.2, far(1, Math.max) + 0.2, far(2, Math.max) + 0.2],
    film: s.film ?? [0, 0, 0, 0], lights: [...lamps(s.k ?? 1, s.light ?? 1, s.behind), ...(s.lamp ? [lamp(s.lamp[0], [s.lamp[0][0], 0, s.lamp[0][2]], s.lamp[1], s.lamp[1], PLAIN, s.lamp[2])] : [])],
    seeds, prints: s.make.startsWith("PARCEL") ? [paper.wall, paper.side, paper.seal, paper.small] : [paper.screen, paper.side, paper.seal, paper.small],
  };
}
