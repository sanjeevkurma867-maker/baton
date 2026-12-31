// Finds the printed black square of a seal in a picture, and works out where the camera was.
// Nothing in this folder touches a screen, a camera or a network, so the tests can run all of it.

/** `lens` is how many pixels away the lens is. It has to be given when a picture was cut to size. */
export type Gray = { data: Uint8Array | Uint8ClampedArray; width: number; height: number; lens?: number };
export type Pt = { x: number; y: number };
export type Corners = [Pt, Pt, Pt, Pt];
type Four<T> = [T, T, T, T];
/** The outer corners of the square in the picture, how many pixels the middle of each side bends inwards,
 *  how far each point along a side is from a straight line, in sides of the square, and how blurred the
 *  picture is, in millimetres on the label. */
export type Frame = { corners: Corners; bend: Four<number>; edges: Four<Float32Array>; blur: number };
/** Where the camera was. The square is 1 wide, with its first corner at 0, 0. */
export type View = { x: number; y: number; far: number };

/** The printed label. Everything else is measured in sides of the black square. */
export const LABEL = { side: 50, ring: 0.1 }; // the side in millimetres, and how thick the line is

export const clamp = (n: number, a: number, b: number) => (n < a ? a : n > b ? b : n);

/** The brightness between pixels. A phone asks for it a hundred thousand times in every picture. Here and in the
 *  other busy loops of this folder each value has a variable of its own, because Safari is slow with short lists. */
export function at({ data, width, height }: Gray, x: number, y: number): number {
  const cx = clamp(x, 0, width - 1.001);
  const cy = clamp(y, 0, height - 1.001);
  const ix = cx | 0;
  const iy = cy | 0;
  const fx = cx - ix;
  const fy = cy - iy;
  const i = iy * width + ix;
  return (data[i] * (1 - fx) + data[i + 1] * fx) * (1 - fy) + (data[i + width] * (1 - fx) + data[i + width + 1] * fx) * fy;
}

/** Adds up everything above and to the left, so the average of any box takes four lookups. */
export function sumUp(data: ArrayLike<number>, width: number, height: number): Float64Array {
  const s = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += data[y * width + x];
      s[(y + 1) * (width + 1) + x + 1] = s[y * (width + 1) + x + 1] + row;
    }
  }
  return s;
}

/** How a camera maps the square onto the picture. */
function solve([a, b, c, d]: readonly Pt[]) {
  const [dx1, dx2, sx] = [b.x - c.x, d.x - c.x, a.x - b.x + c.x - d.x];
  const [dy1, dy2, sy] = [b.y - c.y, d.y - c.y, a.y - b.y + c.y - d.y];
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / det;
  const h = (dx1 * sy - sx * dy1) / det;
  return { ux: b.x - a.x + g * b.x, vx: d.x - a.x + h * d.x, x: a.x, uy: b.y - a.y + g * b.y, vy: d.y - a.y + h * d.y, y: a.y, g, h };
}

export function project(corners: readonly Pt[]): (u: number, v: number) => Pt {
  const m = solve(corners);
  return (u, v) => {
    const w = m.g * u + m.h * v + 1;
    return { x: (m.ux * u + m.vx * v + m.x) / w, y: (m.uy * u + m.vy * v + m.y) / w };
  };
}

/** Browsers do not say which lens a picture was taken with. Main cameras are all close to this. */
export const lensOf = (width: number, height: number) => 0.8 * Math.max(width, height);

type Size = Pick<Gray, "width" | "height" | "lens">;
/** The two sides of the square as the lens sees them, and where its first corner is. */
function sidesOf({ corners }: Pick<Frame, "corners">, { width, height, lens = lensOf(width, height) }: Size) {
  const m = solve(corners.map((p) => ({ x: (p.x - width / 2) / lens, y: (p.y - height / 2) / lens })));
  return { u: [m.ux, m.uy, m.g], v: [m.vx, m.vy, m.h], m };
}

/** Some phones film with their wide lens, and then everything would seem flatter than it is. But a square
 *  seen at an angle gives the lens away: the wider it is, the more the far side shrinks. */
export class Lens {
  // Starts as if a picture had shown the usual lens, so a view from right above changes nothing.
  private top = 2e-5;
  private bottom = 2e-5;

