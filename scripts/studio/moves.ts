// The moving pictures of the film: a lid that opens, seeds that fall, a brick that takes the place of a phone, and
// boxes on a belt. They come from the same studio as the pictures on the website, one picture after the other.
//
//   npm run studio:moves                 every shot, which takes a while
//   npm run studio:moves -- seeds belt   only these
//   npm run studio:moves -- quick seeds  small, rough and fast
//
// Pictures that are there already are left alone, so it can be stopped at any time.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { dice } from "../../shared/seal/draw.ts";
import { launch } from "../../test/browser/browser.ts";
import { prints } from "./prints.ts";
import { cross, less, lids, order, pinch, unit, type Shot, type V } from "./scene.ts";

export const RATE = 60;
type Move = { seconds: number; shot: Shot; at: (t: number) => Partial<Shot>; marks?: (t: number) => V[] };

const clamp = (t: number) => Math.max(0, Math.min(1, t));
/** From 0 to 1 between two moments, soft at both ends. */
const soft = (t: number, from: number, to: number) => { const k = clamp((t - from) / (to - from)); return k * k * k * (k * (6 * k - 15) + 10); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** A smooth way through some points, each with its own moment. */
function way(...points: [at: number, where: V][]) {
  const n = points.length - 1;
  const slope = (i: number, k: number) => (i === 0 || i === n ? 0 : (points[i + 1][1][k] - points[i - 1][1][k]) / (points[i + 1][0] - points[i - 1][0]));
  return (t: number): V => {
    const i = Math.max(0, Math.min(n - 1, points.findLastIndex(([at]) => at <= t))), [a, b] = [points[i], points[i + 1]];
    const d = b[0] - a[0], s = clamp((t - a[0]) / d), [s2, s3] = [s * s, s * s * s];
    return [0, 1, 2].map((k) => (2 * s3 - 3 * s2 + 1) * a[1][k] + (s3 - 2 * s2 + s) * d * slope(i, k) + (3 * s2 - 2 * s3) * b[1][k] + (s3 - s2) * d * slope(i + 1, k)) as V;
  };
}
/** Something that swings to its place and goes a little too far at first. */
const swing = (t: number, from: number, speed = 7, calm = 4.2) => (t <= from ? 0 : 1 - Math.exp(-calm * (t - from)) * (Math.cos(speed * (t - from)) + (calm / speed) * Math.sin(speed * (t - from))));

const SCREEN: [number, number] = [1920, 1080];
const stage = (more: Partial<Shot> & Pick<Shot, "make" | "low" | "high">): Shot => ({
  size: SCREEN, tries: 40, from: [0, 0, 0], to: [0, 0, 0], angle: 30, light: 1, stage: { floor: [0.0085, 0.052, 0.036], wall: [0.0028, 0.024, 0.0165], far: 150 }, ...more,
});

// ── A phone was ordered ──
const opening: Move = (() => {
  const eye = way([0, [-41, 19, 59]], [1, [-34, 27, 59]], [2.3, [-17, 46, 50]], [4.8, [-10, 50, 42]]);
  const aim = way([0, [1, 5.4, 0]], [1, [0.5, 5, 0]], [2.3, [0.3, 5.9, 1.2]], [4.8, [0.3, 6.5, 1.2]]);
  return {
    seconds: 4.6,
    shot: stage({ make: "OPENED PLAIN", tries: 30, low: [-24, 0, -20], high: [24, 21, 22], sharp: { open: 0.3, at: [0, 9, 4] } }),
    at: (t) => {
      const a = [3.42 * swing(t, 1, 7.5), 2.16 * swing(t, 1.06, 6.5), 3.55 * swing(t, 1.3, 7.5), 3.72 * swing(t, 1.38, 7)].map((x) => Math.max(0, x));
      return {
        from: eye(t), to: aim(t),
        pose: lids(a, a.map((x, k) => (k < 2 ? 0.36 : -0.02) * (1 - soft(x, 0, 1.3))), a.map((x) => 0.01 * soft(x, 0.2, 2))),
      };
    },
  };
})();

// ── The seal ──
const TOP = 10.42;
const GRAINS = pinch(TOP, 0.05, 0.9);
const falls = (() => {
  const r = dice(33);
  return GRAINS.map(([x, y, z, size]) => {
    const begin = 2.5 + 1.8 * r() ** 0.85, high = 13 + 3 * r(), loose = 0.34 + 0.12 * r(), a = r() * 6.283, off = 0.7 * Math.sqrt(r());
    return { x, y, z, size, begin, high, loose, from: [0.1 + Math.cos(a) * off + x * 0.12, -0.35 + Math.sin(a) * off + z * 0.12] };
  });
})();
/** One seed on its way down. It is slow motion, a third as fast as real seeds fall, and each one bounces three times. */
function grain(g: (typeof falls)[number], t: number) {
  const G = 981 * 0.3 * 0.3;
  let s = t - g.begin, speed = Math.sqrt(2 * G * g.high), up = 0, done = 0;
  const first = speed / G;
  if (s < 0) return [g.from[0], g.y + g.high + 30, g.from[1], g.size];
  if (s < first) { up = g.high - (G * s * s) / 2; done = 0.42 * (s / first); } else {
    s -= first; done = 0.42;
    for (const part of [0.36, 0.14, 0.05]) {
      speed *= g.loose;
      const long = (2 * speed) / G;
      if (s < long) { up = speed * s - (G * s * s) / 2; done += part * (s / long); s = -1; break; }
      s -= long; done += part;
    }
    if (s >= 0) done += (1 - done) * (1 - Math.exp(-s * 9)); // it rolls the last bit
  }
  return [mix(g.from[0], g.x, done), g.y + up, mix(g.from[1], g.z, done), g.size];
}
const FILM = [3.9, 2.95, 10.62, 0.06];
const seeds: Move = (() => {
  const eye = way([0, [-31, 37, 60]], [2.1, [-8, 20, 15.5]], [4.9, [-4.6, 19.2, 11.2]], [7.4, [-3, 23.8, 9.8]], [11.4, [-0.9, 25.8, 7.2]]);
  const aim = way([0, [0.5, 6.5, 0]], [2.1, [0, 10.9, -0.2]], [4.9, [0.2, 10.6, -0.35]], [7.4, [0.9, 10.5, 0.1]], [11.4, [2, 10.5, 0.25]]);
  return {
    seconds: 11.4,
    shot: stage({ make: "CLOSED", tries: 80, low: [-14, 0, -10], high: [14, 11.2, 10], film: FILM, behind: [54, 50, -34], angle: 28 }),
    at: (t) => {
      const at = eye(t), to = aim(t);
      return { from: at, to, seeds: falls.map((g) => grain(g, t)), tape: [0, 0, -5, mix(-5, 5, soft(t, 4.75, 5.85))], sharp: { open: mix(0.34, 0.2, soft(t, 0, 2)), at: [0.1, 10.5, mix(0.6, 0, soft(t, 5, 7))] } };
    },
    marks: (t) => falls.map((g) => grain(g, t).slice(0, 3) as V),
  };
})();

// ── A brick for a phone ──
const swap: Move = (() => {
  const eye = way([0, [-21, 24, 45]], [1.5, [-17, 26, 44]], [3.4, [-12, 25, 41.5]]);
  return {
    seconds: 3.4,
    shot: stage({ make: "PARCEL INSIDE=5", tries: 30, low: [-34, 0, -8], high: [34, 24, 30], angle: 25, k: 0.6, behind: [-44, 40, -46], sharp: { open: 0.22, at: [0, 6, 5] } }),
    at: (t) => {
      // Both of them go through the window, so they first come to the front of it, and then they turn aside.
      const out = soft(t, 1.05, 2), beside = soft(t, 1.45, 2.08), into = soft(t, 1.98, 2.42), drop = clamp((t - 2.36) / 0.16);
      return {
        from: eye(t), to: [0.6, 4.9, 1.5],
        pose: [[32 * out ** 3, 5 * Math.sin(out * Math.PI * 0.6) * out + 1.2 * soft(out, 0, 0.3), 13 * soft(out, 0, 0.45), -0.5 * out * out], [mix(-36, 0, beside), mix(7, 1.2, beside) - 1.2 * drop * drop, mix(13, 0, into), mix(0.3, 0, beside)], [1.25 * soft(t, 0.85, 1.15), 3 * out, 0, 0]],
      };
    },
  };
})();

// ── The belt ──
const SPEED = 15, FIRST = 2.05; // centimetres a second, and when the first box is under the camera
const BOXES = [0, 27.5, 54, 82, -27, -53];
const belt: Move = (() => {
  const top = pinch(10.86, 0.05, 0.9);
  const moved = (t: number) => (t - FIRST) * SPEED;
  const eye = way([0, [-37, 33, 60]], [7, [-25, 40, 56]]);
  const aim = way([0, [2, 14.2, 0]], [7, [5.5, 15, 0]]);
  const flash = (t: number) => Math.max(...BOXES.map((x) => { const late = (((x + moved(t) + 81.5) % 163) + 163) % 163 - 81.5; return late < 0 ? 0 : Math.exp(-late * 0.9); }));
  return {
    seconds: 7,
    shot: stage({ make: "DOCK BELT BED CAMERA HERO", tries: 32, low: [-95, -4, -16], high: [95, 37, 12], angle: 34, floor: false, lamp: [[0, 29, 0], 3.2, 4], k: 1.2, behind: [-44, 40, -46], sharp: { open: 0.5, at: [0, 11, 3] }, film: [3.6, 2.6, 11.06, 0.03] }),
    at: (t) => ({ from: eye(t), to: aim(t), pose: [[moved(t)], [2.4 * flash(t)]], seeds: top.map(([x, y, z, r]) => [x + moved(t), y, z, r]), tape: [moved(t), 0, -1e3, 1e3] }),
    marks: (t) => BOXES.map((x) => [x + moved(t) - 163 * Math.floor((x + moved(t) + 70) / 163), 11.2, 0] as V),
  };
})();

// ── The end ──
const end: Move = (() => {
  const eye = way([0, [-29, 36, 58]], [8.6, [-17, 39, 60]]);
  return {
    seconds: 8.6,
    shot: stage({ make: "CLOSED WITH_PHONE", low: [-14, 0, -10], high: [22, 34, 16], seeds: pinch(TOP, 0.05, 0.75), film: [3.7, 2.75, 10.62, 0.03], behind: [-44, 40, -46], angle: 34, sharp: { open: 0.28, at: [2, 14, 6] } }),
    at: (t) => ({ from: eye(t), to: [-12, 10.6, 0], pose: [[], [], [], [], [mix(15, 10.4, soft(t, 0, 1.5)), mix(30, 21.6, soft(t, 0, 1.5)) + 0.35 * Math.sin(t * 1.3), 5], [-0.34 + 0.03 * Math.sin(t * 0.9), 0.56, 0.10 + 0.02 * Math.sin(t * 1.1)]] }),
  };
})();

export const MOVES: Record<string, Move> = { opening, seeds, swap, belt, end };
export const folder = (name: string) => `node_modules/.cache/moves/${name}`;

/** Where a point of the scene is in the picture. */
function seen(s: Shot, p: V): [number, number] {
  const ahead = unit(less(s.to, s.from)), right = unit(cross(ahead, [0, 1, 0])), up = cross(right, ahead), q = less(p, s.from);
  const dot = (a: V) => a[0] * q[0] + a[1] * q[1] + a[2] * q[2], lens = s.size[1] / 2 / Math.tan((s.angle! * Math.PI) / 360) / dot(ahead);
  return [Math.round((s.size[0] / 2 + dot(right) * lens) * 10) / 10, Math.round((s.size[1] / 2 - dot(up) * lens) * 10) / 10];
}

if (import.meta.main) {
  const words = process.argv.slice(2), quick = words.includes("quick");
  const names = words.filter((w) => MOVES[w]), some = words.find((w) => /^\d+-\d+(\/\d+)?$/.test(w))?.split(/[-/]/).map(Number);
  const work = mkdtempSync(join(tmpdir(), "baton-moves-"));
  execFileSync("swiftc", ["-O", "scripts/studio/studio.swift", "-o", "node_modules/.cache/studio"], { stdio: "inherit" });
  const chrome = await launch();
  const paper = await prints(chrome, work);
  chrome.stop();
  const studio = spawn("node_modules/.cache/studio", ["scripts/studio"], { stdio: ["pipe", "pipe", "inherit"] });
  let asked = 0;
  // Every second picture of all shots comes first. So there is a whole film early on, and the rest makes it smoother.
  const chosen = Object.entries(MOVES).filter(([name]) => !names.length || names.includes(name));
  for (const half of some ? [0] : [0, 1]) for (const [name, m] of chosen) {
    const to = process.env.OUT ? join(process.env.OUT, name) : folder(name), count = Math.round(m.seconds * RATE);
    mkdirSync(to, { recursive: true });
    const now = (t: number): Shot => ({ ...m.shot, ...m.at(t) });
    if (m.marks) writeFileSync(join(to, "marks.json"), JSON.stringify(Array.from({ length: count }, (_, k) => m.marks!(k / RATE).map((p) => seen(now(k / RATE), p)))));
    const [first, last, step = 1] = some ?? [half, count, 2];
    for (let k = first; k < Math.min(last, count); k += step) {
      const file = join(to, `${String(k).padStart(4, "0")}.jpg`);
      if (existsSync(file)) continue;
      // The shutter is open for half of the time, as in a film camera.
      const [a, b] = [k / RATE, (k + 0.5) / RATE].map((t) => order(now(t), file, paper, quick ? 1 / 3 : 1, quick ? 24 : m.shot.tries));
      const both = (x: number[], y: number[], f: (...n: number[]) => number) => x.map((v, i) => f(v, y[i]));
      const { eye, right, up, ahead, pose, tape, seeds } = b;
      studio.stdin.write(`${JSON.stringify({ ...a, clean: 5, dice: k + 1, pinchLow: both(a.pinchLow, b.pinchLow, Math.min), pinchHigh: both(a.pinchHigh, b.pinchHigh, Math.max), then: { eye, right, up, ahead, pose, tape, seeds } })}\n`);
      asked++;
    }
  }
  studio.stdin.end();
  const began = Date.now();
  let done = 0;
  for await (const line of createInterface(studio.stdout)) if (++done % 60 === 0 || done === asked) console.log(line.replace(/^.*moves\//, ""), `${done} of ${asked}`, `${((Date.now() - began) / 1000 / done).toFixed(2)} s each`);
  process.exit(0);
}