  add(frame: Pick<Frame, "corners">, img: Size) {
    const { u, v } = sidesOf(frame, img);
    const size = Math.sqrt((u[0] ** 2 + u[1] ** 2 + u[2] ** 2) * (v[0] ** 2 + v[1] ** 2 + v[2] ** 2));
    // In space both sides are equally long and at right angles, and only the right lens makes them so.
    for (const [flat, deep] of [[u[0] * v[0] + u[1] * v[1], u[2] * v[2]], [(u[0] ** 2 + u[1] ** 2 - v[0] ** 2 - v[1] ** 2) / 2, (u[2] ** 2 - v[2] ** 2) / 2]]) {
      this.top -= (flat * deep) / size ** 2;
      this.bottom += (flat / size) ** 2;
    }
  }

  /** The best guess so far, in pixels of this picture. */
  of({ width, height, lens = lensOf(width, height) }: Size): number {
    return lens / Math.sqrt(clamp(this.top / this.bottom, 0.1, 12));
  }
}

export function viewOf(frame: Pick<Frame, "corners">, img: Size): View {
  const { u, v, m } = sidesOf(frame, img);
  const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const size = Math.sqrt(Math.sqrt(dot(u, u) * dot(v, v)));
  const [r, s, t] = [u, v, [m.x, m.y, 1]].map((a) => a.map((n) => n / size));
  const up = [r[1] * s[2] - r[2] * s[1], r[2] * s[0] - r[0] * s[2], r[0] * s[1] - r[1] * s[0]];
  return { x: -dot(r, t), y: -dot(s, t), far: dot(up, t) };
}

/** How far the camera leans over the label. */
export const leanOf = ({ x, y, far }: View): Pt => ({ x: (0.5 - x) / far, y: (0.5 - y) / far });

const area = (q: readonly Pt[]) => q.reduce((sum, p, i) => sum + p.x * q[(i + 1) % 4].y - q[(i + 1) % 4].x * p.y, 0) / 2;
const convex = (q: readonly Pt[]) => q.every((p, i) => {
  const [n, m] = [q[(i + 1) % 4], q[(i + 2) % 4]];
  return (n.x - p.x) * (m.y - n.y) - (n.y - p.y) * (m.x - n.x) > 0;
});

/** The four corners of a dark shape, if it could be a square seen from an angle. */
function cornersOf(shape: Int32Array, width: number): Corners | null {
  const farthest = (score: (x: number, y: number) => number): Pt => {
    let best = -Infinity;
    let spot = 0;
    for (let k = 0; k < shape.length; k++) {
      const s = score(shape[k] % width, (shape[k] / width) | 0);
      if (s > best) { best = s; spot = shape[k]; }
    }
    return { x: spot % width, y: (spot / width) | 0 };
  };
  let [mx, my] = [0, 0];
  for (let k = 0; k < shape.length; k++) { mx += shape[k] % width; my += (shape[k] / width) | 0; }
  mx /= shape.length;
  my /= shape.length;
  const a = farthest((x, y) => (x - mx) ** 2 + (y - my) ** 2);
  const c = farthest((x, y) => (x - a.x) ** 2 + (y - a.y) ** 2);
  const off = (x: number, y: number) => (c.x - a.x) * (y - a.y) - (c.y - a.y) * (x - a.x);
  const [b, d] = [farthest((x, y) => -off(x, y)), farthest(off)];
  const q: Corners = area([a, b, c, d]) < 0 ? [a, d, c, b] : [a, b, c, d];
  return convex(q) ? q : null;
}

type Spot = Pt & { t: number; w: number; k: number };
/** How many points along each side are measured. */
export const POINTS = 60;

/** A point on one side of the square, or `deep` inside it. */
const onSide = (map: (u: number, v: number) => Pt, side: number, t: number, deep: number): Pt =>
  side === 0 ? map(t, deep) : side === 1 ? map(1 - deep, t) : side === 2 ? map(1 - t, 1 - deep) : map(deep, 1 - t);

/** Where a printed side runs, found from dark-to-light steps along it. */
function edgeOf(img: Gray, along: (t: number, deep: number) => Pt, reach: number): Spot[] {
  const found: Spot[] = [];
  for (let k = 0; k < POINTS; k++) {
    const t = 0.04 + (0.92 * k) / (POINTS - 1);
    const [out, edge, inn] = [along(t, -LABEL.ring / 2), along(t, 0), along(t, LABEL.ring / 2)];
    const long = Math.hypot(inn.x - out.x, inn.y - out.y);
    const [nx, ny] = [(inn.x - out.x) / long, (inn.y - out.y) / long];
    const gap = Math.max(1, long * 0.12);
    const step = Math.max(0.4, long / 40);
    const look = (s: number) => at(img, edge.x + nx * s, edge.y + ny * s);
    // Ink is several times darker than paper, in the sun and in a shadow. The edge of a shadow is a big
    // step too, but never such a deep one. So the ratio tells the printed line from everything else.
    let best = 0.2;
    let where = NaN;
    for (let s = -reach * long; s <= reach * long; s += step) {
      const light = look(s - gap);
      const dark = look(s + gap);
      const ratio = (light - dark) / (light + dark + 8);
      if (ratio > best) { best = ratio; where = s; }
    }
    if (where !== where) continue;
    // The share of light between the two sides says exactly where paper ends and ink begins.
    const half = gap * 1.6;
    for (let again = 0; again < 2; again++) {
      const [light, dark] = [look(where - half), look(where + half)];
      let sum = 0;
      for (let k = 0; k < 16; k++) sum += clamp((look(where + half * ((k + 0.5) / 8 - 1)) - dark) / Math.max(1, light - dark), 0, 1);
      where += half * (sum / 8 - 1);
    }
    found.push({ x: edge.x + nx * where, y: edge.y + ny * where, t, w: 1, k });
  }
  return found;
}

/** The straight line through most of the points. Points that a reflection moved are left out. */
function lineThrough(spots: Spot[]): { p: Pt; d: Pt } {
  let p = { x: 0, y: 0 };
  let d = { x: 1, y: 0 };
  for (let pass = 0; pass < 8; pass++) {
    let [w, x, y, xx, xy, yy] = [0, 0, 0, 0, 0, 0];
    for (const f of spots) { w += f.w; x += f.w * f.x; y += f.w * f.y; }
    p = { x: x / w, y: y / w };
    for (const f of spots) { xx += f.w * (f.x - p.x) ** 2; xy += f.w * (f.x - p.x) * (f.y - p.y); yy += f.w * (f.y - p.y) ** 2; }
    const angle = Math.atan2(2 * xy, xx - yy) / 2;
    d = { x: Math.cos(angle), y: Math.sin(angle) };
    const miss = spots.map((f) => Math.abs((f.x - p.x) * d.y - (f.y - p.y) * d.x));
    const limit = 6 * Math.max(0.3, [...miss].sort((m, n) => m - n)[miss.length >> 1]);
    spots.forEach((f, i) => { f.w = miss[i] < limit ? (1 - (miss[i] / limit) ** 2) ** 2 : 0; });
  }
  return { p, d };
}

/** Follows each printed side closely, and works out where they meet and how far they bend. */
function sharpen(img: Gray, rough: Corners): Frame | null {
  let corners = rough;
  let bend: Frame["bend"] = [0, 0, 0, 0];
  const edges = [0, 1, 2, 3].map(() => new Float32Array(POINTS)) as Frame["edges"];
  for (let round = 0; round < 3; round++) {
    const map = project(corners);
    const lines: { p: Pt; d: Pt }[] = [];
    for (let side = 0; side < 4; side++) {
      const along = (t: number, deep: number) => onSide(map, side, t, deep);
      const spots = edgeOf(img, along, round ? 0.35 : 0.8);
      if (spots.length < 32) return null;
      const line = lineThrough(spots);
      if (spots.reduce((n, f) => n + (f.w > 0 ? 1 : 0), 0) < 26) return null;
      lines.push(line);
      const inside = along(0.5, LABEL.ring);
      const sign = (inside.x - line.p.x) * -line.d.y + (inside.y - line.p.y) * line.d.x > 0 ? 1 : -1;
      let [up, down] = [0, 0];
      const [from, to] = [along(0, 0), along(1, 0)];
      const long = Math.hypot(to.x - from.x, to.y - from.y);
      edges[side].fill(NaN);
      for (const f of spots) {
        const shape = 4 * f.t * (1 - f.t) - 2 / 3;
        const miss = sign * ((f.x - line.p.x) * -line.d.y + (f.y - line.p.y) * line.d.x);
        up += f.w * shape * miss;
        down += f.w * shape * shape;
        if (f.w) edges[side][f.k] = miss / long;
      }
      bend[side] = up / down;
    }
    const meet = (m: number, n: number): Pt => {
      const [{ p, d }, { p: q, d: e }] = [lines[m], lines[n]];
      const s = ((q.x - p.x) * e.y - (q.y - p.y) * e.x) / (d.x * e.y - d.y * e.x);
      return { x: p.x + s * d.x, y: p.y + s * d.y };
    };
    const next: Corners = [meet(3, 0), meet(0, 1), meet(1, 2), meet(2, 3)];
    if (!next.every((q) => Number.isFinite(q.x + q.y)) || !convex(next)) return null;
    corners = next;
  }
  return { corners, bend, edges, blur: blurIn(img, corners) };
}

/** A sharp picture goes from paper to ink at once, and a blurred one goes there slowly. */
function blurIn(img: Gray, corners: Corners): number {
  const map = project(corners);
  const [reach, steps] = [0.045, 24];
  const slow: number[] = [];
  for (let side = 0; side < 4; side++) for (let k = 0; k < 12; k++) {
    const look = (deep: number) => {
      const p = onSide(map, side, 0.08 + (0.84 * k) / 11, deep);
      return at(img, p.x, p.y);
    };
    const [paper, ink] = [look(-reach), look(reach)];
    if (ink > paper * 0.6) continue;
    let sum = 0;
    for (let s = 0; s < steps; s++) {
      const share = clamp((look(reach * ((2 * s + 1) / steps - 1)) - ink) / (paper - ink), 0, 1);
      sum += share * (1 - share);
    }
    slow.push((sum / steps) * 2 * reach * Math.sqrt(Math.PI) * LABEL.side);
  }
  return slow.sort((a, b) => a - b)[slow.length >> 1] ?? 0;
}

/** Every side is a dark line of the right width with lighter paper outside, except where a reflection
 *  covers it. A side that followed the edge of a reflection or of a shadow is not. */
function looksRight(img: Gray, { corners }: Frame): boolean {
  const map = project(corners);
  return [0, 1, 2, 3].every((side) => {
    let good = 0;
    for (let k = 0; k < 24; k++) {
      const [paper, outer, inner] = [-0.03, 0.02, 0.08].map((deep) => {
        const p = onSide(map, side, 0.04 + (0.92 * k) / 23, deep);
        return at(img, p.x, p.y);
      });
      if (Math.max(outer, inner) < paper * 0.75) good++;
    }
    return good >= 13;
  });
}

/** Averages blocks of pixels, so the square can be found quickly. */
function shrink(img: Gray, most: number): Gray & { by: number } {
  const by = Math.max(1, Math.ceil(Math.max(img.width, img.height) / most));
  if (by === 1) return { ...img, by };
  const [width, height] = [(img.width / by) | 0, (img.height / by) | 0];
  const data = new Uint8Array(width * height);
  const sums = new Uint32Array(width);
  for (let y = 0; y < height; y++) {
    sums.fill(0);
    for (let j = 0; j < by; j++) {
      let from = (y * by + j) * img.width;
      for (let x = 0; x < width; x++) {
        let sum = 0;
        for (let i = 0; i < by; i++) sum += img.data[from++];
        sums[x] += sum;
      }
    }
    for (let x = 0; x < width; x++) data[y * width + x] = sums[x] / (by * by);
  }
  return { data, width, height, by };
}

/** Looks for the printed square. Returns null if it is not all in the picture. */
export function findFrame(img: Gray): Frame | null {
  const { data, width, height, by } = shrink(img, 480);
  const s = sumUp(data, width, height);
  const r = Math.round(Math.min(width, height) / 7);
  const dark = new Uint8Array(width * height);
  const w = width + 1;
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(height, y + r + 1);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(width, x + r + 1);
      const mean = (s[y1 * w + x1] - s[y0 * w + x1] - s[y1 * w + x0] + s[y0 * w + x0]) / ((x1 - x0) * (y1 - y0));
      dark[y * width + x] = data[y * width + x] < mean * 0.74 - 1 ? 1 : 0;
    }
  }
  const queue = new Int32Array(width * height);
  const around = [-1, 1, -width, width];
  let best: { frame: Frame; size: number } | null = null;
  for (let start = 0; start < dark.length; start++) {
    if (dark[start] !== 1) continue;
    let tail = 1;
    let cut = false;
    queue[0] = start;
    dark[start] = 2;
    for (let head = 0; head < tail; head++) {
      const i = queue[head];
      const x = i % width;
      const y = (i / width) | 0;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) { cut = true; continue; }
      for (let k = 0; k < 4; k++) {
        const j = i + around[k];
        if (dark[j] === 1) { dark[j] = 2; queue[tail++] = j; }
      }
    }
    if (cut || tail < width * height * 0.004) continue;
    const rough = cornersOf(queue.subarray(0, tail), width);
    if (!rough) continue;
    const size = area(rough);
    if (size < width * height * 0.03 || tail < size * 0.18 || tail > size * 0.8 || (best && best.size > size)) continue;
    const full = rough.map((p) => ({ x: (p.x + 0.5) * by - 0.5, y: (p.y + 0.5) * by - 0.5 })) as Corners;
    const frame = sharpen(img, full);
    if (frame && looksRight(img, frame)) best = { frame, size };
  }
  return best?.frame ?? null;
}
